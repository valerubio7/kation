import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const members = pgTable("members", {
	id: uuid().primaryKey().defaultRandom(),
	email: text().notNull().unique(),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});
