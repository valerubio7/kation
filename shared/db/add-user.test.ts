import { afterAll, beforeAll, expect, test } from "bun:test";
import postgres from "postgres";
import { nonLocalHost } from "./local";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
// These tests empty the users table.
if (nonLocalHost(url)) throw new Error("Tests only run on a local database.");
const sql = postgres(url);

// Asserts exact table contents: must not run alongside other writers
// (bun test runs files serially by default).
async function clean() {
	await sql`delete from users`;
}

async function run(...args: string[]) {
	const p = Bun.spawn(["bun", "shared/db/add-user.ts", ...args], {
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
			stderr: 'Usage: bun run user:add "<name>" <email> [phone]\n',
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

test("adds verified, lowercased users, one per email", async () => {
	expect(await run("  Ada ", "  Ada@Example.COM ")).toEqual({
		code: 0,
		stdout: "Created user Ada ada@example.com.\n",
		stderr: "",
	});
	expect(await run("Bob", "bob@example.com")).toEqual({
		code: 0,
		stdout: "Created user Bob bob@example.com.\n",
		stderr: "",
	});
	expect(await run("Other Ada", "ADA@example.com")).toEqual({
		code: 1,
		stdout: "",
		stderr: "User already exists: ada@example.com\n",
	});
	const rows =
		await sql`select name, email, email_verified from users order by email`;
	expect(rows.map((r) => ({ ...r }))).toEqual([
		{ name: "Ada", email: "ada@example.com", email_verified: true },
		{ name: "Bob", email: "bob@example.com", email_verified: true },
	]);
});

test.each(["123", "11 1234 5678 ext", "+54 9 11 1234-5678-9999"])(
	"rejects an invalid phone %p",
	async (phone) => {
		await clean();
		expect(await run("Ada", "ada@example.com", phone)).toEqual({
			code: 1,
			stdout: "",
			stderr: `Invalid phone: ${phone}\n`,
		});
		expect((await sql`select 1 from users`).length).toBe(0);
	},
);

test("stores the phone as digits, one person per phone", async () => {
	await clean();
	expect(await run("Ada", "ada@example.com", "+54 9 (11) 1234-5678")).toEqual({
		code: 0,
		stdout: "Created user Ada ada@example.com 5491112345678.\n",
		stderr: "",
	});
	expect(await run("Bob", "bob@example.com", "5491112345678")).toEqual({
		code: 1,
		stdout: "",
		stderr: "Phone already in use: 5491112345678\n",
	});
	expect(await run("Other Ada", "ada@example.com", "5491199999999")).toEqual({
		code: 1,
		stdout: "",
		stderr: "User already exists: ada@example.com\n",
	});
	const rows = await sql`select name, email, phone from users order by email`;
	expect(rows.map((r) => ({ ...r }))).toEqual([
		{ name: "Ada", email: "ada@example.com", phone: "5491112345678" },
	]);
});

test("users without a phone keep it empty", async () => {
	await clean();
	await run("Ada", "ada@example.com");
	const [row] = await sql`select phone from users`;
	expect(row?.phone).toBeNull();
});

test("users.phone must be digits only", async () => {
	const insert = async () => {
		await sql`insert into users (name, email, phone) values ('A', 'a@example.com', '+54 11')`;
	};
	await expect(insert()).rejects.toThrow(/users_phone_digits/);
});

test("users.email must be lowercase", async () => {
	// postgres.js queries only run when awaited, so wrap the insert.
	const insert = async () => {
		await sql`insert into users (name, email) values ('A', 'Upper@Example.com')`;
	};
	await expect(insert()).rejects.toThrow(/users_email_lowercase/);
});
