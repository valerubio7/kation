import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	expect,
	test,
} from "bun:test";
import { createHmac } from "node:crypto";
import postgres from "postgres";
import { nonLocalHost } from "../../shared/db/local";

// Fake values: set before the app is imported.
process.env.BETTER_AUTH_SECRET = "test-secret-for-kation-0123456789abcdef";
process.env.BETTER_AUTH_URL = "http://localhost:3100";
process.env.GOOGLE_CLIENT_ID = "test-client-id";
process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
process.env.WAHA_URL = "http://localhost:3010";
process.env.WAHA_API_KEY = "waha-key";
process.env.WAHA_HOOK_HMAC_KEY = "hmac-key";
process.env.GROQ_API_KEY = "groq-key";
const { app } = await import("../../apps/api/server");

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
// These tests only touch rows of their own test user (fake email and phone).
if (nonLocalHost(url)) throw new Error("Tests only run on a local database.");
const sql = postgres(url);

const EMAIL = "wa-test@kation-test.invalid";
const wipe = () =>
	sql`delete from whatsapp_messages where user_id in (select id from users where email = ${EMAIL})`;

const GROQ = "https://api.groq.com/openai/v1/audio/transcriptions";
const realFetch = globalThis.fetch;
type Call = { url: string; init?: RequestInit };
let calls: Call[] = [];
let groqStatus = 200;
let lidPn: string | null = null;
let lidStatus = 200;
let lidBody = "";
let mediaStatus = 200;
let mediaBody: BodyInit = "audio-bytes";
let mediaHeaders: Record<string, string> = {};
let mediaError: Error | null = null;
let groqText = "hola mundo";
let groqRaw: string | null = null;
let groqBodyError = false;

beforeAll(async () => {
	await sql`delete from users where email = ${EMAIL}`;
});
beforeEach(async () => {
	await wipe();
	await sql`delete from users where email = ${EMAIL}`;
	await sql`insert into users (name, email, phone) values ('Ada', ${EMAIL}, '5491100000001')`;
	calls = [];
	groqStatus = 200;
	lidPn = null;
	lidStatus = 200;
	lidBody = "";
	mediaStatus = 200;
	mediaBody = "audio-bytes";
	mediaHeaders = {};
	mediaError = null;
	groqText = "hola mundo";
	groqRaw = null;
	groqBodyError = false;
	globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const u = String(input instanceof Request ? input.url : input);
		calls.push({ url: u, init });
		if (u.includes("/lids/")) {
			if (lidStatus !== 200) return new Response("x", { status: lidStatus });
			if (lidBody) return new Response(lidBody);
			return Response.json({ lid: "x@lid", pn: lidPn });
		}
		if (u.includes("/api/files/")) {
			if (mediaError) throw mediaError;
			return new Response(mediaBody, {
				status: mediaStatus,
				headers: { "content-type": "audio/ogg", ...mediaHeaders },
			});
		}
		if (u === GROQ) {
			if (groqStatus !== 200)
				return new Response("boom", { status: groqStatus });
			if (groqBodyError)
				return new Response(
					new ReadableStream({
						pull(c) {
							c.error(new DOMException("cut", "TimeoutError"));
						},
					}),
				);
			return groqRaw !== null
				? new Response(groqRaw)
				: Response.json({ text: groqText });
		}
		if (u.endsWith("/api/sendText")) return Response.json({ id: "sent" });
		throw new Error(`unexpected fetch ${u}`);
	}) as typeof fetch;
});
afterEach(() => {
	globalThis.fetch = realFetch;
});
afterAll(async () => {
	await wipe();
	await sql`delete from users where email = ${EMAIL}`;
	await sql.end();
});

const audio = {
	hasMedia: true,
	media: {
		url: "http://localhost:3000/api/files/default/a.oga",
		mimetype: "audio/ogg; codecs=opus",
		filename: "a.oga",
	},
};
const hook = (payload: Record<string, unknown>, event = "message") => ({
	event,
	session: "default",
	payload: { id: "false_x_ID1", fromMe: false, ...payload },
});
const sign = (body: string) =>
	createHmac("sha512", "hmac-key").update(body).digest("hex");
