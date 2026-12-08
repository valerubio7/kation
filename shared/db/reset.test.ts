import { expect, test } from "bun:test";

test.each([
	["postgres://kation:kation@db.example.com:5432/kation", "db.example.com"],
	[
		"postgres://kation:kation@127.0.0.1:5433/kation?host=evil.invalid",
		"evil.invalid",
	],
	[
		"postgres://kation:kation@db.example.com:5432/kation?host=",
		"db.example.com",
	],
])("reset refuses a non-local database %s", async (url, host) => {
	const p = Bun.spawn(["bun", "shared/db/reset.ts"], {
		env: { ...process.env, DATABASE_URL: url },
		stdout: "pipe",
		stderr: "pipe",
	});
	const [stdout, stderr] = await Promise.all([
		new Response(p.stdout).text(),
		new Response(p.stderr).text(),
	]);
	expect({ code: await p.exited, stdout, stderr }).toEqual({
		code: 1,
		stdout: "",
		stderr: `Refusing to reset a non-local database (${host}).\n`,
	});
});
