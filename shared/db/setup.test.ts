import { afterAll, beforeAll, expect, test } from "bun:test";
import postgres from "postgres";
import { nonLocalHost } from "./local";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
// These tests empty the users table.
if (nonLocalHost(url)) throw new Error("Tests only run on a local database.");
const sql = postgres(url);

// setup needs an empty database: this test file must not run alongside
// other writers (bun test runs files serially by default).
async function clean() {
	await sql`delete from users`;
}

async function run(...args: string[]) {
	const p = Bun.spawn(["bun", "shared/db/setup.ts", ...args], {
		stdout: "pipe",
		stderr: "pipe",
	});
	const [stdout, stderr] = await Promise.all([
		new Response(p.stdout).text(),
		new Response(p.stderr).text(),
	]);
	return { code: await p.exited, stdout, stderr };
}

beforeAll(clean);
afterAll(async () => {
	await clean();
	await sql.end();
});

test.each([[[]], [["Ada"]], [["   ", "ada@example.com"]], [["Ada", "   "]]])(
	"missing or blank name or email %p",
	async (args) => {
		expect(await run(...args)).toEqual({
			code: 1,
			stdout: "",
			stderr: 'Usage: bun run setup "<name>" <email>\n',
		});
		expect((await sql`select 1 from users`).length).toBe(0);
	},
);

test.each(["rubiovalentin01", "a b@example.com", "@example.com", "ada@"])(
	"rejects an invalid email %p",
	async (email) => {
		expect(await run("Ada", email)).toEqual({
			code: 1,
			stdout: "",
			stderr: `Invalid email: ${email}\n`,
		});
		expect((await sql`select 1 from users`).length).toBe(0);
	},
);

test("setup creates a verified, lowercased user, then refuses a second run", async () => {
	expect(await run("  Ada ", "  Ada@Example.COM ")).toEqual({
		code: 0,
		stdout: "Created user Ada ada@example.com.\n",
		stderr: "",
	});
	const rows = await sql`select name, email, email_verified from users`;
	expect(rows.map((r) => ({ ...r }))).toEqual([
		{ name: "Ada", email: "ada@example.com", email_verified: true },
	]);

	expect(await run("Bob", "x@example.com")).toEqual({
		code: 1,
		stdout: "",
		stderr: "Already set up: a user exists.\n",
	});
	expect((await sql`select email from users`).map((r) => r.email)).toEqual([
		"ada@example.com",
	]);
});

test("users.email must be lowercase", async () => {
	// postgres.js queries only run when awaited, so wrap the insert.
	const insert = async () => {
		await sql`insert into users (name, email) values ('A', 'Upper@Example.com')`;
	};
	await expect(insert()).rejects.toThrow(/users_email_lowercase/);
});
