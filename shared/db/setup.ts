import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
	console.error("Usage: bun run setup <email>");
	process.exit(1);
}

const sql = postgres(url);
const created = await sql.begin(async (tx) => {
	const [{ count }] = await tx`select count(*)::int as count from members`;
	if (count > 0) return false;
	await tx`insert into members (email) values (${email})`;
	return true;
});
await sql.end();

if (!created) {
	console.error("Already set up: a member exists.");
	process.exit(1);
}
console.log(`Created member ${email}.`);
