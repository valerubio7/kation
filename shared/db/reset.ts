import postgres from "postgres";

const url = process.env.DATABASE_ADMIN_URL;
if (!url) throw new Error("DATABASE_ADMIN_URL is not set");
// Drops every table: only ever against a database on this machine.
const parsed = new URL(url);
// postgres.js lets ?host= override the hostname.
const host =
	parsed.searchParams.get("host") ??
	parsed.searchParams.get("hostaddr") ??
	parsed.hostname;
if (host !== "127.0.0.1" && host !== "localhost") {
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
	await tx.unsafe(
		"GRANT USAGE ON SCHEMA public TO kation_app; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO kation_app;",
	);
});
await sql.end();
console.log("Database reset.");
