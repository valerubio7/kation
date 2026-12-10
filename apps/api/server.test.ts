import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import { nonLocalHost } from "../../shared/db/local";
import {
	restoreFetch,
	signInWithGoogle as signIn,
	stubGoogleToken,
} from "./test-auth";

const web = mkdtempSync(join(tmpdir(), "kation-web-"));
mkdirSync(join(web, "assets"));
writeFileSync(join(web, "index.html"), "<!doctype html><title>spa</title>");
writeFileSync(join(web, "assets/a.js"), "console.log(1)");
process.env.WEB_DIST = web;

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

test("a non-/api path serves the SPA index.html, assets are served as files", async () => {
	for (const path of ["/", "/articulos?q=1", "/sign-in"]) {
		const res = await app.request(path);
		expect(res.status).toBe(200);
		expect(await res.text()).toContain("<title>spa</title>");
	}
	expect(await (await app.request("/assets/a.js")).text()).toBe(
		"console.log(1)",
	);
	expect((await app.request("/assets/missing.js")).status).toBe(404);
});

test("an unknown /api path stays a JSON 404", async () => {
	const res = await app.request("/api/nope");
	expect(res.status).toBe(404);
	expect(await res.json()).toEqual({ error: "Not found" });
});

// Real Better Auth flow; only Google's token endpoint is stubbed.
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
// These tests only touch users with a @kation-test.invalid email.
if (nonLocalHost(url)) throw new Error("Tests only run on a local database.");
const sql = postgres(url);
const mine = sql`email like '%@kation-test.invalid'`;
beforeAll(async () => {
	await sql`delete from users where ${mine}`;
	stubGoogleToken();
});

afterAll(async () => {
	rmSync(web, { recursive: true });
	restoreFetch();
	await sql`delete from users where ${mine}`;
	await sql.end();
});

const signInWithGoogle = (c: Record<string, unknown>) => signIn(app, c);

const counts = async () =>
	(
		await sql`select (select count(*) from users where ${mine})::int as users, (select count(*) from sessions where user_id in (select id from users where ${mine}))::int as sessions`
	)[0];

test("an email not in users cannot sign in or create a user", async () => {
	const res = await signInWithGoogle({
		sub: "g1",
		email: "stranger@kation-test.invalid",
		email_verified: true,
		name: "Stranger",
	});
	expect(res.headers.get("location")).toContain("error=signup_disabled");
	expect({ ...(await counts()) }).toEqual({ users: 0, sessions: 0 });
});

test("a pre-loaded verified user signs in, case-insensitively, without a new user", async () => {
	await sql`insert into users (name, email, email_verified) values ('Ada', 'ada@kation-test.invalid', true)`;
	const res = await signInWithGoogle({
		sub: "g2",
		email: "Ada@Kation-Test.INVALID",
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
	await sql`delete from users where ${mine}`;
	await sql`insert into users (name, email, email_verified) values ('Bob', 'bob@kation-test.invalid', false)`;
	const res = await signInWithGoogle({
		sub: "g3",
		email: "bob@kation-test.invalid",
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
			email: "e@kation-test.invalid",
			password: "password1234",
			name: "E",
		}),
	});
	expect(res.status).toBe(400);
	expect({ ...(await counts()) }).toEqual({ ...before });
});
