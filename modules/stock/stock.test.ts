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
	await sql`delete from sizes where name like ${`${P}%`}`;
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
const year = async () =>
	(
		await sql`select extract(year from now() at time zone 'America/Argentina/Buenos_Aires')::int as y`
	)[0].y as number;
// First number a new article of the current year should get.
const baseNumber = async () =>
	(
		await sql`select coalesce(max(number) + 1, 1000)::int as n from articles where year = ${await year()}`
	)[0].n as number;
const yy = async () => String((await year()) % 100).padStart(2, "0");

const mkLocation = async (name = `${P} Deposito`) =>
	(await call("POST", "/locations", { name })).body.id as string;
const mkSize = async (name = `${P}-M`, type = "letters") =>
	(await call("POST", "/sizes", { name, type })).body.id as string;
const mkColor = async (name = `${P} Rosa`) =>
	(await call("POST", "/colors", { name })).body.id as string;
async function mkArticle(name = `${P} Remera`, sizeType = "letters") {
	const locationId = await mkLocation(`${P} Loc ${name}`);
	return (await call("POST", "/articles", { name, sizeType, locationId })).body
		.id as string;
}
const unsorted = async (id: string) =>
	(await sql`select unsorted_quantity as q from articles where id = ${id}`)[0]
		.q as number;
const variantRows = (id: string) =>
	rows(
		sql`select size_id, color_id, description, quantity from variants where article_id = ${id} order by description`,
	);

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
		["PUT", "/variants/x/quantity"],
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

test("sizes: create uppercases and trims, list is sorted, duplicate is 409", async () => {
	const a = await call("POST", "/sizes", {
		name: `  ${P}-m  `,
		type: "letters",
	});
	expect(a.status).toBe(201);
	expect(a.body).toMatchObject({ name: `${P}-M`, type: "letters" });
	await call("POST", "/sizes", { name: `${P}-A`, type: "numbers" });
	const dup = await call("POST", "/sizes", { name: `${P}-m`, type: "single" });
	expect(dup).toEqual({
		status: 409,
		body: { error: `Size already exists: ${P}-M` },
	});
	const list = await call("GET", "/sizes");
	const mine = list.body
		.filter((s: Any) => s.name.startsWith(P))
		.map((s: Any) => s.name);
	expect(mine).toEqual([`${P}-A`, `${P}-M`]);
	expect(
		(
			await sql`select count(*)::int as n from sizes where name like ${`${P}%`}`
		)[0].n,
	).toBe(2);
});

test("sizes: names are stored as given (uppercased), no aliasing", async () => {
	await sql`delete from sizes where name = 'XXL'`;
	const a = await call("POST", "/sizes", { name: "xxl", type: "letters" });
	expect(a.body.name).toBe("XXL");
	await sql`delete from sizes where name = 'XXL'`;
});