const post = (body: unknown, signature?: string) => {
	const raw = JSON.stringify(body);
	return app.request("/webhooks/whatsapp", {
		method: "POST",
		headers: {
			"content-type": "application/json",
			"x-webhook-hmac": signature ?? sign(raw),
			"x-webhook-hmac-algorithm": "sha512",
		},
		body: raw,
	});
};
const header = (c: Call | undefined, name: string) =>
	(c?.init?.headers as Record<string, string> | undefined)?.[name];
const rows = async () =>
	await sql`select m.* from whatsapp_messages m join users u on u.id = m.user_id where u.email = ${EMAIL}`;
const bySuffix = (s: string) => calls.filter((c) => c.url.endsWith(s));

test("a missing or wrong signature is 401 with no effect", async () => {
	const body = hook({ from: "5491100000001@c.us", ...audio });
	const raw = JSON.stringify(body);
	const missing = await app.request("/webhooks/whatsapp", {
		method: "POST",
		body: raw,
	});
	expect(missing.status).toBe(401);
	expect((await post(body, "00")).status).toBe(401);
	expect((await post(body, sign(`${raw} `))).status).toBe(401);
	const good = sign(raw);
	for (const h of [
		"",
		`${good}zz`,
		`${good}a`,
		good.slice(0, 127),
		`0x${good}`,
	])
		expect((await post(body, h)).status).toBe(401);
	expect(calls).toHaveLength(0);
	expect(await rows()).toHaveLength(0);
});

test("own messages, groups and status broadcasts are ignored", async () => {
	for (const p of [
		{ from: "5491100000001@c.us", fromMe: true },
		{ from: "120363@g.us" },
		{ from: "status@broadcast" },
	]) {
		expect((await post(hook({ ...p, ...audio }))).status).toBe(200);
	}
	expect(
		(await post(hook({ from: "5491100000001@c.us" }, "message.ack"))).status,
	).toBe(200);
	expect(calls).toHaveLength(0);
	expect(await rows()).toHaveLength(0);
});

test("an unknown sender gets nothing: no media, Groq, reply or row", async () => {
	expect(
		(await post(hook({ from: "5491100000000@c.us", ...audio }))).status,
	).toBe(200);
	expect(calls).toHaveLength(0);
	// An @lid that WAHA cannot resolve is unknown too.
	expect((await post(hook({ from: "999@lid", ...audio }))).status).toBe(200);
	expect(calls.map((c) => c.url)).toEqual([
		"http://localhost:3010/api/default/lids/999%40lid",
	]);
	expect(await rows()).toHaveLength(0);
});

async function expectTranscribed(from: string) {
	const res = await post(hook({ from, ...audio }));
	expect(res.status).toBe(200);
	const groq = calls.filter((c) => c.url === GROQ);
	expect(groq).toHaveLength(1);
	const form = groq[0]?.init?.body as FormData;
	expect(form.get("model")).toBe("whisper-large-v3");
	expect(form.get("language")).toBe("es");
	expect(form.get("response_format")).toBe("json");
	expect(header(groq[0], "Authorization")).toBe("Bearer groq-key");
	const media = calls.find((c) => c.url.includes("/api/files/"));
	expect(media?.url).toBe("http://localhost:3010/api/files/default/a.oga");
	expect(header(media, "X-Api-Key")).toBe("waha-key");
	// Nothing goes back to WhatsApp until the agent exists.
	expect(bySuffix("/api/sendText")).toHaveLength(0);
	const r = await rows();
	expect(r).toHaveLength(1);
	expect(r[0]?.text).toBe("hola mundo");
	expect(r[0]?.wa_message_id).toBe("false_x_ID1");
}

test("a known sender by @c.us is transcribed and stored without a reply", () =>
	expectTranscribed("5491100000001@c.us"));

test("a known sender by @lid is resolved and transcribed", async () => {
	lidPn = "5491100000001@c.us";
	await expectTranscribed("123@lid");
	expect(calls[0]?.url).toBe(
		"http://localhost:3010/api/default/lids/123%40lid",
	);
	expect(header(calls[0], "X-Api-Key")).toBe("waha-key");
});

