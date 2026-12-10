import { createHmac, timingSafeEqual } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../shared/db/client";
import { users, whatsappMessages } from "../../shared/db/schema";

const GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const TIMEOUT_MS = 30_000;
const MAX_AUDIO_BYTES = 16 * 1024 * 1024;

// A failure that a retry cannot fix: the message is kept as failed.
class PermanentError extends Error {}

function env(name: string): string {
	const value = process.env[name];
	if (!value) throw new Error(`${name} is not set`);
	return value;
}

const envelope = z.object({
	event: z.string(),
	session: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
	payload: z.object({
		id: z.string(),
		from: z.string(),
		fromMe: z.boolean().optional(),
		hasMedia: z.boolean().optional(),
		media: z
			.object({
				url: z.string(),
				mimetype: z.string(),
				filename: z.string().nullish(),
			})
			.nullish(),
	}),
});

function validSignature(raw: string, header: string | undefined): boolean {
	// Buffer.from(hex) stops at the first non-hex char: demand exactly 128.
	if (!header || !/^[0-9a-f]{128}$/i.test(header)) return false;
	const expected = createHmac("sha512", env("WAHA_HOOK_HMAC_KEY"))
		.update(raw)
		.digest();
	const given = Buffer.from(header, "hex");
	return given.length === expected.length && timingSafeEqual(given, expected);
}

// The same Argentine number with and without the mobile 9.
function phoneVariants(digits: string): string[] {
	if (digits.startsWith("549")) return [digits, `54${digits.slice(3)}`];
	if (digits.startsWith("54")) return [digits, `549${digits.slice(2)}`];
	return [digits];
}

async function senderPhone(
	from: string,
	session: string,
): Promise<string | null> {
	if (from.endsWith("@c.us")) return from.slice(0, -"@c.us".length);
	if (!from.endsWith("@lid")) return null;
	const res = await fetch(
		`${env("WAHA_URL")}/api/${session}/lids/${encodeURIComponent(from)}`,
		{
			headers: { "X-Api-Key": env("WAHA_API_KEY") },
			signal: AbortSignal.timeout(TIMEOUT_MS),
		},
	);
	if (res.status === 404) return null;
	if (!res.ok) throw new Error(`WAHA lid lookup failed: ${res.status}`);
	const { pn } = z.object({ pn: z.string().nullish() }).parse(await res.json());
	return pn?.endsWith("@c.us") ? pn.slice(0, -"@c.us".length) : null;
}

async function transcribe(media: {
	url: string;
	mimetype: string;
	filename?: string | null;
}): Promise<string> {
	let target: URL;
	try {
		target = new URL(media.url);
	} catch {
		throw new PermanentError("invalid media path");
	}
	// Only WAHA's own files: never fetch whatever path the payload names.
	// No "%": an encoded "..%2f" could climb out of /api/files/ inside WAHA.
	if (
		!target.pathname.startsWith("/api/files/") ||
		target.pathname.includes("%")
	)
		throw new PermanentError("invalid media path");
	const file = await fetch(
		`${env("WAHA_URL")}${target.pathname}${target.search}`,
		{
			headers: { "X-Api-Key": env("WAHA_API_KEY") },
			signal: AbortSignal.timeout(TIMEOUT_MS),
		},
	);
	if (!file.ok) {
		const reason = `media download failed: ${file.status}`;
		// Only a missing file never comes back; 401/403/408/429 can pass.
		throw file.status === 404 ? new PermanentError(reason) : new Error(reason);
	}
	if (Number(file.headers.get("content-length")) > MAX_AUDIO_BYTES)
		throw new PermanentError("audio too large");
	const bytes = await file.arrayBuffer();
	if (bytes.byteLength > MAX_AUDIO_BYTES)
		throw new PermanentError("audio too large");
	const form = new FormData();
	form.set(
		"file",
		new File([bytes], media.filename || "audio.ogg", { type: media.mimetype }),
	);
	form.set("model", "whisper-large-v3");
	form.set("language", "es");
	form.set("response_format", "json");
	const res = await fetch(GROQ_URL, {
		method: "POST",
		headers: { Authorization: `Bearer ${env("GROQ_API_KEY")}` },
		body: form,
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	if (!res.ok) {
		const reason = `transcription failed: ${res.status}`;
		// 429 and 5xx pass by themselves; any other 4xx never will.
		throw res.status === 429 || res.status >= 500
			? new Error(reason)
			: new PermanentError(reason);
	}
	// A cut while reading the body is transient and must propagate; only bad
	// JSON or a wrong shape is permanent.
	const body = await res.text();
	let json: unknown = null;
	try {
		json = JSON.parse(body);
	} catch {}
	const parsed = z.object({ text: z.string() }).safeParse(json);
	if (!parsed.success)
		throw new PermanentError("unparseable transcription response");
	const text = parsed.data.text;
	if (!text.trim()) throw new PermanentError("empty transcription");
	return text;
}

// Log only our own reasons or the error name: never URLs, keys or text.
const reason = (e: unknown) =>
	e instanceof PermanentError ||
	(e instanceof Error && /failed: \d+$/.test(e.message))
		? e.message
		: e instanceof Error
			? e.name
			: "unknown error";

// Handles one WAHA webhook delivery; the returned status is the HTTP answer.
// 500 makes WAHA retry: a transient failure leaves nothing of the message
// stored. A permanent one keeps the row as failed, so a retry does nothing.
export async function handleWebhook(
	raw: string,
	signature: string | undefined,
): Promise<200 | 400 | 401 | 500> {
	if (!validSignature(raw, signature)) return 401;
	let json: unknown;
	try {
		json = JSON.parse(raw);
	} catch {
		return 400;
	}
	const parsed = envelope.safeParse(json);
	if (!parsed.success) return 400;
	const { event, session, payload } = parsed.data;
	if (event !== "message" || payload.fromMe) return 200;
	if (payload.from.endsWith("@g.us") || payload.from === "status@broadcast")
		return 200;

	// Customers write to the same number: only a known team member goes on.
	let phone: string | null;
	try {
		phone = await senderPhone(payload.from, session);
	} catch (e) {
		// Nothing is claimed yet, so WAHA can simply retry. No message id: the
		// sender may be a customer, and nothing of a customer is kept (S11).
		console.error(`whatsapp lid lookup: ${reason(e)}`);
		return 500;
	}
	if (!phone) return 200;
	const [user] = await db
		.select({ id: users.id })
		.from(users)
		.where(inArray(users.phone, phoneVariants(phone)));
	if (!user) return 200;

	const media = payload.media;
	if (!payload.hasMedia || !media?.mimetype.startsWith("audio/")) return 200;

	const [claim] = await db
		.insert(whatsappMessages)
		.values({ waMessageId: payload.id, userId: user.id })
		.onConflictDoNothing()
		.returning({ id: whatsappMessages.id });
	if (!claim) return 200;

	try {
		const text = await transcribe(media);
		await db
			.update(whatsappMessages)
			.set({ text })
			.where(eq(whatsappMessages.id, claim.id));
		// No reply: the text waits for the agent.
		return 200;
	} catch (e) {
		console.error(`whatsapp ${payload.id}: ${reason(e)}`);
		if (e instanceof PermanentError) {
			await db
				.update(whatsappMessages)
				.set({ error: e.message })
				.where(eq(whatsappMessages.id, claim.id));
			return 200;
		}
		await db.delete(whatsappMessages).where(eq(whatsappMessages.id, claim.id));
		return 500;
	}
}
