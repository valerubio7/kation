import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const usage = 'Usage: bun run user:add "<name>" <email> [phone]';
const name = process.argv[2]?.trim();
const email = process.argv[3]?.trim().toLowerCase();
const rawPhone = process.argv[4];
if (!name || !email) {
	console.error(usage);
	process.exit(1);
}
if (!/^[^\s@]+@[^\s@]+$/.test(email)) {
	console.error(`Invalid email: ${email}`);
	process.exit(1);
}
// Accept the number as people write it: "+54 9 (11) 1234-5678".
const phone = rawPhone?.replace(/[\s()+-]/g, "") || null;
if (rawPhone !== undefined && !/^[0-9]{10,15}$/.test(phone ?? "")) {
	console.error(`Invalid phone: ${rawPhone}`);
	process.exit(1);
}

const sql = postgres(url);
// email_verified lets the first Google sign-in link to this row.
const created = await sql`insert into users (name, email, email_verified, phone)
	values (${name}, ${email}, true, ${phone})
	on conflict do nothing
	returning id`;
const emailTaken =
	created.length === 0 &&
	(await sql`select 1 from users where email = ${email}`).length > 0;
await sql.end();

if (emailTaken) {
	console.error(`User already exists: ${email}`);
	process.exit(1);
}
if (created.length === 0) {
	console.error(`Phone already in use: ${phone}`);
	process.exit(1);
}
console.log(
	`Created user ${name} ${[email, phone].filter(Boolean).join(" ")}.`,
);