test("the Argentine mobile 9 is optional on either side", async () => {
	await expectTranscribed("541100000001@c.us");
	await wipe();
	await sql`update users set phone = '541100000001' where email = ${EMAIL}`;
	calls = [];
	await expectTranscribed("5491100000001@c.us");
});

test("a text message from a known sender does nothing", async () => {
	const res = await post(
		hook({ from: "5491100000001@c.us", hasMedia: false, body: "hola" }),
	);
	expect(res.status).toBe(200);
	const img = {
		hasMedia: true,
		media: {
			url: "http://localhost:3000/api/files/x.png",
			mimetype: "image/png",
		},
	};
	expect(
		(await post(hook({ from: "5491100000001@c.us", ...img }))).status,
	).toBe(200);
	expect(calls).toHaveLength(0);
	expect(await rows()).toHaveLength(0);
});

test("the same message twice is transcribed once", async () => {
	const body = hook({ from: "5491100000001@c.us", ...audio });
	expect((await post(body)).status).toBe(200);
	expect((await post(body)).status).toBe(200);
	expect(calls.filter((c) => c.url === GROQ)).toHaveLength(1);
	expect(await rows()).toHaveLength(1);
});

test("a Groq failure is 500 and leaves no row", async () => {
	groqStatus = 500;
	const body = hook({ from: "5491100000001@c.us", ...audio });
	expect((await post(body)).status).toBe(500);
	expect(await rows()).toHaveLength(0);
	// WAHA retries: the same message now goes through.
	groqStatus = 200;
	expect((await post(body)).status).toBe(200);
	expect(await rows()).toHaveLength(1);
});

const known = () => hook({ from: "5491100000001@c.us", ...audio });
const onlyRow = async () => {
	const r = await rows();
	expect(r).toHaveLength(1);
	return r[0];
};

test("every outbound call has a 30 s timeout", async () => {
	lidPn = "5491100000001@c.us";
	expect((await post(hook({ from: "1@lid", ...audio }))).status).toBe(200);
	expect(calls).toHaveLength(3);
	for (const c of calls) expect(c.init?.signal).toBeInstanceOf(AbortSignal);
});

test("a media download timeout is transient: 500 and no row", async () => {
	mediaError = new DOMException("timed out", "TimeoutError");
	expect((await post(known())).status).toBe(500);
	expect(await rows()).toHaveLength(0);
	expect(calls.filter((c) => c.url === GROQ)).toHaveLength(0);
});

test.each([503, 401, 403, 408, 429])(
	"a media download %p is 500 with no row, and a retry works",
	async (status) => {
		mediaStatus = status;
		expect((await post(known())).status).toBe(500);
		expect(await rows()).toHaveLength(0);
		expect(calls.filter((c) => c.url === GROQ)).toHaveLength(0);
		mediaStatus = 200;
		expect((await post(known())).status).toBe(200);
		expect((await onlyRow())?.text).toBe("hola mundo");
	},
);

test("a media download 404 is a failed row, never retried", async () => {
	mediaStatus = 404;
	expect((await post(known())).status).toBe(200);
	const row = await onlyRow();
	expect(row?.text).toBeNull();
	expect(row?.error).toBe("media download failed: 404");
	const before = calls.length;
	expect((await post(known())).status).toBe(200);
	expect(calls).toHaveLength(before);
	expect(calls.filter((c) => c.url === GROQ)).toHaveLength(0);
	expect(await rows()).toHaveLength(1);
});

test("an @lid lookup 5xx is 500 with no media, Groq or row", async () => {
	lidStatus = 502;
	expect((await post(hook({ from: "1@lid", ...audio }))).status).toBe(500);
	expect(calls).toHaveLength(1);
	expect(await rows()).toHaveLength(0);
});

test("an @lid lookup network error or bad body is 500", async () => {
	lidBody = "not json";
	expect((await post(hook({ from: "1@lid", ...audio }))).status).toBe(500);
	lidBody = "";
	globalThis.fetch = (async () => {
		throw new DOMException("timed out", "TimeoutError");
	}) as unknown as typeof fetch;
	expect((await post(hook({ from: "1@lid", ...audio }))).status).toBe(500);
	expect(await rows()).toHaveLength(0);
});

