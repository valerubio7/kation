import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const usage = 'Usage: bun run user:add "<name>" <email>';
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
// email_verified lets the first Google sign-in link to this row.
const created = await sql`insert into users (name, email, email_verified)
	values (${name}, ${email}, true)
	on conflict (email) do nothing
	returning id`;
await sql.end();

if (created.length === 0) {
	console.error(`User already exists: ${email}`);
	process.exit(1);
}
console.log(`Created user ${name} ${email}.`);
