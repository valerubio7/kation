import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import postgres from "postgres";
import {
	restoreFetch,
	signInWithGoogle,
	stubGoogleToken,
} from "../../apps/api/test-auth";
import { nonLocalHost } from "../../shared/db/local";

process.env.BETTER_AUTH_SECRET = "test-secret-for-kation-0123456789abcdef";
process.env.BETTER_AUTH_URL = "http://localhost:3100";
process.env.GOOGLE_CLIENT_ID = "test-client-id";
process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
const { app } = await import("../../apps/api/server");

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
if (nonLocalHost(url)) throw new Error("Tests only run on a local database.");
const sql = postgres(url, { onnotice: () => {} });

// biome-ignore lint/suspicious/noExplicitAny: loose JSON in assertions
type Any = any;

// Everything these tests create has a holder or name starting with P.
const P = "ZT3";
const EMAIL = "settings-tester@example.com";
let cookie = "";
let originalSettings: Any;
let originalActive: string | undefined;

async function clean() {
	// No settings row means no amounts defined yet.
	await sql`delete from settings`;
	await sql`delete from bank_accounts where holder like ${`${P}%`}`;
	await sql`delete from transports where name like ${`${P}%`}`;
	// The real active account (if any) is restored once the test ones are gone.
	if (originalActive) {
		// Two statements: one UPDATE can hit the one-active index mid-way.
		await sql`update bank_accounts set active = false where active`;
		await sql`update bank_accounts set active = true where id = ${originalActive}`;
	}
}

beforeAll(async () => {
	stubGoogleToken();
	await sql`delete from users where email = ${EMAIL}`;
	await sql`insert into users (name, email, email_verified) values ('Tester', ${EMAIL}, true)`;
	const res = await signInWithGoogle(app, {
		sub: "g-settings",
		email: EMAIL,
		email_verified: true,
		name: "Tester",
	});
	cookie = res.headers
		.getSetCookie()
		.map((x) => x.split(";")[0])
		.join("; ");
	[originalSettings] = await sql`select * from settings`; // may be undefined
	[{ id: originalActive } = { id: undefined }] =
		await sql`select id from bank_accounts where active`;
	await clean();
});
beforeEach(clean);
afterAll(async () => {
	await clean();
	if (originalSettings)
		await sql`insert into settings ${sql(originalSettings)}`;
	await sql`delete from users where email = ${EMAIL}`;
	restoreFetch();
	await sql.end();
});

