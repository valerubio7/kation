import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const usage = 'Usage: bun run setup "<name>" <email>';
const name = process.argv[2]?.trim();
const email = process.argv[3]?.trim().toLowerCase();
if (!name || !email) {
	console.error(usage);
	process.exit(1);
}
if (!/^[^\s@]+@[^\s@]+$/.test(email)) {
	console.error(`Invalid email: ${email}`);
	process.exit(1);
}

const sql = postgres(url);
const created = await sql.begin(async (tx) => {
	const [{ count }] = await tx`select count(*)::int as count from users`;
	if (count > 0) return false;
	// email_verified lets the first Google sign-in link to this row.
	await tx`insert into users (name, email, email_verified)
		values (${name}, ${email}, true)`;
	return true;
});
await sql.end();

if (!created) {
	console.error("Already set up: a user exists.");
	process.exit(1);
}
console.log(`Created user ${name} ${email}.`);
