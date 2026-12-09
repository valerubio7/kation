import { afterAll, expect, test } from "bun:test";
import postgres from "postgres";
import { nonLocalHost } from "../../shared/db/local";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
if (nonLocalHost(url)) throw new Error("Tests only run on a local database.");
const sql = postgres(url);
afterAll(() => sql.end());

async function seed() {
	const p = Bun.spawn(["bun", "modules/stock/seed.ts"], {
		stdout: "pipe",
		stderr: "pipe",
	});
	const [stdout, stderr] = await Promise.all([
		new Response(p.stdout).text(),
		new Response(p.stderr).text(),
	]);
	return { code: await p.exited, stdout, stderr };
}

test("seed loads the example articles once; a second run adds nothing", async () => {
	const first = await seed();
	expect(first.code).toBe(0);
	const count = async () =>
		(
			await sql`select count(*)::int as n from articles where name in ('VESTIDO HIBISCO', 'BUZO OVERSIZE FRISA', 'JEAN MOM TIRO ALTO')`
		)[0].n;
	expect(await count()).toBe(3);
	const [hibisco] =
		await sql`select unsorted_quantity from articles where name = 'VESTIDO HIBISCO'`;
	expect(hibisco.unsorted_quantity).toBe(4);
	const [calza] =
		await sql`select unsorted_quantity, outlet_quantity from articles where name = 'CALZA DEPORTIVA'`;
	expect(calza).toEqual({ unsorted_quantity: 0, outlet_quantity: 3 } as never);
	const sizes =
		await sql`select size from variants where article_id = (select id from articles where name = 'VESTIDO HIBISCO') order by size, description`;
	expect(sizes.map((r) => r.size)).toEqual(["L", "M", "M"]);
	const swatches =
		await sql`select name, swatch from colors where name in ('Negro', 'Gris melange', 'Rosa viejo') order by name`;
	expect(swatches.map((r) => [r.name, r.swatch])).toEqual([
		["Gris melange", "#B5B5B8"],
		["Negro", "#1F1F24"],
		["Rosa viejo", "#D9A5A8"],
	]);
	const again = await seed();
	expect(again).toEqual({
		code: 0,
		stdout: "Example data already loaded.\n",
		stderr: "",
	});
	expect(await count()).toBe(3);
});
