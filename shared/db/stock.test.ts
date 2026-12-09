import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import postgres from "postgres";
import { nonLocalHost } from "./local";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
if (nonLocalHost(url)) throw new Error("Tests only run on a local database.");
const sql = postgres(url, { onnotice: () => {} });

// Every row this file creates carries the T1 prefix; other test files share the DB.
const P = "T1TEST";

async function clean() {
	await sql`delete from variants where article_id in (select id from articles where trim(name) like ${`${P}%`})`;
	await sql`delete from articles where trim(name) like ${`${P}%`}`;
	await sql`delete from sizes where name like ${`${P}%`}`;
	await sql`delete from colors where name like ${`${P}%`}`;
	await sql`delete from locations where name like ${`${P}%`}`;
}

beforeAll(clean);
beforeEach(clean);
afterAll(async () => {
	await clean();
	await sql.end();
});

const CHECK = "23514";
const UNIQUE = "23505";
const FK = "23503";

async function count(table: string, where = "true") {
	const [r] = await sql.unsafe(
		`select count(*)::int as n from ${table} where ${where}`,
	);
	return r?.n as number;
}

// Asserts the statement fails with the given SQLSTATE and constraint, and that
// the number of rows in `table` (matching `where`) is unchanged.
async function rejected(
	table: string,
	code: string,
	constraint: string,
	run: () => Promise<unknown>,
	where = "true",
) {
	const before = await count(table, where);
	const err = await run().then(
		() => undefined,
		(e) => e,
	);
	expect({ code: err?.code, constraint: err?.constraint_name }).toEqual({
		code,
		constraint,
	});
	expect(await count(table, where)).toBe(before);
}

async function size(name: string, type = "letters") {
	const [r] =
		await sql`insert into sizes (name, type) values (${name}, ${type}) returning id`;
	return r?.id as string;
}
async function color(name: string) {
	const [r] =
		await sql`insert into colors (name) values (${name}) returning id`;
	return r?.id as string;
}
async function location(name: string) {
	const [r] =
		await sql`insert into locations (name) values (${name}) returning id`;
	return r?.id as string;
}
async function article(
	number: number,
	name: string,
	enteredOn: string | null = null,
	sizeType = "letters",
) {
	const [r] = enteredOn
		? await sql`insert into articles (number, name, size_type, entered_on) values (${number}, ${name}, ${sizeType}, ${enteredOn}) returning id`
		: await sql`insert into articles (number, name, size_type) values (${number}, ${name}, ${sizeType}) returning id`;
	return r?.id as string;
}

const like = `name like '${P}%'`;

test("sizes: lowercase name rejected", async () => {
	await rejected(
		"sizes",
		CHECK,
		"sizes_name_uppercase",
		() => sql`insert into sizes (name, type) values (${`${P}x`}, 'letters')`,
		like,
	);
});

test("sizes: duplicate name rejected", async () => {
	await size(`${P}A`);
	await rejected(
		"sizes",
		UNIQUE,
		"sizes_name_unique",
		() => sql`insert into sizes (name, type) values (${`${P}A`}, 'numbers')`,
		like,
	);
});

test("sizes: bad type rejected", async () => {
	await rejected(
		"sizes",
		CHECK,
		"sizes_type_check",
		() => sql`insert into sizes (name, type) values (${`${P}B`}, 'colors')`,
		like,
	);
});

test("colors: duplicates differing only in case rejected", async () => {
	await color(`${P} Red`);
	await rejected(
		"colors",
		UNIQUE,
		"colors_name_unique",
		() => sql`insert into colors (name) values (${`${P} RED`})`,
		like,
	);
});

test("locations: duplicates differing only in case rejected", async () => {
	await location(`${P} Shelf`);
	await rejected(
		"locations",
		UNIQUE,
		"locations_name_unique",
		() => sql`insert into locations (name) values (${`${P} shelf`})`,
		like,
	);
});

test("articles: number below 1000 and above 9999 rejected", async () => {
	for (const n of [999, 10000]) {
		await rejected(
			"articles",
			CHECK,
			"articles_number_range",
			() =>
				sql`insert into articles (number, name, size_type) values (${n}, ${`${P} n${n}`}, 'letters')`,
			like,
		);
	}
});

test("articles: bounds 1000 and 9999 accepted", async () => {
	await article(1000, `${P} low`, "2001-01-01");
	await article(9999, `${P} high`, "2001-01-01");
	expect(await count("articles", like)).toBe(2);
});

test("articles: same number in the same year rejected, other year accepted", async () => {
	await article(1234, `${P} a`, "2001-03-01");
	await rejected(
		"articles",
		UNIQUE,
		"articles_year_number_unique",
		() =>
			sql`insert into articles (number, name, size_type, entered_on) values (1234, ${`${P} b`}, 'letters', '2001-12-31')`,
		like,
	);
	await article(1234, `${P} c`, "2002-01-01");
	expect(await count("articles", like)).toBe(2);
});