test("colors: create trims, duplicate is case-insensitive 409, list sorted", async () => {
	const a = await call("POST", "/colors", { name: `  ${P} Rosa ` });
	expect(a.status).toBe(201);
	expect(a.body.name).toBe(`${P} Rosa`);
	await call("POST", "/colors", { name: `${P} Azul` });
	const dup = await call("POST", "/colors", { name: `${P} ROSA` });
	expect(dup).toEqual({
		status: 409,
		body: { error: `Color already exists: ${P} ROSA` },
	});
	const mine = (await call("GET", "/colors")).body
		.filter((c: Any) => c.name.startsWith(P))
		.map((c: Any) => c.name);
	expect(mine).toEqual([`${P} Azul`, `${P} Rosa`]);
	expect(
		(
			await sql`select count(*)::int as n from colors where name like ${`${P}%`}`
		)[0].n,
	).toBe(2);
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

test("articles: consecutive numbers with code NNNN-YY, shape and defaults", async () => {
	const base = await baseNumber();
	const loc = await mkLocation();
	const a = await call("POST", "/articles", {
		name: `  ${P} Uno `,
		sizeType: "letters",
		locationId: loc,
		supplierCode: "SUP-1",
		outlet: true,
	});
	expect(a.status).toBe(201);
	expect(a.body).toEqual({
		id: a.body.id,
		code: `${base}-${await yy()}`,
		name: `${P} Uno`,
		outlet: true,
		supplierCode: "SUP-1",
		enteredOn: a.body.enteredOn,
		location: `${P} Deposito`,
		sizeType: "letters",
		unsortedQuantity: 0,
		photo: null,
	});
	expect(a.body.enteredOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
	const b = await call("POST", "/articles", {
		name: `${P} Dos`,
		sizeType: "single",
		locationId: loc,
	});
	expect(b.body.code).toBe(`${base + 1}-${await yy()}`);
	expect(b.body).toMatchObject({ outlet: false, supplierCode: null });
});

test("articles: duplicate name (case and spaces) is 409 and creates nothing", async () => {
	const loc = await mkLocation();
	await call("POST", "/articles", {
		name: `${P} Uno`,
		sizeType: "letters",
		locationId: loc,
	});
	const dup = await call("POST", "/articles", {
		name: `  ${P} UNO `,
		sizeType: "letters",
		locationId: loc,
	});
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

test("articles: no numbers left after 9999 is 409 and creates nothing", async () => {
	const loc = await mkLocation();
	const [l] =
		await sql`select id from locations where name = ${`${P} Deposito`}`;
	await sql`insert into articles (number, name, size_type, location_id) values (9999, ${`${P} Last`}, 'single', ${l.id})`;
	const r = await call("POST", "/articles", {
		name: `${P} Over`,
		sizeType: "single",
		locationId: loc,
	});
	expect(r).toEqual({
		status: 409,
		body: { error: `No article numbers left for ${await year()}` },
	});
	expect(
		(
			await sql`select count(*)::int as n from articles where name like ${`${P}%`}`
		)[0].n,
	).toBe(1);
});

test("articles: 20 concurrent creations get 20 distinct consecutive numbers", async () => {
	const base = await baseNumber();
	const loc = await mkLocation();
	const res = await Promise.all(
		Array.from({ length: 20 }, (_, i) =>
			call("POST", "/articles", {
				name: `${P} C${i}`,
				sizeType: "single",
				locationId: loc,
			}),
		),
	);
	expect(res.map((r) => r.status)).toEqual(Array(20).fill(201));
	const nums = res
		.map((r) => Number(r.body.code.split("-")[0]))
		.sort((a, b) => a - b);
	expect(nums).toEqual(Array.from({ length: 20 }, (_, i) => base + i));
});

test("articles: invalid input is 400 and unknown location is 404", async () => {
	const loc = await mkLocation();
	const bad = [
		{ sizeType: "letters", locationId: loc },
		{ name: "  ", sizeType: "letters", locationId: loc },
		{ name: `${P} x`, sizeType: "huge", locationId: loc },
		{ name: `${P} x`, sizeType: "letters", locationId: "nope" },
	];
	for (const b of bad) {
		const r = await call("POST", "/articles", b);
		expect(r.status).toBe(400);
		expect(typeof r.body.error).toBe("string");
	}
	const r = await call("POST", "/articles", {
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

test("search by 4 digits returns one per year, newest first; by name is contains, case-insensitive", async () => {
	const base = await baseNumber();
	const loc = await mkLocation();
	const a = await call("POST", "/articles", {
		name: `${P} Camisa Lino`,
		sizeType: "letters",
		locationId: loc,
	});
	await sql`insert into articles (number, name, size_type, location_id, entered_on) values (${base}, ${`${P} Vieja`}, 'letters', ${loc}, '2020-03-03')`;
	const byNumber = await call("GET", `/articles?q=${base}`);
	const mine = byNumber.body.filter((x: Any) => x.name.startsWith(P));
	expect(mine.map((x: Any) => x.code)).toEqual([a.body.code, `${base}-20`]);
	expect(mine[1]).toEqual({
		id: mine[1].id,
		code: `${base}-20`,
		name: `${P} Vieja`,
		outlet: false,
		supplierCode: null,
		enteredOn: "2020-03-03",
		location: `${P} Deposito`,
		sizeType: "letters",
		unsortedQuantity: 0,
		photo: null,
	});
	const byName = await call(
		"GET",
		`/articles?q=${encodeURIComponent("camisa LINO")}`,
	);
	expect(byName.body.map((x: Any) => x.id)).toEqual([a.body.id]);
	expect((await call("GET", "/articles?q=zzzz-nothing")).body).toEqual([]);
});

test("search accepts the full code and, with 4 digits, also matches names", async () => {
	const base = await baseNumber();
	const loc = await mkLocation();
	const a = await call("POST", "/articles", {
		name: `${P} Camisa`,
		sizeType: "letters",
		locationId: loc,
	});
	await sql`insert into articles (number, name, size_type, location_id, entered_on) values (${base}, ${`${P} Vieja`}, 'letters', ${loc}, '2020-03-03')`;
	const named = await call("POST", "/articles", {
		name: `${P} Remera ${base}`,
		sizeType: "letters",
		locationId: loc,
	});
	const byCode = await call("GET", `/articles?q=${base}-20`);
	expect(byCode.body.map((x: Any) => x.code)).toEqual([`${base}-20`]);
	const byDigits = await call("GET", `/articles?q=${base}`);
	const mine = byDigits.body
		.filter((x: Any) => x.name.startsWith(P))
		.map((x: Any) => x.id);
	// Number matches first (newest year first), then name matches.
	expect(mine).toEqual([a.body.id, mine[1], named.body.id]);
	expect(byDigits.body.find((x: Any) => x.id === mine[1]).code).toBe(
		`${base}-20`,
	);
	expect(
		(await call("GET", `/articles?q=${base}-21`)).body.filter((x: Any) =>
			x.name.startsWith(P),
		),
	).toEqual([]);
});

test("without q, lists every article, newest first", async () => {
	const loc = await mkLocation();
	const a = await call("POST", "/articles", {
		name: `${P} Primero`,
		sizeType: "letters",
		locationId: loc,
	});
	const b = await call("POST", "/articles", {
		name: `${P} Segundo`,
		sizeType: "letters",
		locationId: loc,
	});
	await sql`insert into articles (number, name, size_type, location_id, entered_on) values (9998, ${`${P} Viejo`}, 'letters', ${loc}, '2020-03-03')`;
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

test("article detail lists variants sorted by size, color, description; unknown ids are 404", async () => {
	const id = await mkArticle();
	const m = await mkSize(`${P}-M`);
	const s = await mkSize(`${P}-S`);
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
			sizeId: sz,
			colorId: co,
			description: d,
			quantity: 1,
		});
	const r = await call("GET", `/articles/${id}`);
	expect(r.status).toBe(200);
	expect(r.body.unsortedQuantity).toBe(6);
	expect(r.body.variants.map(({ id: _i, ...x }: Any) => x)).toEqual([
		{
			size: `${P}-M`,
			color: `${P} Azul`,
			description: "a",
			quantity: 1,
			photo: null,
		},
		{
			size: `${P}-M`,
			color: `${P} Azul`,
			description: "b",
			quantity: 1,
			photo: null,
		},
		{
			size: `${P}-M`,
			color: `${P} Rosa`,
			description: "lisa",
			quantity: 1,
			photo: null,
		},
		{
			size: `${P}-S`,
			color: `${P} Rosa`,
			description: "",
			quantity: 1,
			photo: null,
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
	const r = await call("POST", "/colors", { name: `${P} a\u0000b` });
	expect(r).toEqual({ status: 400, body: { error: "Invalid characters" } });
	const q = await call("GET", "/articles?q=a%00b");
	expect(q).toEqual({ status: 400, body: { error: "Invalid characters" } });
});

test("classify moves units and accumulates on the same size+color+description", async () => {
	const id = await mkArticle();
	const m = await mkSize();
	const rosa = await mkColor();
	await call("POST", `/articles/${id}/entries`, { quantity: 10 });
	const a = await call("POST", `/articles/${id}/classify`, {
		sizeId: m,
		colorId: rosa,
		quantity: 5,
	});
	expect(a.status).toBe(200);
	expect(a.body.unsortedQuantity).toBe(5);
	await call("POST", `/articles/${id}/classify`, {
		sizeId: m,
		colorId: rosa,
		description: "  ",
		quantity: 2,
	});
	expect(await variantRows(id)).toMatchObject([
		{ description: "", quantity: 7 },
	]);
	await call("POST", `/articles/${id}/classify`, {
		sizeId: m,
		colorId: rosa,
		description: "  Floral ",
		quantity: 1,
	});
	await call("POST", `/articles/${id}/classify`, {
		sizeId: m,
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
	const m = await mkSize();
	const rosa = await mkColor();
	await call("POST", `/articles/${id}/entries`, { quantity: 3 });
	const r = await call("POST", `/articles/${id}/classify`, {
		sizeId: m,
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

test("classify refuses a size of another type, changing nothing", async () => {
	const id = await mkArticle(`${P} Pantalon`, "letters");
	const n = await mkSize(`${P}-42`, "numbers");
	const rosa = await mkColor();
	await call("POST", `/articles/${id}/entries`, { quantity: 3 });
	const r = await call("POST", `/articles/${id}/classify`, {
		sizeId: n,
		colorId: rosa,
		quantity: 1,
	});
	expect(r).toEqual({
		status: 400,
		body: { error: `Size ${P}-42 is not a letters size` },
	});
	expect(await unsorted(id)).toBe(3);
	expect(await variantRows(id)).toEqual([]);
});

test("classify: invalid input is 400, unknown size or color is 404, nothing changes", async () => {
	const id = await mkArticle();
	const m = await mkSize();
	const rosa = await mkColor();
	await call("POST", `/articles/${id}/entries`, { quantity: 3 });
	for (const b of [
		{ sizeId: m, colorId: rosa, quantity: 0 },
		{ sizeId: m, colorId: rosa, quantity: 1.5 },
		{ sizeId: m, quantity: 1 },
		{ sizeId: "x", colorId: rosa, quantity: 1 },
	])
		expect((await call("POST", `/articles/${id}/classify`, b)).status).toBe(
			400,
		);
	expect(
		await call("POST", `/articles/${id}/classify`, {
			sizeId: crypto.randomUUID(),
			colorId: rosa,
			quantity: 1,
		}),
	).toEqual({ status: 404, body: { error: "Size not found" } });
	expect(
		await call("POST", `/articles/${id}/classify`, {
			sizeId: m,
			colorId: crypto.randomUUID(),
			quantity: 1,
		}),
	).toEqual({ status: 404, body: { error: "Color not found" } });
	expect(await unsorted(id)).toBe(3);
	expect(await variantRows(id)).toEqual([]);
});

test("two concurrent classifies of the last unit: exactly one succeeds, unsorted ends at 0", async () => {
	const id = await mkArticle();
	const m = await mkSize();
	const rosa = await mkColor();
	await call("POST", `/articles/${id}/entries`, { quantity: 1 });
	const res = await Promise.all(
		[1, 2].map(() =>
			call("POST", `/articles/${id}/classify`, {
				sizeId: m,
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

test("correction sets the quantity (0 allowed); negative or non-integer is 400; unknown variant is 404", async () => {
	const id = await mkArticle();
	const m = await mkSize();
	const rosa = await mkColor();
	await call("POST", `/articles/${id}/entries`, { quantity: 4 });
	await call("POST", `/articles/${id}/classify`, {
		sizeId: m,
		colorId: rosa,
		quantity: 4,
	});
	const [row] = await variantRows(id).then(
		() => sql`select id from variants where article_id = ${id}`,
	);
	const a = await call("PUT", `/variants/${row.id}/quantity`, { quantity: 9 });
	expect(a.status).toBe(200);
	expect(a.body).toMatchObject({ id: row.id, quantity: 9 });
	expect(
		(await call("PUT", `/variants/${row.id}/quantity`, { quantity: 0 })).body
			.quantity,
	).toBe(0);
	for (const q of [-1, 1.5, "3"])
		expect(
			(await call("PUT", `/variants/${row.id}/quantity`, { quantity: q }))
				.status,
		).toBe(400);
	expect(await variantRows(id)).toMatchObject([{ quantity: 0 }]);
	expect(
		await call("PUT", `/variants/${crypto.randomUUID()}/quantity`, {
			quantity: 1,
		}),
	).toEqual({ status: 404, body: { error: "Variant not found" } });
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
