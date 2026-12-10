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

test("seed fills prices, Ajustes and clientas, and a second run adds nothing", async () => {
	expect((await seed()).code).toBe(0);
	const [hibisco] =
		await sql`select list_price, outlet_price from articles where name = 'VESTIDO HIBISCO'`;
	expect(hibisco.list_price).toBeGreaterThan(0);
	const prices =
		await sql`select count(*) filter (where list_price is not null)::int as listed, count(*) filter (where outlet_price is not null)::int as outlet, count(*) filter (where outlet_price is null)::int as none from articles where code in ('VES-001','REM-001','JEA-001','BLU-001','PAN-001','BUZ-001','CAL-001','CAM-001')`;
	expect(prices[0].listed).toBe(8);
	expect(prices[0].outlet).toBeGreaterThanOrEqual(5);
	expect(prices[0].none).toBeGreaterThanOrEqual(1);

	const [st] =
		await sql`select minimum_order, free_shipping_from, deposit from settings`;
	expect([st.minimum_order, st.free_shipping_from, st.deposit]).toEqual([
		70000, 250000, 50000,
	]);
	const banks = await sql`select active from bank_accounts`;
	expect(banks.length).toBeGreaterThanOrEqual(2);
	expect(banks.filter((b) => b.active).length).toBe(1);
	const transports = await sql`select name from transports`;
	expect(transports.map((t) => t.name)).toEqual(
		expect.arrayContaining(["Vía Cargo", "Correo Argentino"]),
	);

	const clients = await sql`select count(*)::int as n from clients`;
	expect(clients[0].n).toBeGreaterThanOrEqual(8);
	// The dev DB is in use: people credit and void the seeded payments, so only
	// what the seed creates is checked, not their current status.
	const [m] = await sql`select
		count(*) filter (where method = 'transfer' and kind = 'payment')::int as transfer_payments,
		count(*) filter (where void_reason is not null)::int as voided,
		count(*) filter (where kind = 'refund')::int as refunds from money_movements`;
	expect(m.transfer_payments).toBeGreaterThanOrEqual(3);
	expect(m.voided).toBeGreaterThanOrEqual(1);
	expect(m.refunds).toBeGreaterThanOrEqual(1);
	// Cash payments (credited, no account or number) and clientas whose seña is
	// still por cargar.
	const [cash] =
		await sql`select count(*)::int as n from money_movements where method = 'cash' and kind = 'payment' and status = 'credited' and bank_account_id is null and operation_number is null`;
	expect(cash.n).toBeGreaterThanOrEqual(2);
	const [noDeposit] =
		await sql`select count(*)::int as n from clients c where not exists (select 1 from money_movements m where m.client_id = c.id and m.kind = 'deposit' and m.voided_at is null) and c.tiktok_user in ('anto.ruiz', 'brenda.molina')`;
	expect(noDeposit.n).toBe(2);
	const [shipping] =
		await sql`select count(*)::int as n from clients where delivery = 'shipping' and transport_id is not null and shipping_destination is not null`;
	expect(shipping.n).toBeGreaterThanOrEqual(2);
	const [pickup] =
		await sql`select count(*)::int as n from clients where delivery = 'pickup'`;
	expect(pickup.n).toBeGreaterThanOrEqual(1);

	const counts = async () =>
		(
			await sql`select (select count(*) from clients)::int as c, (select count(*) from money_movements)::int as m, (select count(*) from bank_accounts)::int as b, (select count(*) from transports)::int as t`
		)[0];
	const before = await counts();
	expect(await seed()).toEqual({
		code: 0,
		stdout: "Example data already loaded.\n",
		stderr: "",
	});
	expect(await counts()).toEqual(before);
});