async function call(method: string, path: string, body?: unknown, auth = true) {
	const res = await app.request(`/api/settings${path}`, {
		method,
		headers: {
			...(auth ? { cookie } : {}),
			...(body === undefined ? {} : { "content-type": "application/json" }),
		},
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	return { status: res.status, body: (await res.json()) as Any };
}

const rows = async (q: Promise<unknown>) => Array.from((await q) as Any[]);
const account = (alias: string, holder = `${P} Titular`) =>
	call("POST", "/bank-accounts", { alias, holder });
const accounts = async () =>
	(await call("GET", "/bank-accounts")).body.filter((a: Any) =>
		a.holder.startsWith(P),
	);
const activeIds = async () =>
	(await call("GET", "/bank-accounts")).body
		.filter((a: Any) => a.active)
		.map((a: Any) => a.id);

test("every settings endpoint answers 401 without a session", async () => {
	for (const [m, p] of [
		["GET", ""],
		["PATCH", ""],
		["GET", "/bank-accounts"],
		["POST", "/bank-accounts"],
		["POST", `/bank-accounts/${crypto.randomUUID()}/activate`],
		["GET", "/transports"],
		["POST", "/transports"],
	] as const) {
		expect([
			m,
			p,
			await call(m, p, m === "GET" ? undefined : {}, false),
		]).toEqual([m, p, { status: 401, body: { error: "Not signed in" } }]);
	}
});

// Amounts

test("settings: a fresh database has no amounts", async () => {
	expect(await call("GET", "")).toEqual({
		status: 200,
		body: { minimumOrder: null, freeShippingFrom: null, deposit: null },
	});
});

test("settings: saving one amount leaves the others undefined", async () => {
	expect(await call("PATCH", "", { deposit: 40000 })).toEqual({
		status: 200,
		body: { minimumOrder: null, freeShippingFrom: null, deposit: 40000 },
	});
	expect((await call("PATCH", "", { minimumOrder: 1000 })).body).toEqual({
		minimumOrder: 1000,
		freeShippingFrom: null,
		deposit: 40000,
	});
	expect((await call("GET", "")).body).toEqual({
		minimumOrder: 1000,
		freeShippingFrom: null,
		deposit: 40000,
	});
	expect((await rows(sql`select 1 from settings`)).length).toBe(1);
});

test("settings: the three amounts are read and changed one at a time", async () => {
	await call("PATCH", "", { minimumOrder: 70000, deposit: 50000 });
	const before = (await call("GET", "")).body;
	const r = await call("PATCH", "", { freeShippingFrom: 300000 });
	expect(r).toEqual({
		status: 200,
		body: { ...before, freeShippingFrom: 300000 },
	});
	expect((await call("GET", "")).body).toEqual(r.body);
	// No relation between them: the deposit can exceed the minimum order.
	const big = await call("PATCH", "", { deposit: 9999999, minimumOrder: 1 });
	expect(big.body).toMatchObject({
		deposit: 9999999,
		minimumOrder: 1,
		freeShippingFrom: 300000,
	});
});

test.each([
	[{ minimumOrder: 0 }, "Tiene que ser mayor a 0."],
	[{ deposit: -5 }, "Tiene que ser mayor a 0."],
	[{ freeShippingFrom: 1.5 }, "Tiene que ser un monto en pesos enteros."],
	[{ minimumOrder: "70000" }, "Escribí un monto."],
	[{ minimumOrder: null }, "Escribí un monto."],
	[{ deposit: 2147483648 }, "El monto es demasiado grande."],
	[{}, "No hay nada para cambiar."],
	[{ unknown: 1 }, "No hay nada para cambiar."],
])("settings: rejects %j and changes nothing", async (body, error) => {
	const before = (await call("GET", "")).body;
	expect(await call("PATCH", "", body)).toEqual({
		status: 400,
		body: { error },
	});
	expect((await call("GET", "")).body).toEqual(before);
});

test("settings: one rejected amount keeps the valid ones in the same request out", async () => {
	const before = (await call("GET", "")).body;
	const r = await call("PATCH", "", { minimumOrder: 123, deposit: 0 });
	expect(r.status).toBe(400);
	expect((await call("GET", "")).body).toEqual(before);
});

test("settings: the database allows one row and positive integers only", async () => {
	const fail = async (q: Promise<unknown>) =>
		(await q.then(
			() => ({}),
			(e: Any) => e,
		)) as Any;
	// An empty row is fine: amounts may be undefined.
	await sql`insert into settings (minimum_order) values (1)`;
	expect(
		(
			await fail(
				sql`insert into settings (minimum_order, free_shipping_from, deposit) values (1, 1, 1)`,
			)
		).code,
	).toBe("23505");
	expect(
		(
			await fail(
				sql`insert into settings (id, minimum_order, free_shipping_from, deposit) values (false, 1, 1, 1)`,
			)
		).code,
	).toBe("23514");
	for (const col of ["minimum_order", "free_shipping_from", "deposit"])
		expect(
			(await fail(sql.unsafe(`update settings set ${col} = 0`))).code,
		).toBe("23514");
	expect((await rows(sql`select * from settings`)).length).toBe(1);
});

// Bank accounts

test("bank accounts: a new account is not active and is listed", async () => {
	const r = await account("Kation.Ventas");
	expect(r.status).toBe(201);
	expect(r.body).toMatchObject({
		alias: "kation.ventas",
		holder: `${P} Titular`,
		active: false,
	});
	expect(await accounts()).toEqual([r.body]);
	expect((await sql`select 1 from bank_accounts where active`).length).toBe(
		originalActive ? 1 : 0,
	);
});

test("bank accounts: a CBU is exactly 22 digits and spaces are dropped", async () => {
	const r = await account(" 0170 0992 2000 0067 8901 23 ");
	expect(r.status).toBe(201);
	expect(r.body.alias).toBe("0170099220000067890123");
});

test.each([
	[
		"abc",
		"Un alias tiene de 6 a 20 caracteres: letras, números, puntos o guiones.",
	],
	[
		"abcde",
		"Un alias tiene de 6 a 20 caracteres: letras, números, puntos o guiones.",
	],
	[
		"a".repeat(21),
		"Un alias tiene de 6 a 20 caracteres: letras, números, puntos o guiones.",
	],
	[
		"hola_mundo!",
		"Un alias tiene de 6 a 20 caracteres: letras, números, puntos o guiones.",
	],
	["01700992200000678901", "Un CBU tiene 22 números; este tiene 20. Revisalo."],
	["012345", "Un CBU tiene 22 números; este tiene 6. Revisalo."],
	["0".repeat(23), "Un CBU tiene 22 números; este tiene 23. Revisalo."],
	["", "Escribí el alias o el CBU."],
	["   ", "Escribí el alias o el CBU."],
])("bank accounts: rejects the alias or CBU %j", async (alias, error) => {
	expect(await account(alias)).toEqual({
		status: 400,
		body: { error, field: "alias" },
	});
	expect(await accounts()).toEqual([]);
});

test("bank accounts: accepts the shortest and longest alias, with dots and dashes", async () => {
	expect((await account("a.b-c1")).status).toBe(201);
	expect((await account("a".repeat(20))).status).toBe(201);
	expect((await account("9".repeat(22))).status).toBe(201);
});

test("bank accounts: the holder is required", async () => {
	for (const body of [
		{ alias: "kation.ventas" },
		{ alias: "kation.ventas", holder: "  " },
	]) {
		expect(await call("POST", "/bank-accounts", body)).toEqual({
			status: 400,
			body: { error: "Escribí el nombre del titular.", field: "holder" },
		});
	}
	expect(await accounts()).toEqual([]);
});

test("bank accounts: the same alias or CBU cannot be added twice, ignoring case", async () => {
	await account("kation.ventas");
	expect(await account("KATION.Ventas", `${P} Otra`)).toEqual({
		status: 409,
		body: { error: "Ya hay una cuenta con ese alias o CBU.", field: "alias" },
	});
	expect((await accounts()).length).toBe(1);
});

test("bank accounts: Usar esta leaves exactly one active, in a single step", async () => {
	const a = (await account("cuenta.uno")).body;
	const b = (await account("cuenta.dos")).body;
	const use = await call("POST", `/bank-accounts/${a.id}/activate`, {});
	expect(use.status).toBe(200);
	expect(use.body).toMatchObject({ id: a.id, active: true });
	expect(await activeIds()).toEqual([a.id]);
	await call("POST", `/bank-accounts/${b.id}/activate`, {});
	expect(await activeIds()).toEqual([b.id]);
	// Using the active one again changes nothing.
	expect(
		(await call("POST", `/bank-accounts/${b.id}/activate`, {})).status,
	).toBe(200);
	expect(await activeIds()).toEqual([b.id]);
});

test("bank accounts: two Usar esta at once leave one active and the loser gets a 409", async () => {
	const a = (await account("cuenta.uno")).body;
	const b = (await account("cuenta.dos")).body;
	// b is switched on in a transaction that stays open until the request to
	// activate a is seen waiting on it; then it commits and a's request loses.
	let losing: ReturnType<typeof call> | undefined;
	await sql.begin(async (tx) => {
		await tx`update bank_accounts set active = false`;
		await tx`update bank_accounts set active = true where id = ${b.id}`;
		losing = call("POST", `/bank-accounts/${a.id}/activate`, {});
		for (;;) {
			const [w] =
				await sql`select 1 from pg_stat_activity where wait_event_type = 'Lock' and query like '%bank_accounts%'`;
			if (w) break;
			await Bun.sleep(10);
		}
	});
	expect(await losing).toEqual({
		status: 409,
		body: {
			error: "La cuenta activa cambió al mismo tiempo. Probá de nuevo.",
		},
	});
	expect(await activeIds()).toEqual([b.id]);
});

test("bank accounts: activating an unknown account keeps the active one", async () => {
	const a = (await account("cuenta.uno")).body;
	await call("POST", `/bank-accounts/${a.id}/activate`, {});
	for (const id of [crypto.randomUUID(), "nope"]) {
		expect(await call("POST", `/bank-accounts/${id}/activate`, {})).toEqual({
			status: 404,
			body: { error: "No encontramos la cuenta." },
		});
	}
	expect(await activeIds()).toEqual([a.id]);
});

test("bank accounts: the database allows a single active one and valid keys", async () => {
	const fail = async (q: Promise<unknown>) =>
		(await q.then(
			() => ({}),
			(e: Any) => e,
		)) as Any;
	await sql`update bank_accounts set active = false`;
	await sql`insert into bank_accounts (alias, holder, active) values ('zt3.uno.uno', ${`${P} a`}, true)`;
	const two = await fail(
		sql`insert into bank_accounts (alias, holder, active) values ('zt3.dos.dos', ${`${P} b`}, true)`,
	);
	expect([two.code, two.constraint_name]).toEqual([
		"23505",
		"bank_accounts_one_active",
	]);
	for (const alias of ["short", "has space here", "123456", "UPPERCASE.ALIAS"])
		expect(
			(
				await fail(
					sql`insert into bank_accounts (alias, holder) values (${alias}, ${`${P} c`})`,
				)
			).code,
		).toBe("23514");
	expect(
		(
			await fail(
				sql`insert into bank_accounts (alias, holder) values ('zt3.tres.tres', '  ')`,
			)
		).code,
	).toBe("23514");
});

// Transports

test("transports: a new one is added and listed by name", async () => {
	const r = await call("POST", "/transports", { name: `  ${P}  Andreani  ` });
	expect(r.status).toBe(201);
	expect(r.body).toMatchObject({ name: `${P} Andreani` });
	const list = (await call("GET", "/transports")).body;
	expect(list.map((t: Any) => t.name)).toEqual(
		[...list.map((t: Any) => t.name)].sort((x: string, y: string) =>
			x.localeCompare(y),
		),
	);
	expect(list).toContainEqual(r.body);
});

test("transports: a repeated name, ignoring case and spaces, names the existing one", async () => {
	await call("POST", "/transports", { name: `${P} Vía Cargo` });
	expect(
		await call("POST", "/transports", { name: ` ${P}  via cargo` }),
	).toEqual({
		status: 409,
		body: { error: `Ya hay un transporte llamado “${P} Vía Cargo”.` },
	});
	expect(
		(await rows(sql`select 1 from transports where name like ${`${P}%`}`))
			.length,
	).toBe(1);
});

test("transports: the name is required", async () => {
	for (const body of [{ name: "  " }, {}]) {
		expect(await call("POST", "/transports", body)).toEqual({
			status: 400,
			body: { error: "Escribí el nombre del transporte." },
		});
	}
});
