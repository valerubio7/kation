import { afterAll, beforeAll, expect, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { db, withCompany } from "./client";
import { companies, memberships } from "./schema";

const adminUrl = process.env.DATABASE_ADMIN_URL;
if (!adminUrl) throw new Error("DATABASE_ADMIN_URL is not set");
const adminClient = postgres(adminUrl);
const admin = drizzle(adminClient);

let a = "";
let b = "";

beforeAll(async () => {
	[{ id: a }, { id: b }] = await admin
		.insert(companies)
		.values([{ name: "Isolation A" }, { name: "Isolation B" }])
		.returning({ id: companies.id });
	await admin.insert(memberships).values([
		{ companyId: a, email: "a@example.com" },
		{ companyId: b, email: "b@example.com" },
	]);
});

afterAll(async () => {
	for (const id of [a, b]) {
		await admin.delete(memberships).where(eq(memberships.companyId, id));
		await admin.delete(companies).where(eq(companies.id, id));
	}
	await adminClient.end();
});

test("withCompany sees only its own rows", async () => {
	const { rows, cos } = await withCompany(a, async (tx) => ({
		rows: await tx.select().from(memberships),
		cos: await tx.select().from(companies),
	}));
	expect(rows.map((r) => r.email)).toEqual(["a@example.com"]);
	expect(cos.map((c) => c.id)).toEqual([a]);
});

test("a plain app query sees nothing", async () => {
	expect(await db.select().from(memberships)).toEqual([]);
	expect(await db.select().from(companies)).toEqual([]);
});

test("withCompany cannot insert into another company", async () => {
	await expect(
		withCompany(a, (tx) =>
			tx
				.insert(memberships)
				.values({ companyId: b, email: "evil@example.com" }),
		),
	).rejects.toThrow();
	const rows = await admin
		.select()
		.from(memberships)
		.where(eq(memberships.companyId, b));
	expect(rows.map((r) => r.email)).toEqual(["b@example.com"]);
});

test("withCompany cannot update or delete another company's rows", async () => {
	const r = await withCompany(a, async (tx) => ({
		upd: (
			await tx.execute(
				sql`update memberships set email = 'x' where company_id = ${b} returning 1`,
			)
		).length,
		del: (
			await tx.execute(
				sql`delete from memberships where company_id = ${b} returning 1`,
			)
		).length,
		updCo: (
			await tx.execute(
				sql`update companies set name = 'x' where id = ${b} returning 1`,
			)
		).length,
		delCo: (
			await tx.execute(sql`delete from companies where id = ${b} returning 1`)
		).length,
	}));
	expect(r).toEqual({ upd: 0, del: 0, updCo: 0, delCo: 0 });
	const rows = await admin
		.select()
		.from(memberships)
		.where(eq(memberships.companyId, b));
	expect(rows.map((x) => x.email)).toEqual(["b@example.com"]);
});

test("withCompany cannot move a row to another company", async () => {
	await expect(
		withCompany(a, (tx) =>
			tx.execute(
				sql`update memberships set company_id = ${b} where company_id = ${a}`,
			),
		),
	).rejects.toThrow();
	const rows = await admin
		.select()
		.from(memberships)
		.where(eq(memberships.companyId, a));
	expect(rows.length).toBe(1);
});

test("the company does not outlive its transaction", async () => {
	await withCompany(a, (tx) => tx.select().from(memberships));
	expect(await db.select().from(memberships)).toEqual([]);
	await expect(
		withCompany(a, async () => {
			throw new Error("rollback");
		}),
	).rejects.toThrow();
	expect(await db.select().from(memberships)).toEqual([]);
});

test("the app role cannot bypass isolation", async () => {
	const [r] = await adminClient`
		select
			(select rolsuper or rolbypassrls from pg_roles where rolname = 'kation_app') as bypass,
			(select count(*)::int from pg_tables where schemaname = 'public' and tableowner = 'kation_app') as owned`;
	expect({ ...r }).toEqual({ bypass: false, owned: 0 });
});
