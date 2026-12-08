import { afterAll, beforeAll, expect, test } from "bun:test";
import postgres from "postgres";
import { nonLocalHost } from "../../shared/db/local";

// Fake values: set before the app (and so auth) is imported.
process.env.BETTER_AUTH_SECRET = "test-secret-for-kation-0123456789abcdef";
process.env.BETTER_AUTH_URL = "http://localhost:3100";
process.env.GOOGLE_CLIENT_ID = "test-client-id";
process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
const { app, default: server } = await import("./server");

test("the server listens on the port of BETTER_AUTH_URL", () => {
	expect(server.port).toBe(3100);
});

test("auth health endpoint answers ok", async () => {
	const res = await app.request("/api/auth/ok");
	expect(res.status).toBe(200);
	expect(await res.json()).toEqual({ ok: true });
});

test("Google sign-in returns an authorization URL for our callback", async () => {
	const res = await app.request("/api/auth/sign-in/social", {
		method: "POST",
		headers: {
			"content-type": "application/json",
			origin: "http://localhost:3100",
		},
		body: JSON.stringify({ provider: "google", callbackURL: "/" }),
	});
	expect(res.status).toBe(200);
	const { url } = (await res.json()) as { url: string };
	expect(url).toStartWith("https://accounts.google.com/");
	expect(url).toContain("client_id=test-client-id");
	expect(url).toContain(
		"redirect_uri=http%3A%2F%2Flocalhost%3A3100%2Fapi%2Fauth%2Fcallback%2Fgoogle",
	);
});

// Real Better Auth flow; only Google's token endpoint is stubbed.
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
// These tests empty the users table.
if (nonLocalHost(url)) throw new Error("Tests only run on a local database.");
const sql = postgres(url);
const b64 = (o: unknown) =>
	Buffer.from(JSON.stringify(o)).toString("base64url");
let claims: Record<string, unknown> = {};
const realFetch = globalThis.fetch;

beforeAll(async () => {
	await sql`delete from users`;
	globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const url =
			typeof input === "string"
				? input
				: input instanceof URL
					? input.href
					: input.url;
		if (url === "https://oauth2.googleapis.com/token")
			return Response.json({
				access_token: "a",
				token_type: "Bearer",
				expires_in: 3600,
				id_token: `${b64({ alg: "none" })}.${b64(claims)}.`,
			});
		return realFetch(input, init);
	}) as typeof fetch;
});

afterAll(async () => {
	globalThis.fetch = realFetch;
	await sql`delete from users`;
	await sql.end();
});

async function signInWithGoogle(c: Record<string, unknown>) {
	claims = c;
	const start = await app.request("/api/auth/sign-in/social", {
		method: "POST",
		headers: {
			"content-type": "application/json",
			origin: "http://localhost:3100",
		},
		body: JSON.stringify({ provider: "google", callbackURL: "/" }),
	});
	const { url } = (await start.json()) as { url: string };
	const state = new URL(url).searchParams.get("state");
	const cookie = start.headers
		.getSetCookie()
		.map((x) => x.split(";")[0])
		.join("; ");
	return app.request(`/api/auth/callback/google?code=x&state=${state}`, {
		headers: { cookie },
	});
}

const counts = async () =>
	(
		await sql`select (select count(*) from users)::int as users, (select count(*) from sessions)::int as sessions`
	)[0];

test("an email not in users cannot sign in or create a user", async () => {
	const res = await signInWithGoogle({
		sub: "g1",
		email: "stranger@gmail.com",
		email_verified: true,
		name: "Stranger",
	});
	expect(res.headers.get("location")).toContain("error=signup_disabled");
	expect({ ...(await counts()) }).toEqual({ users: 0, sessions: 0 });
});

test("a pre-loaded verified user signs in, case-insensitively, without a new user", async () => {
	await sql`insert into users (name, email, email_verified) values ('Ada', 'ada@example.com', true)`;
	const res = await signInWithGoogle({
		sub: "g2",
		email: "Ada@Example.COM",
		email_verified: true,
		name: "Ada",
	});
	expect(res.headers.get("location")).toBe("/");
	expect(res.headers.getSetCookie().join()).toContain(
		"better-auth.session_token=",
	);
	expect({ ...(await counts()) }).toEqual({ users: 1, sessions: 1 });
});

test("a pre-loaded user without a verified email does not link", async () => {
	await sql`delete from users`;
	await sql`insert into users (name, email, email_verified) values ('Bob', 'bob@example.com', false)`;
	const res = await signInWithGoogle({
		sub: "g3",
		email: "bob@example.com",
		email_verified: true,
		name: "Bob",
	});
	expect(res.headers.get("location")).toContain("error=account_not_linked");
	expect({ ...(await counts()) }).toEqual({ users: 1, sessions: 0 });
});

test("email and password sign-up is disabled", async () => {
	const before = await counts();
	const res = await app.request("/api/auth/sign-up/email", {
		method: "POST",
		headers: {
			"content-type": "application/json",
			origin: "http://localhost:3100",
		},
		body: JSON.stringify({
			email: "e@example.com",
			password: "password1234",
			name: "E",
		}),
	});
	expect(res.status).toBe(400);
	expect({ ...(await counts()) }).toEqual({ ...before });
});
