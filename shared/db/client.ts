import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

export const db = drizzle(postgres(url));

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function withCompany<T>(
	companyId: string,
	fn: (tx: Tx) => Promise<T>,
): Promise<T> {
	return db.transaction(async (tx) => {
		await tx.execute(
			sql`select set_config('app.company_id', ${companyId}, true)`,
		);
		return fn(tx);
	});
}