test("an @lid lookup 404 or a non-@c.us pn is an unknown sender", async () => {
	lidStatus = 404;
	expect((await post(hook({ from: "1@lid", ...audio }))).status).toBe(200);
	lidStatus = 200;
	lidPn = "123@lid";
	expect((await post(hook({ from: "1@lid", ...audio }))).status).toBe(200);
	expect(calls).toHaveLength(2);
	expect(await rows()).toHaveLength(0);
});

test("an empty or blank transcription is a failed row, never retried", async () => {
	groqText = "  \n ";
	expect((await post(known())).status).toBe(200);
	const row = await onlyRow();
	expect(row?.text).toBeNull();
	expect(row?.error).toBe("empty transcription");
	const before = calls.length;
	expect((await post(known())).status).toBe(200);
	expect(calls).toHaveLength(before);
});

test("a Groq 4xx is permanent, 429 is transient", async () => {
	groqStatus = 400;
	expect((await post(known())).status).toBe(200);
	const row = await onlyRow();
	expect(row?.text).toBeNull();
	expect(row?.error).toBe("transcription failed: 400");
	await wipe();
	groqStatus = 429;
	expect((await post(known())).status).toBe(500);
	expect(await rows()).toHaveLength(0);
});

test("an unparseable Groq response is a failed row", async () => {
	groqRaw = "not json";
	expect((await post(known())).status).toBe(200);
	const row = await onlyRow();
	expect(row?.text).toBeNull();
	expect(row?.error).toBe("unparseable transcription response");
});

test("audio over 16 MB is a failed row without calling Groq", async () => {
	mediaBody = new Uint8Array(16 * 1024 * 1024 + 1);
	expect((await post(known())).status).toBe(200);
	expect((await onlyRow())?.error).toBe("audio too large");
	expect(calls.filter((c) => c.url === GROQ)).toHaveLength(0);
	// Also by the declared length, before reading the body.
	await wipe();
	mediaBody = "x";
	mediaHeaders = { "content-length": String(16 * 1024 * 1024 + 1) };
	expect((await post(known())).status).toBe(200);
	expect((await onlyRow())?.error).toBe("audio too large");
	expect(calls.filter((c) => c.url === GROQ)).toHaveLength(0);
});

test("a body over 1 MB is 413 with no effect", async () => {
	const raw = JSON.stringify({ ...known(), pad: "x".repeat(1024 * 1024) });
	const res = await app.request("/webhooks/whatsapp", {
		method: "POST",
		headers: { "x-webhook-hmac": sign(raw) },
		body: raw,
	});
	expect(res.status).toBe(413);
	expect(calls).toHaveLength(0);
	expect(await rows()).toHaveLength(0);
});

test.each([
	"http://localhost:3000/api/default/sessions/stop",
	"http://localhost:3000/api/files/..%2f..%2fdefault/sessions/stop",
])(
	"a media path outside /api/files/ is a failed row with no download %p",
	async (url) => {
		const bad = { hasMedia: true, media: { url, mimetype: "audio/ogg" } };
		expect(
			(await post(hook({ from: "5491100000001@c.us", ...bad }))).status,
		).toBe(200);
		expect((await onlyRow())?.error).toBe("invalid media path");
		expect(calls).toHaveLength(0);
	},
);

test("a Groq body read failure is transient: 500 and no row", async () => {
	groqBodyError = true;
	expect((await post(known())).status).toBe(500);
	expect(await rows()).toHaveLength(0);
});

test("a failed @lid lookup logs no message id: the sender may be a customer", async () => {
	const logged: string[] = [];
	const orig = console.error;
	console.error = (...a: unknown[]) =>
		void logged.push(a.map(String).join(" "));
	try {
		lidStatus = 502;
		expect((await post(hook({ from: "777@lid", ...audio }))).status).toBe(500);
	} finally {
		console.error = orig;
	}
	expect(logged).toHaveLength(1);
	expect(logged.join("")).not.toContain("777");
	expect(logged.join("")).not.toContain("false_x_ID1");
});

test("an invalid session is 400 after the signature check", async () => {
	const body = { ...known(), session: "../x" };
	expect((await post(body)).status).toBe(400);
	expect((await post(body, "00")).status).toBe(401);
	expect(calls).toHaveLength(0);
	expect(await rows()).toHaveLength(0);
});
