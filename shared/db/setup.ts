import postgres from "postgres";

const url = process.env.DATABASE_ADMIN_URL;
if (!url) throw new Error("DATABASE_ADMIN_URL is not set");

const name = process.argv[2]?.trim();
const email = process.argv[3]?.trim().toLowerCase();
if (!name || !email) {
	console.error('Usage: bun run setup "<company name>" <email>');
	process.exit(1);
}

const sql = postgres(url);
const created = await sql.begin(async (tx) => {
	const [{ count }] = await tx`select count(*)::int as count from companies`;
	if (count > 0) return false;
	const [company] =
		await tx`insert into companies (name) values (${name}) returning id`;
	await tx`insert into memberships (company_id, email) values (${company.id}, ${email})`;
	return true;
});
await sql.end();

if (!created) {
	console.error("Already set up: a company exists.");
	process.exit(1);
}
console.log(`Created company "${name}" with member ${email}.`);
