import { afterAll, beforeAll, expect, test } from "bun:test";
import postgres from "postgres";
import { nonLocalHost } from "./local";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
// These tests only touch users with a @kation-test.invalid email.
if (nonLocalHost(url)) throw new Error("Tests only run on a local database.");
const sql = postgres(url);

const D = "kation-test.invalid";
const mine = sql`email like ${`%@${D}`}`;
async function clean() {
	await sql`delete from users where ${mine}`;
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

test.each([
	[[]],
	[["Ada"]],
	[["   ", "ada@kation-test.invalid"]],
	[["Ada", "   "]],
])("missing or blank name or email %p", async (args) => {
	expect(await run(...args)).toEqual({
		code: 1,
		stdout: "",
		stderr: 'Usage: bun run user:add "<name>" <email> [phone]\n',
	});
	expect((await sql`select 1 from users where ${mine}`).length).toBe(0);
});

test.each([
	"rubiovalentin01",
	"a b@kation-test.invalid",
	"@kation-test.invalid",
	"ada@",
])("rejects an invalid email %p", async (email) => {
	expect(await run("Ada", email)).toEqual({
		code: 1,
		stdout: "",
		stderr: `Invalid email: ${email}\n`,
	});
	expect((await sql`select 1 from users where ${mine}`).length).toBe(0);
});

test("adds verified, lowercased users, one per email", async () => {
	expect(await run("  Ada ", "  Ada@Kation-Test.INVALID ")).toEqual({
		code: 0,
		stdout: "Created user Ada ada@kation-test.invalid.\n",
		stderr: "",
	});
	expect(await run("Bob", "bob@kation-test.invalid")).toEqual({
		code: 0,
		stdout: "Created user Bob bob@kation-test.invalid.\n",
		stderr: "",
	});
	expect(await run("Other Ada", "ADA@kation-test.invalid")).toEqual({
		code: 1,
		stdout: "",
		stderr: "User already exists: ada@kation-test.invalid\n",
	});
	const rows =
		await sql`select name, email, email_verified from users where ${mine} order by email`;
	expect(rows.map((r) => ({ ...r }))).toEqual([
		{ name: "Ada", email: "ada@kation-test.invalid", email_verified: true },
		{ name: "Bob", email: "bob@kation-test.invalid", email_verified: true },
	]);
});

test.each(["123", "11 1234 5678 ext", "+54 9 11 1234-5678-9999"])(
	"rejects an invalid phone %p",
	async (phone) => {
		await clean();
		expect(await run("Ada", "ada@kation-test.invalid", phone)).toEqual({
			code: 1,
			stdout: "",
			stderr: `Invalid phone: ${phone}\n`,
		});
		expect((await sql`select 1 from users where ${mine}`).length).toBe(0);
	},
);

test("stores the phone as digits, one person per phone", async () => {
	await clean();
	expect(
		await run("Ada", "ada@kation-test.invalid", "+54 9 (11) 0000-0002"),
	).toEqual({
		code: 0,
		stdout: "Created user Ada ada@kation-test.invalid 5491100000002.\n",
		stderr: "",
	});
	expect(await run("Bob", "bob@kation-test.invalid", "5491100000002")).toEqual({
		code: 1,
		stdout: "",
		stderr: "Phone already in use: 5491100000002\n",
	});
	expect(
		await run("Other Ada", "ada@kation-test.invalid", "5491100000003"),
	).toEqual({
		code: 1,
		stdout: "",
		stderr: "User already exists: ada@kation-test.invalid\n",
	});
	const rows =
		await sql`select name, email, phone from users where ${mine} order by email`;
	expect(rows.map((r) => ({ ...r }))).toEqual([
		{ name: "Ada", email: "ada@kation-test.invalid", phone: "5491100000002" },
	]);
});

test("users without a phone keep it empty", async () => {
	await clean();
	await run("Ada", "ada@kation-test.invalid");
	const [row] = await sql`select phone from users where ${mine}`;
	expect(row?.phone).toBeNull();
});

test("users.phone must be digits only", async () => {
	const insert = async () => {
		await sql`insert into users (name, email, phone) values ('A', 'a@kation-test.invalid', '+54 11')`;
	};
	await expect(insert()).rejects.toThrow(/users_phone_digits/);
});

test("users.email must be lowercase", async () => {
	// postgres.js queries only run when awaited, so wrap the insert.
	const insert = async () => {
		await sql`insert into users (name, email) values ('A', 'Upper@Kation-Test.invalid')`;
	};
	await expect(insert()).rejects.toThrow(/users_email_lowercase/);
});
