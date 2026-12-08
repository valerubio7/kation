import postgres from "postgres";
import { nonLocalHost } from "./local";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
// Drops every table: only ever against a database on this machine.
const host = nonLocalHost(url);
if (host) {
	console.error(`Refusing to reset a non-local database (${host}).`);
	process.exit(1);
}

const exported = Bun.spawnSync(["bunx", "drizzle-kit", "export"]);
if (exported.exitCode !== 0) {
	console.error(exported.stderr.toString());
	process.exit(1);
}

const sql = postgres(url, { onnotice: () => {} });
await sql.begin(async (tx) => {
	await tx.unsafe("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
	await tx.unsafe(exported.stdout.toString());
});
await sql.end();
console.log("Database reset.");