test("articles: year is the year of entered_on", async () => {
	await article(1235, `${P} y`, "2003-12-31");
	const [r] = await sql`select year from articles where name = ${`${P} y`}`;
	expect(r?.year).toBe(2003);
});

test("articles: entered_on defaults to today in Argentina", async () => {
	await article(1236, `${P} d`);
	const [r] =
		await sql`select entered_on = (now() at time zone 'America/Argentina/Buenos_Aires')::date as ok, entered_on::text as d from articles where name = ${`${P} d`}`;
	expect(r?.ok).toBe(true);
	expect(r?.d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

test("articles: duplicate name differing in case or surrounding spaces rejected", async () => {
	await article(1237, `${P} Dup`, "2001-01-01");
	for (const name of [`${P} dup`, `  ${P} DUP  `]) {
		await rejected(
			"articles",
			UNIQUE,
			"articles_name_unique",
			() =>
				sql`insert into articles (number, name, size_type, entered_on) values (1238, ${name}, 'letters', '2001-01-01')`,
			like.replace("name like", "trim(name) like"),
		);
	}
});

test("articles: negative unsorted_quantity rejected, default is 0, outlet defaults false", async () => {
	await rejected(
		"articles",
		CHECK,
		"articles_unsorted_quantity_check",
		() =>
			sql`insert into articles (number, name, size_type, unsorted_quantity) values (1239, ${`${P} neg`}, 'letters', -1)`,
		like,
	);
	await article(1240, `${P} ok`);
	const [r] =
		await sql`select outlet, unsorted_quantity, supplier_code from articles where name = ${`${P} ok`}`;
	expect(r).toEqual({
		outlet: false,
		unsorted_quantity: 0,
		supplier_code: null,
	} as never);
});

test("articles: bad size_type rejected", async () => {
	await rejected(
		"articles",
		CHECK,
		"articles_size_type_check",
		() =>
			sql`insert into articles (number, name, size_type) values (1241, ${`${P} st`}, 'other')`,
		like,
	);
});

async function fixtures() {
	const s = await size(`${P}S`);
	const n = await size(`${P}42`, "numbers");
	const c = await color(`${P} Blue`);
	const l = await location(`${P} Rack`);
	const a = await article(1300, `${P} Shirt`, "2001-01-01");
	return { s, n, c, l, a };
}

const vlike = `article_id in (select id from articles where ${like.replace("name like", "trim(name) like")})`;

test("variants: valid insert defaults quantity to 0", async () => {
	const f = await fixtures();
	await sql`insert into variants (article_id, size_id, color_id, location_id, size_type) values (${f.a}, ${f.s}, ${f.c}, ${f.l}, 'letters')`;
	const [r] =
		await sql`select quantity from variants where article_id = ${f.a}`;
	expect(r?.quantity).toBe(0);
});

test("variants: duplicate article+size+color rejected", async () => {
	const f = await fixtures();
	const l2 = await location(`${P} Rack2`);
	await sql`insert into variants (article_id, size_id, color_id, location_id, size_type) values (${f.a}, ${f.s}, ${f.c}, ${f.l}, 'letters')`;
	await rejected(
		"variants",
		UNIQUE,
		"variants_article_size_color_unique",
		() =>
			sql`insert into variants (article_id, size_id, color_id, location_id, size_type) values (${f.a}, ${f.s}, ${f.c}, ${l2}, 'letters')`,
		vlike,
	);
});

test("variants: numbers size on a letters article rejected", async () => {
	const f = await fixtures();
	await rejected(
		"variants",
		FK,
		"variants_article_size_type_fk",
		() =>
			sql`insert into variants (article_id, size_id, color_id, location_id, size_type) values (${f.a}, ${f.n}, ${f.c}, ${f.l}, 'numbers')`,
		vlike,
	);
});

test("variants: negative quantity rejected", async () => {
	const f = await fixtures();
	await rejected(
		"variants",
		CHECK,
		"variants_quantity_check",
		() =>
			sql`insert into variants (article_id, size_id, color_id, location_id, size_type, quantity) values (${f.a}, ${f.s}, ${f.c}, ${f.l}, 'letters', -1)`,
		vlike,
	);
});

test("variants: deleting a size, color, location or article in use is rejected", async () => {
	const f = await fixtures();
	await sql`insert into variants (article_id, size_id, color_id, location_id, size_type) values (${f.a}, ${f.s}, ${f.c}, ${f.l}, 'letters')`;
	await rejected(
		"sizes",
		FK,
		"variants_size_type_fk",
		() => sql`delete from sizes where id = ${f.s}`,
		like,
	);
	await rejected(
		"colors",
		FK,
		"variants_color_id_colors_id_fk",
		() => sql`delete from colors where id = ${f.c}`,
		like,
	);
	await rejected(
		"locations",
		FK,
		"variants_location_id_locations_id_fk",
		() => sql`delete from locations where id = ${f.l}`,
		like,
	);
	await rejected(
		"articles",
		FK,
		"variants_article_id_articles_id_fk",
		() => sql`delete from articles where id = ${f.a}`,
		like,
	);
});
