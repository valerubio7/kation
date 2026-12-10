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

// Everything these tests create starts with P and is removed by name.
// biome-ignore lint/suspicious/noExplicitAny: loose JSON in assertions
type Any = any;

const P = "ZT2";
const EMAIL = "stock-tester@example.com";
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
		sub: "g-stock",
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

async function call(method: string, path: string, body?: unknown, auth = true) {
	const res = await app.request(`/api/stock${path}`, {
		method,
		headers: {
			...(auth ? { cookie } : {}),
			...(body === undefined ? {} : { "content-type": "application/json" }),
		},
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	return { status: res.status, body: (await res.json()) as Any };
}

const rows = async (q: Promise<unknown>) => Array.from((await q) as Any[]);
// Unique article codes within a run (the table is cleaned before each test).
let seq = 0;
const nextCode = () => `${P}-${++seq}`;
const article = (name: string, loc: string, extra: object = {}) =>
	call("POST", "/articles", {
		code: nextCode(),
		name,
		sizeType: "letters",
		locationId: loc,
		...extra,
	});

const mkLocation = async (name = `${P} Deposito`) =>
	(await call("POST", "/locations", { name })).body.id as string;
const mkColor = async (name = `${P} Rosa`) =>
	(await call("POST", "/colors", { name, swatch: "#A1B2C3" })).body
		.id as string;
async function mkArticle(name = `${P} Remera`, sizeType = "letters") {
	const locationId = await mkLocation(`${P} Loc ${name}`);
	return (
		await call("POST", "/articles", {
			code: nextCode(),
			name,
			sizeType,
			locationId,
		})
	).body.id as string;
}
const unsorted = async (id: string) =>
	(await sql`select unsorted_quantity as q from articles where id = ${id}`)[0]
		.q as number;
const variantRows = (id: string) =>
	rows(
		sql`select size, color_id, description, quantity from variants where article_id = ${id} order by description`,
	);

test("sizes: the fixed list, ordered by format then table row, with equivalents", async () => {
	const r = await call("GET", "/sizes");
	expect(r.status).toBe(200);
	expect(r.body.map((s: Any) => `${s.type}:${s.name}`)).toEqual([
		..."XS S M L XL 2XL 3XL".split(" ").map((n) => `letters:${n}`),
		..."34 36 38 40 42 44 46".split(" ").map((n) => `numbers:${n}`),
		..."1 2 3 4 5 6".split(" ").map((n) => `numbered:${n}`),
		..."85 90 95 100 105 110".split(" ").map((n) => `asian:${n}`),
		"single:ÚNICO",
	]);
	const by = (n: string) => r.body.find((s: Any) => s.name === n);
	expect(by("XS").equivalents).toEqual(["34", "85"]);
	expect(by("M").equivalents).toEqual(["38", "2", "95"]);
	expect(by("38").equivalents).toEqual(["M", "2", "95"]);
	expect(by("3XL").equivalents).toEqual(["46", "6"]);
	expect(by("6").equivalents).toEqual(["3XL", "46"]);
	expect(by("110").equivalents).toEqual(["2XL", "44", "5"]);
	expect(by("ÚNICO").equivalents).toEqual([]);
});

test("sizes and equivalences cannot be changed: those routes do not exist", async () => {
	const id = crypto.randomUUID();
	for (const [m, p, b] of [
		["POST", "/sizes", { name: "XXL", type: "letters" }],
		["PUT", "/sizes", {}],
		["DELETE", "/sizes/M", undefined],
		["GET", "/size-equivalences", undefined],
		["POST", "/size-equivalences", {}],
		["DELETE", `/size-equivalences/${id}`, undefined],
		["PUT", `/size-equivalences/${id}/cells/letters`, { sizeId: null }],
	] as [string, string, unknown][]) {
		const res = await app.request(`/api/stock${p}`, {
			method: m,
			headers: { cookie, "content-type": "application/json" },
			body: b === undefined ? undefined : JSON.stringify(b),
		});
		expect([m, p, res.status]).toEqual([m, p, 404]);
	}
	expect((await call("GET", "/sizes")).body).toHaveLength(27);
});

test("every stock endpoint answers 401 without a session", async () => {
	for (const [m, p] of [
		["GET", "/sizes"],
		["POST", "/colors"],
		["GET", "/locations"],
		["POST", "/articles"],
		["GET", "/articles?q=1000"],
		["GET", "/articles/x"],
		["POST", "/articles/x/entries"],
		["POST", "/articles/x/classify"],
		["POST", "/variants/x/outlet"],
		["PATCH", "/articles/x/location"],
	]) {
		const r = await call(m, p, m === "GET" ? undefined : {}, false);
		expect([m, p, r.status, r.body]).toEqual([
			m,
			p,
			401,
			{ error: "Not signed in" },
		]);
	}
});

test("colors: create trims, duplicate is case-insensitive 409, list sorted", async () => {
	const a = await call("POST", "/colors", {
		name: `  ${P} Rosa `,
		swatch: "#f4a6c0",
	});
	expect(a.status).toBe(201);
	expect(a.body.name).toBe(`${P} Rosa`);
	expect(a.body.swatch).toBe("#F4A6C0");
	await call("POST", "/colors", { name: `${P} Azul`, swatch: "#1B2A5C" });
	const dup = await call("POST", "/colors", {
		name: `${P} ROSA`,
		swatch: "#F4A6C0",
	});
	expect(dup).toEqual({
		status: 409,
		body: { error: `Color already exists: ${P} ROSA` },
	});
	const mine = (await call("GET", "/colors")).body
		.filter((c: Any) => c.name.startsWith(P))
		.map((c: Any) => [c.name, c.swatch]);
	expect(mine).toEqual([
		[`${P} Azul`, "#1B2A5C"],
		[`${P} Rosa`, "#F4A6C0"],
	]);
	expect(
		(
			await sql`select count(*)::int as n from colors where name like ${`${P}%`}`
		)[0].n,
	).toBe(2);
});

test("colors: swatch is required and must be #RRGGBB; rejected input stores nothing", async () => {
	const error = { error: "Swatch must be a color like #A1B2C3" };
	for (const swatch of [
		undefined,
		"",
		"F4A6C0",
		"#F4A6C",
		"#F4A6C0F",
		"#G4A6C0",
		5,
	])
		expect([
			swatch,
			await call("POST", "/colors", { name: `${P} Bad`, swatch }),
		]).toEqual([swatch, { status: 400, body: error }]);
	expect(
		(
			await sql`select count(*)::int as n from colors where name = ${`${P} Bad`}`
		)[0].n,
	).toBe(0);
});

test("article list and search items carry the colors of variants with stock, by name", async () => {
	const id = await mkArticle();
	const rosa = await mkColor(`${P} Rosa`);
	const azul = await mkColor(`${P} Azul`);
	const gone = await mkColor(`${P} Gone`);
	await call("POST", `/articles/${id}/entries`, { quantity: 10 });
	for (const [sz, co, d] of [
		["S", rosa, ""],
		["M", rosa, "lisa"],
		["M", azul, ""],
		["L", gone, ""],
	])
		await call("POST", `/articles/${id}/classify`, {
			size: sz,
			colorId: co,
			description: d,
			quantity: 1,
		});
	const [{ id: goneVariant }] =
		await sql`select id from variants where article_id = ${id} and size = 'L'`;
	await sql`update variants set quantity = 0 where id = ${goneVariant}`;
	const expected = [
		{ name: `${P} Azul`, swatch: "#A1B2C3" },
		{ name: `${P} Rosa`, swatch: "#A1B2C3" },
	];
	const listed = (await call("GET", "/articles")).body.find(
		(x: Any) => x.id === id,
	);
	expect(listed.colors).toEqual(expected);
	const found = await call(
		"GET",
		`/articles?q=${encodeURIComponent(listed.name)}`,
	);
	expect(found.body.map((x: Any) => x.colors)).toEqual([expected]);
	const none = await mkArticle(`${P} Sin stock`);
	expect(
		(await call("GET", "/articles")).body.find((x: Any) => x.id === none)
			.colors,
	).toEqual([]);
});

test("locations: create trims, duplicate is case-insensitive 409, list sorted", async () => {
	const a = await call("POST", "/locations", { name: ` ${P} B ` });
	expect(a.status).toBe(201);
	await call("POST", "/locations", { name: `${P} A` });
	const dup = await call("POST", "/locations", { name: `${P} b` });
	expect(dup).toEqual({
		status: 409,
		body: { error: `Location already exists: ${P} b` },
	});
	const mine = (await call("GET", "/locations")).body
		.filter((c: Any) => c.name.startsWith(P))
		.map((c: Any) => c.name);
	expect(mine).toEqual([`${P} A`, `${P} B`]);
	expect(
		(
			await sql`select count(*)::int as n from locations where name like ${`${P}%`}`
		)[0].n,
	).toBe(2);
});

test("articles: code is stored uppercase, response shape and defaults", async () => {
	const loc = await mkLocation();
	const a = await call("POST", "/articles", {
		code: `  ${P.toLowerCase()}-a1 `,
		name: `  ${P} Uno `,
		sizeType: "letters",
		locationId: loc,
	});
	expect(a.status).toBe(201);
	expect(a.body).toEqual({
		id: a.body.id,
		code: `${P}-A1`,
		name: `${P} Uno`,
		enteredOn: a.body.enteredOn,
		location: `${P} Deposito`,
		sizeType: "letters",
		unsortedQuantity: 0,
		outletQuantity: 0,
		listPrice: null,
		outletPrice: null,
		stock: 0,
		photo: null,
		colors: [],
	});
	expect(a.body.enteredOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
	expect(
		(await sql`select code from articles where id = ${a.body.id}`)[0].code,
	).toBe(`${P}-A1`);
	// Removed fields are ignored on input and never come back.
	const b = await article(`${P} Dos`, loc, {
		sizeType: "single",
		supplierCode: "SUP-1",
		outlet: true,
	});
	expect(b.status).toBe(201);
	expect(b.body.outletQuantity).toBe(0);
	expect(b.body).not.toHaveProperty("supplierCode");
	expect(b.body).not.toHaveProperty("outlet");
	const detail = (await call("GET", `/articles/${b.body.id}`)).body;
	const listed = (await call("GET", "/articles")).body.find(
		(x: Any) => x.id === b.body.id,
	);
	for (const x of [detail, listed]) {
		expect(x).not.toHaveProperty("supplierCode");
		expect(x).not.toHaveProperty("outlet");
		expect(x.outletQuantity).toBe(0);
	}
});

const CODE_ERROR =
	"Code must be 1 to 20 letters, numbers or single hyphens, without a hyphen at the start or end";

test("articles: code is required", async () => {
	const loc = await mkLocation();
	const r = await call("POST", "/articles", {
		name: `${P} x`,
		sizeType: "letters",
		locationId: loc,
	});
	expect(r.status).toBe(400);
	expect(r.body.error).toStartWith("code: ");
	expect(
		(
			await sql`select count(*)::int as n from articles where name like ${`${P}%`}`
		)[0].n,
	).toBe(0);
});

test("articles: invalid codes are 400 with the exact message and create nothing", async () => {
	const loc = await mkLocation();
	for (const code of [
		"",
		"  ",
		"A".repeat(21),
		"-AB",
		"AB-",
		"A--B",
		"A B",
		"AÑO",
		"A_B",
	]) {
		const r = await article(`${P} bad`, loc, { code });
		expect([code, r]).toEqual([
			code,
			{ status: 400, body: { error: CODE_ERROR } },
		]);
	}
	expect(
		(
			await sql`select count(*)::int as n from articles where name like ${`${P}%`}`
		)[0].n,
	).toBe(0);
});

test("articles: a code of 20 characters is accepted", async () => {
	const loc = await mkLocation();
	const code = `${P}-${"9".repeat(16)}`;
	expect(code).toHaveLength(20);
	const r = await article(`${P} max`, loc, { code });
	expect([r.status, r.body.code]).toEqual([201, code]);
});

test("articles: duplicate code, even in another case, is 409 and creates nothing", async () => {
	const loc = await mkLocation();
	await article(`${P} Uno`, loc, { code: `${P}-D1` });
	const dup = await article(`${P} Dos`, loc, { code: `${P.toLowerCase()}-d1` });
	expect(dup).toEqual({
		status: 409,
		body: { error: `Article code already exists: ${P}-D1` },
	});
	expect(
		(
			await sql`select count(*)::int as n from articles where name like ${`${P}%`}`
		)[0].n,
	).toBe(1);
});

test("articles: no route changes the code", async () => {
	const id = await mkArticle();
	const before = (await call("GET", `/articles/${id}`)).body.code;
	const loc2 = await mkLocation(`${P} Otro`);
	const r = await call("PATCH", `/articles/${id}/location`, {
		locationId: loc2,
		code: "HACK",
	});
	expect([r.status, r.body.code]).toEqual([200, before]);
	for (const [m, path] of [
		["PATCH", `/articles/${id}`],
		["PUT", `/articles/${id}`],
		["PUT", `/articles/${id}/code`],
	]) {
		expect((await call(m, path, { code: "HACK" })).status).toBe(404);
	}
	expect((await call("GET", `/articles/${id}`)).body.code).toBe(before);
});

test("articles: duplicate name (case and spaces) is 409 and creates nothing", async () => {
	const loc = await mkLocation();
	await article(`${P} Uno`, loc);
	const dup = await article(`  ${P} UNO `, loc);
	expect(dup).toEqual({
		status: 409,
		body: { error: `Article name already exists: ${P} UNO` },
	});
	expect(
		(
			await sql`select count(*)::int as n from articles where name like ${`${P}%`}`
		)[0].n,
	).toBe(1);
});

test("articles: invalid input is 400 and unknown location is 404", async () => {
	const loc = await mkLocation();
	const bad = [
		{ code: nextCode(), sizeType: "letters", locationId: loc },
		{ code: nextCode(), name: "  ", sizeType: "letters", locationId: loc },
		{ code: nextCode(), name: `${P} x`, sizeType: "huge", locationId: loc },
		{
			code: nextCode(),
			name: `${P} x`,
			sizeType: "letters",
			locationId: "nope",
		},
	];
	for (const b of bad) {
		const r = await call("POST", "/articles", b);
		expect(r.status).toBe(400);
		expect(typeof r.body.error).toBe("string");
	}
	const r = await call("POST", "/articles", {
		code: nextCode(),
		name: `${P} x`,
		sizeType: "letters",
		locationId: crypto.randomUUID(),
	});
	expect(r).toEqual({ status: 404, body: { error: "Location not found" } });
	expect(
		(
			await sql`select count(*)::int as n from articles where name like ${`${P}%`}`
		)[0].n,
	).toBe(0);
});

test("search: code prefix first (by code), then name contains (by name), no duplicates", async () => {
	const loc = await mkLocation();
	const byName = await article(`${P} Zeta ${P}-B`, loc, { code: `${P}-Z` });
	const second = await article(`${P} Alfa`, loc, { code: `${P}-B2` });
	const first = await article(`${P} Beta`, loc, { code: `${P}-B1` });
	const q = `${P.toLowerCase()}-b`;
	const r = await call("GET", `/articles?q=${q}`);
	// Prefix matches by code (B1, B2), then the name match (Z) once.
	expect(r.body.map((x: Any) => x.id)).toEqual([
		first.body.id,
		second.body.id,
		byName.body.id,
	]);
	const names = await call("GET", `/articles?q=${encodeURIComponent("alfa")}`);
	expect(names.body.map((x: Any) => x.id)).toEqual([second.body.id]);
	expect((await call("GET", "/articles?q=zzzz-nothing")).body).toEqual([]);
});

test("search: LIKE metacharacters are literal", async () => {
	const loc = await mkLocation();
	const pct = await article(`${P} 100% algodon`, loc, { code: `${P}-P1` });
	await article(`${P} 100 lino`, loc, { code: `${P}-P2` });
	await article(`${P} a_b`, loc, { code: `${P}-P3` });
	await article(`${P} axb`, loc, { code: `${P}-P4` });
	await article(`${P} back\\slash`, loc, { code: `${P}-P5` });
	const ids = async (q: string) =>
		(await call("GET", `/articles?q=${encodeURIComponent(q)}`)).body.map(
			(x: Any) => x.name,
		);
	expect(await ids("100%")).toEqual([`${P} 100% algodon`]);
	expect(await ids("a_b")).toEqual([`${P} a_b`]);
	expect(await ids("%")).toEqual([`${P} 100% algodon`]);
	expect(await ids("\\")).toEqual([`${P} back\\slash`]);
	expect(await ids(`${P}-P%`)).toEqual([]);
	expect(pct.status).toBe(201);
});

test("without q, lists every article, newest first", async () => {
	const loc = await mkLocation();
	await article(`${P} Viejo`, loc);
	await sql`update articles set created_at = now() - interval '2 days' where name = ${`${P} Viejo`}`;
	const a = await article(`${P} Primero`, loc);
	const b = await article(`${P} Segundo`, loc);
	for (const p of ["/articles", "/articles?q=", "/articles?q=%20"]) {
		const r = await call("GET", p);
		expect(r.status).toBe(200);
		const mine = r.body
			.filter((x: Any) => x.name.startsWith(P))
			.map((x: Any) => x.name);
		expect(mine).toEqual([`${P} Segundo`, `${P} Primero`, `${P} Viejo`]);
	}
	expect([a.status, b.status]).toEqual([201, 201]);
});

test("an article's stock counts only classified units, not unsorted ones", async () => {
	const id = await mkArticle();
	const m = "M";
	const rosa = await mkColor();
	await call("POST", `/articles/${id}/entries`, { quantity: 10 });
	await call("POST", `/articles/${id}/classify`, {
		size: m,
		colorId: rosa,
		quantity: 3,
	});
	await call("POST", `/articles/${id}/classify`, {
		size: m,
		colorId: rosa,
		description: "con flores",
		quantity: 2,
	});
	const listed = (await call("GET", "/articles")).body.find(
		(x: Any) => x.id === id,
	);
	expect([listed.unsortedQuantity, listed.stock]).toEqual([5, 5]);
	const detail = (await call("GET", `/articles/${id}`)).body;
	expect([detail.unsortedQuantity, detail.stock]).toEqual([5, 5]);
	const rows = await call(
		"GET",
		`/articles?q=${encodeURIComponent(listed.name)}`,
	);
	expect(rows.body.map((x: Any) => x.stock)).toEqual([5]);
});

test("article detail lists variants sorted by size, color, description; unknown ids are 404", async () => {
	const id = await mkArticle();
	const m = "M";
	const s = "S";
	const rosa = await mkColor(`${P} Rosa`);
	const azul = await mkColor(`${P} Azul`);
	await call("POST", `/articles/${id}/entries`, { quantity: 10 });
	for (const [sz, co, d] of [
		[s, rosa, ""],
		[m, rosa, "lisa"],
		[m, azul, "b"],
		[m, azul, "a"],
	])
		await call("POST", `/articles/${id}/classify`, {
			size: sz,
			colorId: co,
			description: d,
			quantity: 1,
		});
	const r = await call("GET", `/articles/${id}`);
	expect(r.status).toBe(200);
	expect(r.body.unsortedQuantity).toBe(6);
	expect(r.body.variants.map(({ id: _i, ...x }: Any) => x)).toEqual([
		{
			size: "M",
			colorId: azul,
			color: `${P} Azul`,
			description: "a",
			quantity: 1,
			photo: null,
			sizeEquivalents: ["38", "2", "95"],
		},
		{
			size: "M",
			colorId: azul,
			color: `${P} Azul`,
			description: "b",
			quantity: 1,
			photo: null,
			sizeEquivalents: ["38", "2", "95"],
		},
		{
			size: "M",
			colorId: rosa,
			color: `${P} Rosa`,
			description: "lisa",
			quantity: 1,
			photo: null,
			sizeEquivalents: ["38", "2", "95"],
		},
		{
			size: "S",
			colorId: rosa,
			color: `${P} Rosa`,
			description: "",
			quantity: 1,
			photo: null,
			sizeEquivalents: ["36", "1", "90"],
		},
	]);
	const missing = { status: 404, body: { error: "Article not found" } };
	expect(await call("GET", `/articles/${crypto.randomUUID()}`)).toEqual(
		missing,
	);
	expect(await call("GET", "/articles/not-a-uuid")).toEqual(missing);
	expect(
		await call("POST", `/articles/${crypto.randomUUID()}/entries`, {
			quantity: 1,
		}),
	).toEqual(missing);
	expect(
		await call("PATCH", `/articles/${crypto.randomUUID()}/location`, {
			locationId: await mkLocation(`${P} X`),
		}),
	).toEqual(missing);
});

test("entries add to the unsorted quantity; invalid quantity is 400 and changes nothing", async () => {
	const id = await mkArticle();
	const a = await call("POST", `/articles/${id}/entries`, { quantity: 5 });
	expect(a.status).toBe(200);
	expect(a.body.unsortedQuantity).toBe(5);
	const b = await call("POST", `/articles/${id}/entries`, { quantity: 3 });
	expect(b.body.unsortedQuantity).toBe(8);
	for (const q of [0, -1, 1.5, "2", undefined]) {
		const r = await call("POST", `/articles/${id}/entries`, { quantity: q });
		expect(r.status).toBe(400);
	}
	expect(await unsorted(id)).toBe(8);
});

test("a total past the integer limit is 400 and changes nothing", async () => {
	const id = await mkArticle();
	await call("POST", `/articles/${id}/entries`, { quantity: 2147483647 });
	const r = await call("POST", `/articles/${id}/entries`, { quantity: 1 });
	expect(r).toEqual({ status: 400, body: { error: "Quantity too large" } });
	expect(await unsorted(id)).toBe(2147483647);
});

test("a NUL character in text is 400 and creates nothing", async () => {
	const r = await call("POST", "/colors", {
		name: `${P} a\u0000b`,
		swatch: "#F4A6C0",
	});
	expect(r).toEqual({ status: 400, body: { error: "Invalid characters" } });
	const q = await call("GET", "/articles?q=a%00b");
	expect(q).toEqual({ status: 400, body: { error: "Invalid characters" } });
});

test("classify moves units and accumulates on the same size+color+description", async () => {
	const id = await mkArticle();
	const m = "M";
	const rosa = await mkColor();
	await call("POST", `/articles/${id}/entries`, { quantity: 10 });
	const a = await call("POST", `/articles/${id}/classify`, {
		size: m,
		colorId: rosa,
		quantity: 5,
	});
	expect(a.status).toBe(200);
	expect(a.body.unsortedQuantity).toBe(5);
	await call("POST", `/articles/${id}/classify`, {
		size: m,
		colorId: rosa,
		description: "  ",
		quantity: 2,
	});
	expect(await variantRows(id)).toMatchObject([
		{ description: "", quantity: 7 },
	]);
	await call("POST", `/articles/${id}/classify`, {
		size: m,
		colorId: rosa,
		description: "  Floral ",
		quantity: 1,
	});
	await call("POST", `/articles/${id}/classify`, {
		size: m,
		colorId: rosa,
		description: "FLORAL",
		quantity: 1,
	});
	expect(await variantRows(id)).toMatchObject([
		{ description: "", quantity: 7 },
		{ description: "Floral", quantity: 2 },
	]);
	expect(await unsorted(id)).toBe(1);
});

test("classify refuses more than available, changing nothing", async () => {
	const id = await mkArticle();
	const m = "M";
	const rosa = await mkColor();
	await call("POST", `/articles/${id}/entries`, { quantity: 3 });
	const r = await call("POST", `/articles/${id}/classify`, {
		size: m,
		colorId: rosa,
		quantity: 4,
	});
	expect(r).toEqual({
		status: 409,
		body: { error: "Not enough unsorted units: 3 left" },
	});
	expect(await unsorted(id)).toBe(3);
	expect(await variantRows(id)).toEqual([]);
});

test("classify takes the size by name, normalizing case and spaces", async () => {
	const id = await mkArticle();
	const rosa = await mkColor();
	await call("POST", `/articles/${id}/entries`, { quantity: 3 });
	const r = await call("POST", `/articles/${id}/classify`, {
		size: " m ",
		colorId: rosa,
		quantity: 1,
	});
	expect(r.status).toBe(200);
	expect(await variantRows(id)).toMatchObject([{ size: "M", quantity: 1 }]);
	const art = await call("GET", `/articles/${id}`);
	expect(art.body.variants[0]).toMatchObject({
		size: "M",
		sizeEquivalents: ["38", "2", "95"],
	});
});

test("classify refuses a size of another type, changing nothing", async () => {
	const id = await mkArticle(`${P} Pantalon`, "letters");
	const n = "42";
	const rosa = await mkColor();
	await call("POST", `/articles/${id}/entries`, { quantity: 3 });
	const r = await call("POST", `/articles/${id}/classify`, {
		size: n,
		colorId: rosa,
		quantity: 1,
	});
	expect(r).toEqual({
		status: 400,
		body: { error: `Size 42 is not a letters size` },
	});
	expect(await unsorted(id)).toBe(3);
	expect(await variantRows(id)).toEqual([]);
});

test("classify: invalid input is 400, unknown color is 404, nothing changes", async () => {
	const id = await mkArticle();
	const m = "M";
	const rosa = await mkColor();
	await call("POST", `/articles/${id}/entries`, { quantity: 3 });
	for (const b of [
		{ size: m, colorId: rosa, quantity: 0 },
		{ size: m, colorId: rosa, quantity: 1.5 },
		{ size: m, quantity: 1 },
		{ size: "", colorId: rosa, quantity: 1 },
	])
		expect((await call("POST", `/articles/${id}/classify`, b)).status).toBe(
			400,
		);
	expect(
		await call("POST", `/articles/${id}/classify`, {
			size: "XXL",
			colorId: rosa,
			quantity: 1,
		}),
	).toEqual({ status: 400, body: { error: "Unknown size: XXL" } });
	expect(
		await call("POST", `/articles/${id}/classify`, {
			size: m,
			colorId: crypto.randomUUID(),
			quantity: 1,
		}),
	).toEqual({ status: 404, body: { error: "Color not found" } });
	expect(await unsorted(id)).toBe(3);
	expect(await variantRows(id)).toEqual([]);
});

test("two concurrent classifies of the last unit: exactly one succeeds, unsorted ends at 0", async () => {
	const id = await mkArticle();
	const m = "M";
	const rosa = await mkColor();
	await call("POST", `/articles/${id}/entries`, { quantity: 1 });
	const res = await Promise.all(
		[1, 2].map(() =>
			call("POST", `/articles/${id}/classify`, {
				size: m,
				colorId: rosa,
				quantity: 1,
			}),
		),
	);
	expect(res.map((r) => r.status).sort()).toEqual([200, 409]);
	expect(res.find((r) => r.status === 409)?.body).toEqual({
		error: "Not enough unsorted units: 0 left",
	});
	expect(await unsorted(id)).toBe(0);
	expect(await variantRows(id)).toMatchObject([{ quantity: 1 }]);
});

test("the removed correction routes answer 404 and change nothing", async () => {
	const id = await mkArticle();
	const rosa = await mkColor();
	await call("POST", `/articles/${id}/entries`, { quantity: 4 });
	await call("POST", `/articles/${id}/classify`, {
		size: "M",
		colorId: rosa,
		quantity: 3,
	});
	const [row] = await sql`select id from variants where article_id = ${id}`;
	await call("POST", `/variants/${row.id}/outlet`, { quantity: 1 });
	for (const path of [
		`/variants/${row.id}/quantity`,
		`/articles/${id}/outlet`,
	]) {
		const r = await call("PUT", path, { quantity: 9 });
		expect([path, r.status]).toEqual([path, 404]);
	}
	expect(await variantRows(id)).toMatchObject([{ quantity: 2 }]);
	expect(await outletQuantity(id)).toBe(1);
});

test("location change moves the article; unknown or invalid location changes nothing", async () => {
	const id = await mkArticle();
	const other = await mkLocation(`${P} Otro`);
	const r = await call("PATCH", `/articles/${id}/location`, {
		locationId: other,
	});
	expect(r.status).toBe(200);
	expect(r.body).toMatchObject({ id, location: `${P} Otro` });
	expect(
		await call("PATCH", `/articles/${id}/location`, {
			locationId: crypto.randomUUID(),
		}),
	).toEqual({ status: 404, body: { error: "Location not found" } });
	expect(
		(await call("PATCH", `/articles/${id}/location`, { locationId: "x" }))
			.status,
	).toBe(400);
	expect((await call("GET", `/articles/${id}`)).body.location).toBe(
		`${P} Otro`,
	);
});

const outletQuantity = async (id: string) =>
	(await sql`select outlet_quantity as q from articles where id = ${id}`)[0]
		.q as number;

test("classify to outlet moves unsorted units to the outlet and accumulates", async () => {
	const id = await mkArticle();
	await call("POST", `/articles/${id}/entries`, { quantity: 10 });
	const a = await call("POST", `/articles/${id}/classify`, {
		outlet: true,
		quantity: 4,
	});
	expect(a.status).toBe(200);
	expect(a.body).toMatchObject({
		unsortedQuantity: 6,
		outletQuantity: 4,
		stock: 0,
	});
	const b = await call("POST", `/articles/${id}/classify`, {
		outlet: true,
		quantity: 2,
	});
	expect(b.body).toMatchObject({ unsortedQuantity: 4, outletQuantity: 6 });
	expect(await unsorted(id)).toBe(4);
	expect(await outletQuantity(id)).toBe(6);
	expect(await variantRows(id)).toEqual([]);
	expect((await call("GET", `/articles/${id}`)).body).toMatchObject({
		outletQuantity: 6,
		stock: 0,
	});
});

test("classify to outlet refuses more than available, changing nothing", async () => {
	const id = await mkArticle();
	await call("POST", `/articles/${id}/entries`, { quantity: 3 });
	expect(
		await call("POST", `/articles/${id}/classify`, {
			outlet: true,
			quantity: 4,
		}),
	).toEqual({
		status: 409,
		body: { error: "Not enough unsorted units: 3 left" },
	});
	expect(await unsorted(id)).toBe(3);
	expect(await outletQuantity(id)).toBe(0);
});

test("classify: any other body shape is 400 and changes nothing; unknown article is 404", async () => {
	const id = await mkArticle();
	const rosa = await mkColor();
	await call("POST", `/articles/${id}/entries`, { quantity: 3 });
	for (const b of [
		{ outlet: true },
		{ outlet: true, quantity: 0 },
		{ outlet: true, quantity: 1.5 },
		{ outlet: false, quantity: 1 },
		{ outlet: "yes", quantity: 1 },
		{ outlet: true, size: "M", quantity: 1 },
		{ outlet: true, size: "M", colorId: rosa, quantity: 1 },
		{ size: "M", colorId: rosa, quantity: 1, outlet: false },
		{ quantity: 1 },
		{},
	])
		expect([
			b,
			(await call("POST", `/articles/${id}/classify`, b)).status,
		]).toEqual([b, 400]);
	expect(await unsorted(id)).toBe(3);
	expect(await outletQuantity(id)).toBe(0);
	expect(await variantRows(id)).toEqual([]);
	expect(
		await call("POST", `/articles/${crypto.randomUUID()}/classify`, {
			outlet: true,
			quantity: 1,
		}),
	).toEqual({ status: 404, body: { error: "Article not found" } });
});

test("two concurrent outlet classifies of the last unit: exactly one succeeds", async () => {
	const id = await mkArticle();
	await call("POST", `/articles/${id}/entries`, { quantity: 1 });
	const res = await Promise.all(
		[1, 2].map(() =>
			call("POST", `/articles/${id}/classify`, { outlet: true, quantity: 1 }),
		),
	);
	expect(res.map((r) => r.status).sort()).toEqual([200, 409]);
	expect(res.find((r) => r.status === 409)?.body).toEqual({
		error: "Not enough unsorted units: 0 left",
	});
	expect(await unsorted(id)).toBe(0);
	expect(await outletQuantity(id)).toBe(1);
});

async function mkVariant(quantity: number) {
	const id = await mkArticle();
	const rosa = await mkColor();
	await call("POST", `/articles/${id}/entries`, { quantity });
	await call("POST", `/articles/${id}/classify`, {
		size: "M",
		colorId: rosa,
		quantity,
	});
	const [v] = await sql`select id from variants where article_id = ${id}`;
	return { id, variantId: v.id as string };
}

test("variant to outlet moves units in one step and returns the article", async () => {
	const { id, variantId } = await mkVariant(5);
	const r = await call("POST", `/variants/${variantId}/outlet`, {
		quantity: 2,
	});
	expect(r.status).toBe(200);
	expect(r.body).toMatchObject({ id, outletQuantity: 2, stock: 3 });
	await call("POST", `/variants/${variantId}/outlet`, { quantity: 3 });
	expect(await variantRows(id)).toMatchObject([{ quantity: 0 }]);
	expect(await outletQuantity(id)).toBe(5);
});

test("variant to outlet refuses more than the variant has, changing nothing", async () => {
	const { id, variantId } = await mkVariant(2);
	expect(
		await call("POST", `/variants/${variantId}/outlet`, { quantity: 3 }),
	).toEqual({
		status: 409,
		body: { error: "Not enough units in this variant: 2 left" },
	});
	expect(await variantRows(id)).toMatchObject([{ quantity: 2 }]);
	expect(await outletQuantity(id)).toBe(0);
});

test("variant to outlet: invalid quantity is 400, unknown variant is 404, nothing changes", async () => {
	const { id, variantId } = await mkVariant(2);
	for (const quantity of [0, -1, 1.5, "1", undefined])
		expect(
			(await call("POST", `/variants/${variantId}/outlet`, { quantity }))
				.status,
		).toBe(400);
	for (const bad of [crypto.randomUUID(), "x"])
		expect(
			await call("POST", `/variants/${bad}/outlet`, { quantity: 1 }),
		).toEqual({ status: 404, body: { error: "Variant not found" } });
	expect(await variantRows(id)).toMatchObject([{ quantity: 2 }]);
	expect(await outletQuantity(id)).toBe(0);
});

test("two concurrent variant-to-outlet moves of the last unit: exactly one succeeds", async () => {
	const { id, variantId } = await mkVariant(1);
	const res = await Promise.all(
		[1, 2].map(() =>
			call("POST", `/variants/${variantId}/outlet`, { quantity: 1 }),
		),
	);
	expect(res.map((r) => r.status).sort()).toEqual([200, 409]);
	expect(res.find((r) => r.status === 409)?.body).toEqual({
		error: "Not enough units in this variant: 0 left",
	});
	expect(await variantRows(id)).toMatchObject([{ quantity: 0 }]);
	expect(await outletQuantity(id)).toBe(1);
});

test("article detail carries each variant's colorId; classifying with it adds to the same variant", async () => {
	const id = await mkArticle();
	const rosa = await mkColor();
	await call("POST", `/articles/${id}/entries`, { quantity: 10 });
	await call("POST", `/articles/${id}/classify`, {
		size: "M",
		colorId: rosa,
		description: "Floral",
		quantity: 4,
	});
	const [v] = (await call("GET", `/articles/${id}`)).body.variants;
	expect(v.colorId).toBe(rosa);
	const r = await call("POST", `/articles/${id}/classify`, {
		size: v.size,
		colorId: v.colorId,
		description: v.description,
		quantity: 3,
	});
	expect(r.status).toBe(200);
	const after = (await call("GET", `/articles/${id}`)).body.variants;
	expect(after).toHaveLength(1);
	expect(after[0]).toMatchObject({ id: v.id, quantity: 7 });
	expect(await unsorted(id)).toBe(3);
});

// Prices (S1, S2, S40): whole pesos above 0, optional, each on its own.
const prices = (id: string) =>
	call("GET", `/articles/${id}`).then((r) => ({
		listPrice: r.body.listPrice,
		outletPrice: r.body.outletPrice,
	}));

test("prices are optional on create: without them both are null", async () => {
	const a = await article(`${P} Sin precio`, await mkLocation());
	expect(a.status).toBe(201);
	expect(a.body).toMatchObject({ listPrice: null, outletPrice: null });
	const b = await article(`${P} Nulos`, await mkLocation(`${P} L2`), {
		listPrice: null,
		outletPrice: null,
	});
	expect(b.status).toBe(201);
	expect(b.body).toMatchObject({ listPrice: null, outletPrice: null });
});

test("prices can be set on create, one or both, and come back in list and detail", async () => {
	const loc = await mkLocation();
	const both = await article(`${P} Ambos`, loc, {
		listPrice: 89900,
		outletPrice: 62900,
	});
	expect(both.status).toBe(201);
	expect(both.body).toMatchObject({ listPrice: 89900, outletPrice: 62900 });
	const onlyList = await article(`${P} Lista`, loc, { listPrice: 5000 });
	expect(onlyList.body).toMatchObject({ listPrice: 5000, outletPrice: null });
	const onlyOutlet = await article(`${P} Outlet`, loc, { outletPrice: 3000 });
	expect(onlyOutlet.body).toMatchObject({ listPrice: null, outletPrice: 3000 });
	expect(await prices(both.body.id)).toEqual({
		listPrice: 89900,
		outletPrice: 62900,
	});
	const listed = (await call("GET", "/articles")).body.find(
		(x: Any) => x.id === both.body.id,
	);
	expect(listed).toMatchObject({ listPrice: 89900, outletPrice: 62900 });
});

test("create rejects prices that are not whole pesos above 0, and creates nothing", async () => {
	const loc = await mkLocation();
	for (const bad of [0, -1, 1.5, "100", "abc", true, 2147483648]) {
		for (const key of ["listPrice", "outletPrice"]) {
			const r = await article(`${P} Malo`, loc, { [key]: bad });
			expect([key, bad, r.status]).toEqual([key, bad, 400]);
			expect(r.body.error).toStartWith(`${key}: `);
		}
	}
	expect(
		(
			await sql`select count(*)::int as n from articles where name = ${`${P} Malo`}`
		)[0].n,
	).toBe(0);
});

test("one bad price on create rejects the request even if the other is valid", async () => {
	const r = await article(`${P} Mixto`, await mkLocation(), {
		listPrice: 1000,
		outletPrice: 0,
	});
	expect(r.status).toBe(400);
	expect(
		(
			await sql`select count(*)::int as n from articles where name = ${`${P} Mixto`}`
		)[0].n,
	).toBe(0);
});

test("prices route changes each price on its own and null clears it", async () => {
	const id = await mkArticle();
	const url = `/articles/${id}/prices`;
	const a = await call("PATCH", url, { listPrice: 1000, outletPrice: 700 });
	expect(a.status).toBe(200);
	expect(a.body).toMatchObject({ id, listPrice: 1000, outletPrice: 700 });
	// Only the key sent changes.
	expect((await call("PATCH", url, { listPrice: 1200 })).body).toMatchObject({
		listPrice: 1200,
		outletPrice: 700,
	});
	expect((await call("PATCH", url, { outletPrice: 800 })).body).toMatchObject({
		listPrice: 1200,
		outletPrice: 800,
	});
	// null clears one and leaves the other.
	expect((await call("PATCH", url, { outletPrice: null })).body).toMatchObject({
		listPrice: 1200,
		outletPrice: null,
	});
	expect(await prices(id)).toEqual({ listPrice: 1200, outletPrice: null });
	expect(
		(await call("PATCH", url, { listPrice: null, outletPrice: null })).body,
	).toMatchObject({ listPrice: null, outletPrice: null });
});

test("prices route rejects bad prices, an empty body and unknown articles, changing nothing", async () => {
	const id = await mkArticle();
	const url = `/articles/${id}/prices`;
	await call("PATCH", url, { listPrice: 1000, outletPrice: 700 });
	for (const body of [
		{ listPrice: 0 },
		{ outletPrice: -5 },
		{ listPrice: 10.5 },
		{ outletPrice: "abc" },
		{ listPrice: 2000, outletPrice: 0 },
	]) {
		const r = await call("PATCH", url, body);
		expect([body, r.status]).toEqual([body, 400]);
	}
	expect(await call("PATCH", url, {})).toEqual({
		status: 400,
		body: { error: "Nothing to change" },
	});
	expect(await prices(id)).toEqual({ listPrice: 1000, outletPrice: 700 });
	expect(
		(
			await call("PATCH", `/articles/${crypto.randomUUID()}/prices`, {
				listPrice: 1,
			})
		).status,
	).toBe(404);
	expect(
		(await call("PATCH", "/articles/x/prices", { listPrice: 1 })).status,
	).toBe(404);
});

test("the database refuses prices of 0 or less", async () => {
	const l = await mkLocation();
	for (const [col, name] of [
		["list_price", "articles_list_price_check"],
		["outlet_price", "articles_outlet_price_check"],
	]) {
		for (const bad of [0, -1]) {
			const err = await sql
				.unsafe(
					`insert into articles (code, name, size_type, location_id, ${col}) values ('${nextCode()}', '${P} Chk', 'letters', '${l}', ${bad})`,
				)
				.then(
					() => undefined,
					(e) => e,
				);
			expect([col, bad, err?.code, err?.constraint_name]).toEqual([
				col,
				bad,
				"23514",
				name,
			]);
		}
	}
});

test("every prices route answers 401 without a session", async () => {
	const r = await call("PATCH", "/articles/x/prices", {}, false);
	expect(r).toEqual({ status: 401, body: { error: "Not signed in" } });
});
