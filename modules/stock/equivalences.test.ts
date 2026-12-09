import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import postgres from "postgres";
import {
	restoreFetch,
	signInWithGoogle,
	stubGoogleToken,
} from "../../apps/api/test-auth";
import { nonLocalHost } from "../../shared/db/local";

process.env.BETTER_AUTH_SECRET = "test-secret-for-kation-0123456789abcdef";
process.env.BETTER_AUTH_URL = "http://localhost:3100";
process.env.GOOGLE_CLIENT_ID = "test-client-id";
process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
const { app } = await import("../../apps/api/server");

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
if (nonLocalHost(url)) throw new Error("Tests only run on a local database.");
const sql = postgres(url);

// biome-ignore lint/suspicious/noExplicitAny: loose JSON in assertions
type Any = any;

// Everything these tests create starts with P and is removed by name.
const P = "ZT3";
const EMAIL = "equivalences-tester@example.com";
let cookie = "";

async function clean() {
	await sql`delete from variants where article_id in (select id from articles where trim(name) like ${`${P}%`})`;
	await sql`delete from articles where trim(name) like ${`${P}%`}`;
	await sql`delete from colors where name like ${`${P}%`}`;
	await sql`delete from locations where name like ${`${P}%`}`;
}

beforeAll(async () => {
	stubGoogleToken();
	await sql`delete from users where email = ${EMAIL}`;
	await sql`insert into users (name, email, email_verified) values ('Tester', ${EMAIL}, true)`;
	const res = await signInWithGoogle(app, {
		sub: "g-equivalences",
		email: EMAIL,
		email_verified: true,
		name: "Tester",
	});
	cookie = res.headers
		.getSetCookie()
		.map((x) => x.split(";")[0])
		.join("; ");
	await clean();
});
beforeEach(clean);
afterAll(async () => {
	await clean();
	await sql`delete from users where email = ${EMAIL}`;
	restoreFetch();
	await sql.end();
});

async function call(method: string, path: string, body?: unknown) {
	const res = await app.request(`/api/stock${path}`, {
		method,
		headers: {
			cookie,
			...(body === undefined ? {} : { "content-type": "application/json" }),
		},
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	return { status: res.status, body: (await res.json()) as Any };
}

// Created once per test, on first use.
async function catalog(table: "locations" | "colors", name: string) {
	const [row] = await sql`select id from ${sql(table)} where name = ${name}`;
	return (row?.id ??
		(await call("POST", `/${table}`, { name, swatch: "#A1B2C3" })).body
			.id) as string;
}

// An article with `quantity` units of `size`.
async function mkStocked(
	name: string,
	sizeType: string,
	size: string,
	quantity: number,
) {
	const id = (
		await call("POST", "/articles", {
			code: `${P}-${name}`,
			name: `${P} ${name}`,
			sizeType,
			locationId: await catalog("locations", `${P} Loc`),
		})
	).body.id as string;
	await call("POST", `/articles/${id}/entries`, { quantity: 5 });
	const r = await call("POST", `/articles/${id}/classify`, {
		size,
		colorId: await catalog("colors", `${P} Rosa`),
		quantity,
	});
	expect(r.status).toBe(200);
	return id;
}

const names = async (query: string) =>
	(await call("GET", `/articles${query}`)).body
		.filter((a: Any) => a.name.startsWith(P))
		.map((a: Any) => a.name)
		.sort();

test("filter by size finds equivalents in every format and excludes zero quantity", async () => {
	await mkStocked("A", "letters", "M", 3);
	await mkStocked("B", "numbers", "38", 2);
	await mkStocked("C", "letters", "L", 4);
	const d = await mkStocked("D", "letters", "M", 1);
	const [v] = await sql`select id from variants where article_id = ${d}`;
	await call("PUT", `/variants/${v.id}/quantity`, { quantity: 0 });
	const both = [`${P} A`, `${P} B`];
	for (const size of ["M", "m", "38", "2", "95"])
		expect([size, await names(`?size=${size}`)]).toEqual([size, both]);
	expect(await names("?size=L")).toEqual([`${P} C`]);
	expect(await names("?size=ÚNICO")).toEqual([]);
	expect(await names("?size=M&q=ZT3%20b")).toEqual([`${P} B`]);
	expect(await names(`?size=M&q=${P}-A`)).toEqual([`${P} A`]);
});

test("filter by an unknown size is 400", async () => {
	for (const s of ["nope", "XXL", "39"])
		expect(await call("GET", `/articles?size=${s}`)).toEqual({
			status: 400,
			body: { error: `Unknown size: ${s}` },
		});
});
