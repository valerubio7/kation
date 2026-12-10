import { createHmac, timingSafeEqual } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../shared/db/client";
import { users, whatsappMessages } from "../../shared/db/schema";

const GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions";

function env(name: string): string {
	const value = process.env[name];
	if (!value) throw new Error(`${name} is not set`);
	return value;
}

const envelope = z.object({
	event: z.string(),
	session: z.string(),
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
		{ headers: { "X-Api-Key": env("WAHA_API_KEY") } },
	);
	if (!res.ok) return null;
	const { pn } = z.object({ pn: z.string().nullish() }).parse(await res.json());
	return pn?.endsWith("@c.us") ? pn.slice(0, -"@c.us".length) : null;
}

async function transcribe(media: {
	url: string;
	mimetype: string;
	filename?: string | null;
}): Promise<string> {
	const { pathname, search } = new URL(media.url);
	const file = await fetch(`${env("WAHA_URL")}${pathname}${search}`, {
		headers: { "X-Api-Key": env("WAHA_API_KEY") },
	});
	if (!file.ok) throw new Error(`WAHA media download failed: ${file.status}`);
	const form = new FormData();
	form.set(
		"file",
		new File([await file.arrayBuffer()], media.filename || "audio.ogg", {
			type: media.mimetype,
		}),
	);
	form.set("model", "whisper-large-v3");
	form.set("language", "es");
	form.set("response_format", "json");
	const res = await fetch(GROQ_URL, {
		method: "POST",
		headers: { Authorization: `Bearer ${env("GROQ_API_KEY")}` },
		body: form,
	});
	if (!res.ok) throw new Error(`Groq transcription failed: ${res.status}`);
	return z.object({ text: z.string() }).parse(await res.json()).text;
}

// Handles one WAHA webhook delivery; the returned status is the HTTP answer.
// 500 makes WAHA retry, and by then nothing of the message is stored.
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
	const phone = await senderPhone(payload.from, session);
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
		const reply = await fetch(`${env("WAHA_URL")}/api/sendText`, {
			method: "POST",
			headers: {
				"X-Api-Key": env("WAHA_API_KEY"),
				"content-type": "application/json",
			},
			body: JSON.stringify({
				session,
				chatId: payload.from,
				text,
				reply_to: payload.id,
			}),
		});
		if (!reply.ok) throw new Error(`WAHA reply failed: ${reply.status}`);
		return 200;
	} catch (e) {
		await db.delete(whatsappMessages).where(eq(whatsappMessages.id, claim.id));
		console.error(e);
		return 500;
	}
}
