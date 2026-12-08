import { afterAll, beforeAll, expect, test } from "bun:test";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const sql = postgres(url);

// setup needs an empty database: this test file must not run alongside
// other writers (bun test runs files serially by default).
async function clean() {
	await sql`delete from members`;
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

test.each([[[]], [["   "]]])("missing or blank email %p", async (args) => {
	expect(await run(...args)).toEqual({
		code: 1,
		stdout: "",
		stderr: "Usage: bun run setup <email>\n",
	});
	expect((await sql`select 1 from members`).length).toBe(0);
});

test("setup creates a lowercased member, then refuses a second run", async () => {
	expect(await run("  Ada@Example.COM ")).toEqual({
		code: 0,
		stdout: "Created member ada@example.com.\n",
		stderr: "",
	});
	expect((await sql`select email from members`).map((r) => r.email)).toEqual([
		"ada@example.com",
	]);

	expect(await run("x@example.com")).toEqual({
		code: 1,
		stdout: "",
		stderr: "Already set up: a member exists.\n",
	});
	expect((await sql`select email from members`).map((r) => r.email)).toEqual([
		"ada@example.com",
	]);
});
