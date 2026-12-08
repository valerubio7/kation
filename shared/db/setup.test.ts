import { afterAll, beforeAll, expect, test } from "bun:test";
import postgres from "postgres";

const adminUrl = process.env.DATABASE_ADMIN_URL;
if (!adminUrl) throw new Error("DATABASE_ADMIN_URL is not set");
const admin = postgres(adminUrl);

// setup needs an empty database: this test file must not run alongside
// other writers (bun test runs files serially by default).
async function clean() {
	await admin`delete from memberships`;
	await admin`delete from companies`;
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
	await admin.end();
});

test.each([[["Only Name"]], [["   ", "a@b.c"]], [["Acme", "   "]]])(
	"missing or blank arguments %p",
	async (args) => {
		expect(await run(...args)).toEqual({
			code: 1,
			stdout: "",
			stderr: 'Usage: bun run setup "<company name>" <email>\n',
		});
		expect((await admin`select 1 from companies`).length).toBe(0);
	},
);

test("setup creates the company and a lowercased membership, then refuses a second run", async () => {
	const ok = await run("Acme", "  Ada@Example.COM ");
	expect(ok).toEqual({
		code: 0,
		stdout: 'Created company "Acme" with member ada@example.com.\n',
		stderr: "",
	});
	expect((await admin`select name from companies`).map((r) => r.name)).toEqual([
		"Acme",
	]);
	expect(
		(await admin`select email from memberships`).map((r) => r.email),
	).toEqual(["ada@example.com"]);

	const again = await run("Other", "x@example.com");
	expect(again).toEqual({
		code: 1,
		stdout: "",
		stderr: "Already set up: a company exists.\n",
	});
	expect((await admin`select 1 from companies`).length).toBe(1);
	expect((await admin`select 1 from memberships`).length).toBe(1);
});
