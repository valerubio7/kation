import { sql } from "drizzle-orm";
import {
	pgPolicy,
	pgTable,
	text,
	timestamp,
	unique,
	uuid,
} from "drizzle-orm/pg-core";

const currentCompany = sql`nullif(current_setting('app.company_id', true), '')::uuid`;

export const companies = pgTable(
	"companies",
	{
		id: uuid().primaryKey().defaultRandom(),
		name: text().notNull(),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [
		pgPolicy("companies_isolation", {
			for: "all",
			using: sql`${t.id} = ${currentCompany}`,
			withCheck: sql`${t.id} = ${currentCompany}`,
		}),
	],
).enableRLS();

export const memberships = pgTable(
	"memberships",
	{
		id: uuid().primaryKey().defaultRandom(),
		companyId: uuid("company_id")
			.notNull()
			.references(() => companies.id),
		email: text().notNull(),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [
		unique().on(t.companyId, t.email),
		pgPolicy("memberships_isolation", {
			for: "all",
			using: sql`${t.companyId} = ${currentCompany}`,
			withCheck: sql`${t.companyId} = ${currentCompany}`,
		}),
	],
).enableRLS();
