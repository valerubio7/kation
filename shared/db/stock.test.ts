import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import postgres from "postgres";
import { SIZES } from "../../modules/stock/sizes";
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
	expect({ code: err?.code, constraint: err?.constraint_name ?? "" }).toEqual({
		code,
		constraint,
	});
	expect(await count(table, where)).toBe(before);
}

async function color(name: string) {
	const [r] =
		await sql`insert into colors (name, swatch) values (${name}, '#A1B2C3') returning id`;
	return r?.id as string;
}
async function location(name: string) {
	const [r] =
		await sql`insert into locations (name) values (${name}) returning id`;
	return r?.id as string;
}
// Articles need a location; tests that don't care share one.
async function defaultLocation() {
	const name = `${P} Default`;
	const [r] = await sql`select id from locations where name = ${name}`;
	return (r?.id as string) ?? (await location(name));
}
async function article(
	code: string,
	name: string,
	enteredOn: string | null = null,
	sizeType = "letters",
	locationId?: string,
) {
	const l = locationId ?? (await defaultLocation());
	const [r] = enteredOn
		? await sql`insert into articles (code, name, size_type, entered_on, location_id) values (${code}, ${name}, ${sizeType}, ${enteredOn}, ${l}) returning id`
		: await sql`insert into articles (code, name, size_type, location_id) values (${code}, ${name}, ${sizeType}, ${l}) returning id`;
	return r?.id as string;
}

const like = `name like '${P}%'`;

test("colors: duplicates differing only in case rejected", async () => {
	await color(`${P} Red`);
	await rejected(
		"colors",
		UNIQUE,
		"colors_name_unique",
		() =>
			sql`insert into colors (name, swatch) values (${`${P} RED`}, '#A1B2C3')`,
		like,
	);
});

test("colors: swatch must be an uppercase #RRGGBB", async () => {
	for (const swatch of [
		"",
		"#a1b2c3",
		"A1B2C3",
		"#A1B2C",
		"#A1B2C3D",
		"#G1B2C3",
	])
		await rejected(
			"colors",
			CHECK,
			"colors_swatch_format",
			() =>
				sql`insert into colors (name, swatch) values (${`${P} Bad`}, ${swatch})`,
			like,
		);
	await rejected(
		"colors",
		"23502",
		"",
		() => sql`insert into colors (name) values (${`${P} NoSwatch`})`,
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

test("articles: invalid code rejected", async () => {
	const l = await defaultLocation();
	for (const c of [
		"",
		"A".repeat(21),
		"-AB",
		"AB-",
		"A--B",
		"A B",
		"AÑO",
		"A_B",
		"ab",
	]) {
		await rejected(
			"articles",
			CHECK,
			"articles_code_format",
			() =>
				sql`insert into articles (code, name, size_type, location_id) values (${c}, ${`${P} c`}, 'letters', ${l})`,
			like,
		);
	}
});

test("articles: valid codes accepted, 20 characters is the maximum", async () => {
	await article("1", `${P} one`);
	await article("A".repeat(20), `${P} max`);
	await article("VES-001-B", `${P} hyphens`);
	expect(await count("articles", like)).toBe(3);
});

test("articles: duplicate code rejected", async () => {
	const l = await defaultLocation();
	await article("DUP-1", `${P} a`);
	await rejected(
		"articles",
		UNIQUE,
		"articles_code_unique",
		() =>
			sql`insert into articles (code, name, size_type, location_id) values ('DUP-1', ${`${P} b`}, 'letters', ${l})`,
		like,
	);
});

test("articles: code is required", async () => {
	const l = await defaultLocation();
	await rejected(
		"articles",
		"23502",
		"",
		() =>
			sql`insert into articles (name, size_type, location_id) values (${`${P} nocode`}, 'letters', ${l})`,
		like,
	);
});

test("articles: entered_on defaults to today in Argentina", async () => {
	await article("D1", `${P} d`);
	const [r] =
		await sql`select entered_on = (now() at time zone 'America/Argentina/Buenos_Aires')::date as ok, entered_on::text as d from articles where name = ${`${P} d`}`;
	expect(r?.ok).toBe(true);
	expect(r?.d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

test("articles: duplicate name differing in case or surrounding spaces rejected", async () => {
	const l = await defaultLocation();
	await article("DUP1", `${P} Dup`, "2001-01-01");
	for (const name of [`${P} dup`, `  ${P} DUP  `]) {
		await rejected(
			"articles",
			UNIQUE,
			"articles_name_unique",
			() =>
				sql`insert into articles (code, name, size_type, entered_on, location_id) values ('DUP2', ${name}, 'letters', '2001-01-01', ${l})`,
			like.replace("name like", "trim(name) like"),
		);
	}
});

test("articles: negative unsorted_quantity rejected, default is 0, outlet_quantity defaults 0 and is never negative", async () => {
	const l = await defaultLocation();
	await rejected(
		"articles",
		CHECK,
		"articles_unsorted_quantity_check",
		() =>
			sql`insert into articles (code, name, size_type, unsorted_quantity, location_id) values ('NEG1', ${`${P} neg`}, 'letters', -1, ${l})`,
		like,
	);
	await rejected(
		"articles",
		CHECK,
		"articles_outlet_quantity_check",
		() =>
			sql`insert into articles (code, name, size_type, outlet_quantity, location_id) values ('NEG2', ${`${P} neg2`}, 'letters', -1, ${l})`,
		like,
	);
	await article("OK1", `${P} ok`);
	const [r] =
		await sql`select outlet_quantity, unsorted_quantity from articles where name = ${`${P} ok`}`;
	expect(r).toEqual({
		outlet_quantity: 0,
		unsorted_quantity: 0,
	} as never);
});

test("articles: bad size_type rejected", async () => {
	const l = await defaultLocation();
	await rejected(
		"articles",
		CHECK,
		"articles_size_type_check",
		() =>
			sql`insert into articles (code, name, size_type, location_id) values ('ST1', ${`${P} st`}, 'other', ${l})`,
		like,
	);
});

test("articles: missing location rejected", async () => {
	await rejected(
		"articles",
		"23502",
		"",
		() =>
			sql`insert into articles (code, name, size_type) values ('NOLOC1', ${`${P} noloc`}, 'letters')`,
		like,
	);
});

test("articles: deleting a location used by an article is rejected", async () => {
	const l = await location(`${P} Used`);
	await article("LOC1", `${P} loc`, "2001-01-01", "letters", l);
	await rejected(
		"locations",
		"23001", // restrict_violation (on delete restrict)
		"articles_location_id_locations_id_fk",
		() => sql`delete from locations where id = ${l}`,
		like,
	);
});

async function fixtures() {
	const s = "S";
	const n = "42";
	const c = await color(`${P} Blue`);
	const a = await article("SHIRT1", `${P} Shirt`, "2001-01-01");
	return { s, n, c, a };
}

const vlike = `article_id in (select id from articles where ${like.replace("name like", "trim(name) like")})`;

test("variants: valid insert defaults quantity to 0 and description to empty", async () => {
	const f = await fixtures();
	await sql`insert into variants (article_id, size, color_id, size_type) values (${f.a}, ${f.s}, ${f.c}, 'letters')`;
	const [r] =
		await sql`select quantity, description from variants where article_id = ${f.a}`;
	expect(r).toEqual({ quantity: 0, description: "" } as never);
});

test("variants: has no location column", async () => {
	expect(
		await count(
			"information_schema.columns",
			"table_name = 'variants' and column_name = 'location_id'",
		),
	).toBe(0);
});

test("variants: duplicate article+size+color+description rejected, ignoring case and surrounding spaces", async () => {
	const f = await fixtures();
	await sql`insert into variants (article_id, size, color_id, size_type, description) values (${f.a}, ${f.s}, ${f.c}, 'letters', 'Floral')`;
	for (const d of ["floral", "  FLORAL  "]) {
		await rejected(
			"variants",
			UNIQUE,
			"variants_article_size_color_description_unique",
			() =>
				sql`insert into variants (article_id, size, color_id, size_type, description) values (${f.a}, ${f.s}, ${f.c}, 'letters', ${d})`,
			vlike,
		);
	}
});

test("variants: same size+color with a different description accepted", async () => {
	const f = await fixtures();
	await sql`insert into variants (article_id, size, color_id, size_type, description) values (${f.a}, ${f.s}, ${f.c}, 'letters', 'Floral'), (${f.a}, ${f.s}, ${f.c}, 'letters', 'Stripes'), (${f.a}, ${f.s}, ${f.c}, 'letters', '')`;
	expect(await count("variants", vlike)).toBe(3);
});

test("variants: same size+color with empty description twice rejected", async () => {
	const f = await fixtures();
	await sql`insert into variants (article_id, size, color_id, size_type) values (${f.a}, ${f.s}, ${f.c}, 'letters')`;
	await rejected(
		"variants",
		UNIQUE,
		"variants_article_size_color_description_unique",
		() =>
			sql`insert into variants (article_id, size, color_id, size_type) values (${f.a}, ${f.s}, ${f.c}, 'letters')`,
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
			sql`insert into variants (article_id, size, color_id, size_type) values (${f.a}, ${f.n}, ${f.c}, 'numbers')`,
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
			sql`insert into variants (article_id, size, color_id, size_type, quantity) values (${f.a}, ${f.s}, ${f.c}, 'letters', -1)`,
		vlike,
	);
});

test("variants: deleting a color or article in use is rejected", async () => {
	const f = await fixtures();
	await sql`insert into variants (article_id, size, color_id, size_type) values (${f.a}, ${f.s}, ${f.c}, 'letters')`;
	await rejected(
		"colors",
		FK,
		"variants_color_id_colors_id_fk",
		() => sql`delete from colors where id = ${f.c}`,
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

test("articles: numbered and asian size types accepted, unknown still rejected", async () => {
	const l = await location(`${P} fmt`);
	for (const [i, t] of ["numbered", "asian"].entries())
		await sql`insert into articles (code, name, size_type, location_id) values (${`FMT${i}`}, ${`${P} fmt ${t}`}, ${t}, ${l})`;
	await rejected(
		"articles",
		CHECK,
		"articles_size_type_check",
		() =>
			sql`insert into articles (code, name, size_type, location_id) values ('FMT9', ${`${P} fmt x`}, 'other', ${l})`,
		`name like '${P}%'`,
	);
	await sql`delete from articles where name like ${`${P} fmt%`}`;
});

test("variants: a size that does not exist is rejected", async () => {
	const f = await fixtures();
	for (const bad of ["XXL", "m", "39", "unico", ""])
		await rejected(
			"variants",
			CHECK,
			"variants_size_check",
			() =>
				sql`insert into variants (article_id, size, color_id, size_type) values (${f.a}, ${bad}, ${f.c}, 'letters')`,
			vlike,
		);
});

test("variants: a size of another format than size_type is rejected", async () => {
	const f = await fixtures();
	await rejected(
		"variants",
		CHECK,
		"variants_size_check",
		() =>
			sql`insert into variants (article_id, size, color_id, size_type) values (${f.a}, '42', ${f.c}, 'letters')`,
		vlike,
	);
});

test("variants: every fixed size is accepted with its own format", async () => {
	const c = await color(`${P} All`);
	for (const [i, s] of SIZES.entries()) {
		const a = await article(`ALL${i}`, `${P} all ${i}`, null, s.type);
		await sql`insert into variants (article_id, size, color_id, size_type) values (${a}, ${s.name}, ${c}, ${s.type})`;
	}
	expect(await count("variants", vlike)).toBe(SIZES.length);
});
