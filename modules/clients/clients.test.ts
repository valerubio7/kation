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

// Test clients have a TikTok user starting with zt4 and a phone 549119900xxxx.
const EMAIL = "clients-tester@example.com";
let cookie = "";
let bankId = "";
let otherBankId = "";
let transportId = "";
let seq = 0;
let originalActive: string | undefined;

async function clean() {
	await sql`delete from money_movements where client_id in (select id from clients where tiktok_user like 'zt4%')`;
	await sql`delete from clients where tiktok_user like 'zt4%'`;
	await sql`delete from bank_accounts where holder like 'ZT4%'`;
	await sql`delete from transports where name like 'ZT4%'`;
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
	[{ id: originalActive } = { id: undefined }] =
		await sql`select id from bank_accounts where active`;
	await sql`insert into users (name, email, email_verified) values ('Tester', ${EMAIL}, true)`;
	const res = await signInWithGoogle(app, {
		sub: "g-clients",
		email: EMAIL,
		email_verified: true,
		name: "Tester",
	});
	cookie = res.headers
		.getSetCookie()
		.map((x) => x.split(";")[0])
		.join("; ");
	await sql`delete from money_movements where client_id in (select id from clients where tiktok_user like 'zt4%')`;
	await sql`delete from clients where tiktok_user like 'zt4%'`;
});
beforeEach(async () => {
	await clean();
	[{ id: bankId }] =
		await sql`insert into bank_accounts (alias, holder) values ('zt4.uno.cuenta', 'ZT4 uno') returning id`;
	[{ id: otherBankId }] =
		await sql`insert into bank_accounts (alias, holder) values ('zt4.dos.cuenta', 'ZT4 dos') returning id`;
	[{ id: transportId }] =
		await sql`insert into transports (name) values ('ZT4 Transporte') returning id`;
});
afterAll(async () => {
	await clean();
	await sql`delete from users where email = ${EMAIL}`;
	restoreFetch();
	await sql.end();
});

async function call(method: string, path: string, body?: unknown, auth = true) {
	const res = await app.request(`/api/clients${path}`, {
		method,
		headers: {
			...(auth ? { cookie } : {}),
			...(body === undefined ? {} : { "content-type": "application/json" }),
		},
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	return { status: res.status, body: (await res.json()) as Any };
}

// The constraint a failing insert broke (postgres.js queries are lazy thenables).
const constraintOf = (q: PromiseLike<unknown>) =>
	q.then(
		() => null,
		(e) => e.constraint_name,
	);

let opSeq = 0;
const op = () => `ZT4-OP-${++opSeq}-${Date.now()}`;

async function create(extra: Any = {}) {
	const n = ++seq;
	return call("POST", "", {
		name: `ZT4 Clienta ${n}`,
		phone: `54911990${String(n).padStart(4, "0")}`,
		tiktokUser: `zt4user${n}`,
		...extra,
	});
}

// A new client has no movements: her seña is loaded later, as a payment.
async function makeClient(extra: Any = {}) {
	const r = await create(extra);
	expect(r.status).toBe(201);
	return r.body as Any;
}

const cash = (amount: number, extra: Any = {}) => ({
	amount,
	method: "cash",
	...extra,
});

// Loads her seña; returns the response of the API.
const sena = (id: string, amount = 50000, extra: Any = {}) =>
	call("POST", `/${id}/payments`, {
		kind: "deposit",
		amount,
		bankAccountId: bankId,
		operationNumber: op(),
		...extra,
	});

// A client with her seña loaded (pending); its movement is on the answer.
async function clientWithSena(amount = 50000, extra: Any = {}) {
	const c = await makeClient();
	const r = await sena(c.id, amount, extra);
	expect(r.status).toBe(201);
	return (await call("GET", `/${c.id}`)).body as Any;
}

const pay = (id: string, amount: number, extra: Any = {}) =>
	call("POST", `/${id}/payments`, {
		amount,
		bankAccountId: bankId,
		operationNumber: op(),
		...extra,
	});

// A client with `amount` credited, so refunds can be tested.
async function creditedClient(amount: number) {
	const c = await clientWithSena(amount);
	const [m] = c.movements;
	expect((await call("POST", `/movements/${m.id}/credit`)).status).toBe(200);
	return (await call("GET", `/${c.id}`)).body as Any;
}

test("every route answers 401 without a session", async () => {
	for (const [m, p] of [
		["GET", ""],
		["GET", "/options"],
		["GET", "/pending-payments"],
		["GET", "/pending-deposits"],
		["POST", ""],
		["GET", "/00000000-0000-4000-8000-000000000000"],
		["PATCH", "/00000000-0000-4000-8000-000000000000"],
		["POST", "/00000000-0000-4000-8000-000000000000/payments"],
		["POST", "/00000000-0000-4000-8000-000000000000/refunds"],
		["POST", "/movements/00000000-0000-4000-8000-000000000000/void"],
		["POST", "/movements/00000000-0000-4000-8000-000000000000/credit"],
	]) {
		const r = await call(m, p, m === "GET" ? undefined : {}, false);
		expect([m, p, r.status, r.body]).toEqual([
			m,
			p,
			401,
			{ error: "Not signed in" },
		]);
	}
});

test("phone: any way of writing it is stored as 549 + 10 digits", async () => {
	for (const typed of [
		"11 2345-6789",
		"(011) 2345 6789".replace("(0", "("), // (11) 2345 6789
		"+54 9 11 2345 6789",
		"+549 11 2345-6789",
		"54 11 2345 6789",
		"1123456789",
	]) {
		const c = await makeClient({ phone: typed, tiktokUser: `zt4p${++seq}` });
		expect([typed, c.phone]).toEqual([typed, "5491123456789"]);
		await clean();
		[{ id: bankId }] =
			await sql`insert into bank_accounts (alias, holder) values ('zt4.uno.cuenta', 'ZT4 uno') returning id`;
	}
});

test("phone: with the 0 or the 15 it says how to write it, and nothing is created", async () => {
	for (const typed of [
		"011 2345 6789",
		"0 11 2345-6789",
		"11 15 2345 6789",
		"011 15 2345 6789",
		"0221 15 456 7890",
		"2954 15 12 3456",
	]) {
		const r = await create({ phone: typed });
		expect([typed, r.status, r.body]).toEqual([
			typed,
			400,
			{ error: "Escribilo sin el 0 ni el 15", field: "phone" },
		]);
	}
	expect(
		(await sql`select 1 from clients where tiktok_user like 'zt4%'`).length,
	).toBe(0);
});

test("phone: other invalid input gets a clear message", async () => {
	for (const typed of ["", "123", "abc", "11 2345 678", "+1 555 123 4567 99"]) {
		const r = await create({ phone: typed });
		expect([typed, r.status, r.body.field]).toEqual([typed, 400, "phone"]);
		expect(r.body.error.length).toBeGreaterThan(10);
	}
});

test("tiktok: stored lowercase without @", async () => {
	const c = await makeClient({ tiktokUser: "  @ZT4_Maria.Lopez " });
	expect(c.tiktokUser).toBe("zt4_maria.lopez");
	const bad = await create({ tiktokUser: "@" });
	expect([bad.status, bad.body.field]).toEqual([400, "tiktokUser"]);
	const bad2 = await create({ tiktokUser: "zt4 con espacio" });
	expect([bad2.status, bad2.body.field]).toEqual([400, "tiktokUser"]);
});

test("name, phone and tiktok are required", async () => {
	for (const [key, field] of [
		["name", "name"],
		["phone", "phone"],
		["tiktokUser", "tiktokUser"],
	]) {
		const r = await create({ [key]: "" });
		expect([key, r.status, r.body.field]).toEqual([key, 400, field]);
	}
});

test("phone and tiktok are unique: 409 naming the other client, nothing created", async () => {
	const a = await makeClient();
	const samePhone = await create({ phone: a.phone, tiktokUser: "zt4otra1" });
	expect([samePhone.status, samePhone.body]).toEqual([
		409,
		{
			error: `Ese teléfono ya está cargado (a ${a.name})`,
			field: "phone",
		},
	]);
	const sameTiktok = await create({ tiktokUser: a.tiktokUser.toUpperCase() });
	expect([sameTiktok.status, sameTiktok.body]).toEqual([
		409,
		{
			error: `Ese usuario de TikTok ya está cargado (a ${a.name})`,
			field: "tiktokUser",
		},
	]);
	expect(
		(await sql`select 1 from clients where tiktok_user like 'zt4%'`).length,
	).toBe(1);
});

test("database rejects duplicate phone/tiktok and badly formed values", async () => {
	await sql`insert into clients (name, phone, tiktok_user) values ('ZT4 a', '5491100000001', 'zt4db1')`;
	expect(
		await constraintOf(
			sql`insert into clients (name, phone, tiktok_user) values ('ZT4 b', '5491100000001', 'zt4db2')`,
		),
	).toBe("clients_phone_unique");
	expect(
		await constraintOf(
			sql`insert into clients (name, phone, tiktok_user) values ('ZT4 b', '5491100000002', 'zt4db1')`,
		),
	).toBe("clients_tiktok_user_unique");
	expect(
		await constraintOf(
			sql`insert into clients (name, phone, tiktok_user) values ('ZT4 b', '1123456789', 'zt4db3')`,
		),
	).toBe("clients_phone_format");
	expect(
		await constraintOf(
			sql`insert into clients (name, phone, tiktok_user, delivery, transport_id) values ('ZT4 b', '5491100000003', 'zt4db3', 'pickup', ${transportId})`,
		),
	).toBe("clients_shipping_only");
});

test("create: only name, phone and tiktok; no deposit is created and a deposit in the body is ignored (S52)", async () => {
	const c = await makeClient({
		deposit: { amount: 50000, bankAccountId: bankId, operationNumber: op() },
	});
	expect(c.movements).toEqual([]);
	expect([c.balance, c.pending, c.depositPending]).toEqual([0, 0, true]);
	expect(
		(await sql`select 1 from money_movements where client_id = ${c.id}`).length,
	).toBe(0);
});

test("depositPending: true until a live deposit exists; a voided one brings it back", async () => {
	const c = await makeClient();
	expect((await call("GET", `/${c.id}`)).body.depositPending).toBe(true);
	// A payment is not a seña.
	await pay(c.id, 1000);
	expect((await call("GET", `/${c.id}`)).body.depositPending).toBe(true);
	const dep = await sena(c.id);
	expect(dep.status).toBe(201);
	expect(dep.body).toMatchObject({ kind: "deposit", status: "pending" });
	expect((await call("GET", `/${c.id}`)).body.depositPending).toBe(false);
	const inList = async () =>
		(await call("GET", "?search=zt4")).body.find((x: Any) => x.id === c.id);
	expect((await inList()).depositPending).toBe(false);
	await call("POST", `/movements/${dep.body.id}/void`, { reason: "Mal" });
	expect((await call("GET", `/${c.id}`)).body.depositPending).toBe(true);
	expect((await inList()).depositPending).toBe(true);
	// It can be loaded again once the first is voided.
	expect((await sena(c.id)).status).toBe(201);
	expect((await call("GET", `/${c.id}`)).body.depositPending).toBe(false);
});

test("deposit: a second live one is a 409 and nothing is created", async () => {
	const c = await clientWithSena();
	const again = await sena(c.id, 1000);
	expect([again.status, again.body.error]).toEqual([
		409,
		"Esta clienta ya tiene la seña cargada.",
	]);
	expect(c.movements).toHaveLength(1);
	expect(
		(await sql`select 1 from money_movements where client_id = ${c.id}`).length,
	).toBe(1);
});

test("deposit: two at once never leave two live ones", async () => {
	const c = await makeClient();
	const results = await Promise.all([1, 2, 3].map(() => sena(c.id, 1000)));
	expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
});

test("payment kind: payment by default, deposit only by asking; anything else is a 400", async () => {
	const c = await makeClient();
	expect((await pay(c.id, 100)).body.kind).toBe("payment");
	const bad = await pay(c.id, 100, { kind: "refund" });
	expect([bad.status, bad.body.field]).toEqual([400, "kind"]);
	// Refunds ignore it.
	const r = await call("POST", `/${c.id}/refunds`, {
		kind: "deposit",
		amount: 1,
		bankAccountId: bankId,
		operationNumber: op(),
	});
	expect(r.status).toBe(409);
});

test("deposit: amount and account are checked like any payment, nothing created", async () => {
	const c = await makeClient();
	for (const amount of [0, -5, 10.5, "x"]) {
		const r = await sena(c.id, amount as Any);
		expect([amount, r.status]).toEqual([amount, 400]);
	}
	const noBank = await sena(c.id, 1000, { bankAccountId: crypto.randomUUID() });
	expect([noBank.status, noBank.body.field]).toEqual([400, "bankAccountId"]);
	expect(
		(await sql`select 1 from money_movements where client_id = ${c.id}`).length,
	).toBe(0);
	// Any account will do, active or not.
	expect((await sena(c.id, 1000, { bankAccountId: otherBankId })).status).toBe(
		201,
	);
});

test("cash: no account, no operation number, credited at once, for deposits, payments and refunds (S51)", async () => {
	const c = await makeClient();
	const dep = await call(
		"POST",
		`/${c.id}/payments`,
		cash(50000, { kind: "deposit" }),
	);
	expect(dep.status).toBe(201);
	expect(dep.body).toMatchObject({
		kind: "deposit",
		method: "cash",
		status: "credited",
		bankAccountId: null,
		operationNumber: null,
	});
	const p = await call(
		"POST",
		`/${c.id}/payments`,
		cash(20000, { date: "2026-05-04" }),
	);
	expect(p.body).toMatchObject({
		kind: "payment",
		method: "cash",
		status: "credited",
		date: "2026-05-04",
	});
	let d = (await call("GET", `/${c.id}`)).body;
	expect([d.balance, d.pending, d.inFavor, d.depositPending]).toEqual([
		-70000,
		0,
		70000,
		false,
	]);
	const r = await call("POST", `/${c.id}/refunds`, cash(30000));
	expect(r.status).toBe(201);
	expect(r.body).toMatchObject({
		kind: "refund",
		method: "cash",
		status: "credited",
		bankAccountId: null,
		operationNumber: null,
	});
	d = (await call("GET", `/${c.id}`)).body;
	expect(d.balance).toBe(-40000);
	// The ficha shows no account for them, but the method.
	expect(d.movements.map((m: Any) => [m.method, m.bankAccountAlias])).toEqual([
		["cash", null],
		["cash", null],
		["cash", null],
	]);
	// A cash refund still cannot pass the saldo a favor.
	const over = await call("POST", `/${c.id}/refunds`, cash(40001));
	expect([over.status, over.body.field]).toEqual([409, "amount"]);
});

test("cash: account or operation number is a 400 and nothing is created", async () => {
	const c = await makeClient();
	for (const [extra, field] of [
		[{ bankAccountId: bankId }, "bankAccountId"],
		[{ operationNumber: "ZT4-CASH" }, "operationNumber"],
	] as const) {
		const r = await call("POST", `/${c.id}/payments`, cash(100, extra));
		expect([r.status, r.body.field]).toEqual([400, field]);
	}
	const badAmount = await call("POST", `/${c.id}/payments`, cash(0));
	expect([badAmount.status, badAmount.body.field]).toEqual([400, "amount"]);
	const badDate = await call(
		"POST",
		`/${c.id}/payments`,
		cash(5, { date: "x" }),
	);
	expect([badDate.status, badDate.body.field]).toEqual([400, "date"]);
	expect(
		(await sql`select 1 from money_movements where client_id = ${c.id}`).length,
	).toBe(0);
});

test("transfer: needs account and operation number, the method defaults to transfer, status stays pending", async () => {
	const c = await makeClient();
	const noBank = await call("POST", `/${c.id}/payments`, {
		method: "transfer",
		amount: 100,
		operationNumber: op(),
	});
	expect([noBank.status, noBank.body]).toEqual([
		400,
		{ error: "Elegí la cuenta bancaria.", field: "bankAccountId" },
	]);
	const noOp = await call("POST", `/${c.id}/payments`, {
		amount: 100,
		bankAccountId: bankId,
	});
	expect([noOp.status, noOp.body]).toEqual([
		400,
		{ error: "Escribí el número de operación.", field: "operationNumber" },
	]);
	const bad = await call("POST", `/${c.id}/payments`, {
		method: "card",
		amount: 100,
	});
	expect([bad.status, bad.body.field]).toEqual([400, "method"]);
	const ok = await pay(c.id, 100);
	expect(ok.body).toMatchObject({
		method: "transfer",
		status: "pending",
		bankAccountId: bankId,
	});
});

test("cash never touches the operation number's uniqueness", async () => {
	const a = await makeClient();
	const b = await makeClient();
	// Many cash movements, all with a NULL number, never clash.
	for (const c of [a, b])
		for (let i = 0; i < 2; i++)
			expect((await call("POST", `/${c.id}/payments`, cash(100))).status).toBe(
				201,
			);
	const first = await pay(a.id, 100, { operationNumber: "ZT4-CASHMIX" });
	expect(first.status).toBe(201);
	const dup = await pay(b.id, 100, { operationNumber: "zt4-cashmix" });
	expect([dup.status, dup.body.field]).toEqual([409, "operationNumber"]);
});

test("CUIT: check digit validated, DNI derived (middle 8) and never stored", async () => {
	const c = await makeClient();
	const ok = await call("PATCH", `/${c.id}`, { cuit: "27-12345678-0" });
	expect(ok.status).toBe(200);
	expect(ok.body.cuit).toBe("27123456780");
	expect(ok.body.dni).toBe("12345678");
	const [row] = await sql`select * from clients where id = ${c.id}`;
	expect(Object.keys(row)).not.toContain("dni");
	for (const bad of ["27123456781", "2712345678", "abc"]) {
		const r = await call("PATCH", `/${c.id}`, { cuit: bad });
		expect([bad, r.status, r.body.field]).toEqual([bad, 400, "cuit"]);
	}
	expect((await call("GET", `/${c.id}`)).body.cuit).toBe("27123456780");
	const cleared = await call("PATCH", `/${c.id}`, { cuit: null });
	expect([cleared.body.cuit, cleared.body.dni]).toEqual([null, null]);
});

test("edit: closed lists for IVA, province and delivery; same validation as create", async () => {
	const c = await makeClient();
	const ok = await call("PATCH", `/${c.id}`, {
		ivaCondition: "monotributista",
		province: "Córdoba",
		locality: "  Villa María ",
		postalCode: "5900",
		delivery: "pickup",
	});
	expect(ok.body).toMatchObject({
		ivaCondition: "monotributista",
		province: "Córdoba",
		locality: "Villa María",
		postalCode: "5900",
		delivery: "pickup",
	});
	for (const [k, v] of [
		["ivaCondition", "otra"],
		["province", "Narnia"],
		["delivery", "drone"],
		["postalCode", "12"],
		["name", " "],
		["phone", "011 2345 6789"],
		["tiktokUser", "a b"],
	]) {
		const r = await call("PATCH", `/${c.id}`, { [k]: v });
		expect([k, r.status, r.body.field]).toEqual([k, 400, k]);
	}
	expect((await call("PATCH", `/${c.id}`, {})).status).toBe(400);
	expect(
		(await call("PATCH", `/${crypto.randomUUID()}`, { name: "x" })).status,
	).toBe(404);
});

test("edit: changing the phone normalizes it and keeps it unique", async () => {
	const a = await makeClient();
	const b = await makeClient();
	const ok = await call("PATCH", `/${b.id}`, { phone: "+54 9 11 5555 0000" });
	expect(ok.body.phone).toBe("5491155550000");
	const dup = await call("PATCH", `/${b.id}`, { phone: a.phone });
	expect([dup.status, dup.body.field]).toEqual([409, "phone"]);
	// Saving a client with its own phone is not a clash.
	expect(
		(await call("PATCH", `/${b.id}`, { phone: "11 5555 0000" })).status,
	).toBe(200);
});

test("missing fields: computed, including transport and destination for shipping", async () => {
	const c = await makeClient();
	expect(c.missing).toEqual([
		"cuit",
		"ivaCondition",
		"province",
		"locality",
		"postalCode",
		"delivery",
	]);
	const full = {
		cuit: "27123456780",
		ivaCondition: "exempt",
		province: "Salta",
		locality: "Salta",
		postalCode: "A4400ABC",
	};
	const pickup = await call("PATCH", `/${c.id}`, {
		...full,
		delivery: "pickup",
	});
	expect(pickup.body.missing).toEqual([]);
	const shipping = await call("PATCH", `/${c.id}`, { delivery: "shipping" });
	expect(shipping.body.missing).toEqual(["transportId", "shippingDestination"]);
	const withTransport = await call("PATCH", `/${c.id}`, { transportId });
	expect(withTransport.body.missing).toEqual(["shippingDestination"]);
	const done = await call("PATCH", `/${c.id}`, {
		shippingDestination: "Sucursal Salta Centro",
	});
	expect(done.body.missing).toEqual([]);
	// Going back to pickup drops the shipping data.
	const back = await call("PATCH", `/${c.id}`, { delivery: "pickup" });
	expect([back.body.transportId, back.body.shippingDestination]).toEqual([
		null,
		null,
	]);
	// Shipping data without shipping is refused; an unknown transport too.
	const no = await call("PATCH", `/${c.id}`, { transportId });
	expect([no.status, no.body.field]).toEqual([400, "transportId"]);
	await call("PATCH", `/${c.id}`, { delivery: "shipping" });
	const unknown = await call("PATCH", `/${c.id}`, {
		transportId: crypto.randomUUID(),
	});
	expect([unknown.status, unknown.body.field]).toEqual([400, "transportId"]);
});

test("balance: credited minus nothing, pending apart, voided ignored, refunds added back", async () => {
	const c = await clientWithSena(50000);
	const [dep] = c.movements;
	let d = (await call("GET", `/${c.id}`)).body;
	expect([d.balance, d.pending, d.inFavor]).toEqual([0, 50000, 0]);

	await call("POST", `/movements/${dep.id}/credit`);
	d = (await call("GET", `/${c.id}`)).body;
	expect([d.balance, d.pending, d.inFavor]).toEqual([-50000, 0, 50000]);

	const p = await pay(c.id, 20000);
	expect(p.status).toBe(201);
	expect(p.body.status).toBe("pending");
	d = (await call("GET", `/${c.id}`)).body;
	expect([d.balance, d.pending]).toEqual([-50000, 20000]);

	await call("POST", `/movements/${p.body.id}/credit`);
	d = (await call("GET", `/${c.id}`)).body;
	expect([d.balance, d.pending]).toEqual([-70000, 0]);

	const r = await call("POST", `/${c.id}/refunds`, {
		amount: 30000,
		bankAccountId: bankId,
		operationNumber: op(),
	});
	expect(r.status).toBe(201);
	expect(r.body).toMatchObject({ kind: "refund", status: "credited" });
	d = (await call("GET", `/${c.id}`)).body;
	expect([d.balance, d.inFavor]).toEqual([-40000, 40000]);

	await call("POST", `/movements/${p.body.id}/void`, {
		reason: "Se cargó mal",
	});
	d = (await call("GET", `/${c.id}`)).body;
	expect([d.balance, d.inFavor]).toEqual([-20000, 20000]);

	await call("POST", `/movements/${r.body.id}/void`, { reason: "No salió" });
	d = (await call("GET", `/${c.id}`)).body;
	expect(d.balance).toBe(-50000);

	// A pending voided payment is not "por acreditar" either.
	const p2 = await pay(c.id, 7000);
	await call("POST", `/movements/${p2.body.id}/void`, { reason: "Error" });
	d = (await call("GET", `/${c.id}`)).body;
	expect(d.pending).toBe(0);
	const row = (await call("GET", "")).body.find((x: Any) => x.id === c.id);
	expect([row.balance, row.pending]).toEqual([-50000, 0]);
});

test("movements: newest first, voided ones stay with their reason", async () => {
	const c = await clientWithSena();
	const p = await pay(c.id, 1000);
	await call("POST", `/movements/${p.body.id}/void`, { reason: "Duplicado" });
	const d = (await call("GET", `/${c.id}`)).body;
	expect(d.movements.map((m: Any) => m.id)).toEqual([
		p.body.id,
		c.movements[0].id,
	]);
	expect(d.movements[0]).toMatchObject({
		voidReason: "Duplicado",
		method: "transfer",
		bankAccountAlias: "zt4.uno.cuenta",
	});
	expect(d.movements[0].voidedAt).not.toBeNull();
});

test("payment: needs a client, an existing bank account (not necessarily active), valid data", async () => {
	const c = await makeClient();
	expect((await pay(c.id, 100, { bankAccountId: otherBankId })).status).toBe(
		201,
	);
	const noBank = await pay(c.id, 100, { bankAccountId: crypto.randomUUID() });
	expect([noBank.status, noBank.body.field]).toEqual([400, "bankAccountId"]);
	const noOp = await pay(c.id, 100, { operationNumber: "  " });
	expect([noOp.status, noOp.body.field]).toEqual([400, "operationNumber"]);
	const noAmount = await pay(c.id, 0);
	expect([noAmount.status, noAmount.body.field]).toEqual([400, "amount"]);
	const badDate = await pay(c.id, 100, { date: "31/02/2026" });
	expect([badDate.status, badDate.body.field]).toEqual([400, "date"]);
	const noClient = await pay(crypto.randomUUID(), 100);
	expect(noClient.status).toBe(404);
});

test("operation number: unique across deposit, payment and refund; 409 names the client", async () => {
	const a = await creditedClient(50000);
	const dup = a.movements[0].operationNumber;
	const b = await makeClient();
	const asDeposit = await sena(b.id, 100, { operationNumber: dup });
	expect([asDeposit.status, asDeposit.body.field]).toEqual([
		409,
		"operationNumber",
	]);
	expect(
		(await sql`select 1 from money_movements where client_id = ${b.id}`).length,
	).toBe(0);
	const asPayment = await pay(b.id, 100, { operationNumber: dup });
	expect([asPayment.status, asPayment.body]).toEqual([
		409,
		{
			error: `Ese número de operación ya está cargado (a @${a.tiktokUser})`,
			field: "operationNumber",
		},
	]);
	const asRefund = await call("POST", `/${a.id}/refunds`, {
		amount: 1,
		bankAccountId: bankId,
		operationNumber: dup.toLowerCase(),
	});
	expect(asRefund.status).toBe(409);
	expect(
		(await sql`select 1 from money_movements where client_id = ${b.id}`).length,
	).toBe(0);
});

test("operation number: a voided movement frees its number to load it again (S21)", async () => {
	const c = await makeClient();
	const p = await pay(c.id, 100, { operationNumber: "ZT4-REUSE" });
	expect((await pay(c.id, 100, { operationNumber: "ZT4-REUSE" })).status).toBe(
		409,
	);
	await call("POST", `/movements/${p.body.id}/void`, { reason: "Monto mal" });
	expect((await pay(c.id, 200, { operationNumber: "ZT4-REUSE" })).status).toBe(
		201,
	);
});

test("database: method constraints — transfer needs account and number, cash forbids both and is credited", async () => {
	const c = await makeClient();
	const bad = (v: string) =>
		constraintOf(
			sql.unsafe(
				`insert into money_movements (kind, client_id, amount, method, bank_account_id, operation_number, status) values ${v}`,
			),
		);
	const row = (
		method: string,
		bank: string | null,
		number: string | null,
		status = "credited",
	) =>
		`('payment', '${c.id}', 5, '${method}', ${bank ? `'${bank}'` : "null"}, ${number ? `'${number}'` : "null"}, '${status}')`;
	const check = "money_movements_method_check";
	expect(await bad(row("card", null, null))).toBe(check);
	expect(await bad(row("transfer", null, "ZT4-M1", "pending"))).toBe(check);
	expect(await bad(row("transfer", bankId, null, "pending"))).toBe(check);
	expect(await bad(row("cash", bankId, null))).toBe(check);
	expect(await bad(row("cash", null, "ZT4-M2"))).toBe(check);
	expect(await bad(row("cash", null, null, "pending"))).toBe(
		"money_movements_cash_credited",
	);
	// The valid shapes go in.
	expect(await bad(row("cash", null, null))).toBeNull();
	expect(await bad(row("transfer", bankId, "ZT4-M3", "pending"))).toBeNull();
});

test("database: movement constraints", async () => {
	const c = await makeClient();
	const base = { c: c.id, b: bankId };
	expect(
		await constraintOf(
			sql`insert into money_movements (kind, client_id, amount, bank_account_id, operation_number) values ('payment', ${base.c}, 0, ${base.b}, 'ZT4-X1')`,
		),
	).toBe("money_movements_amount_check");
	expect(
		await constraintOf(
			sql`insert into money_movements (kind, client_id, amount, bank_account_id, operation_number) values ('gift', ${base.c}, 5, ${base.b}, 'ZT4-X2')`,
		),
	).toBe("money_movements_kind_check");
	expect(
		await constraintOf(
			sql`insert into money_movements (kind, client_id, amount, bank_account_id, operation_number, status) values ('refund', ${base.c}, 5, ${base.b}, 'ZT4-X3', 'pending')`,
		),
	).toBe("money_movements_refund_credited");
	expect(
		await constraintOf(
			sql`insert into money_movements (kind, client_id, amount, bank_account_id, operation_number, voided_at) values ('payment', ${base.c}, 5, ${base.b}, 'ZT4-X4', now())`,
		),
	).toBe("money_movements_void_check");
	expect(
		await constraintOf(
			sql`insert into money_movements (kind, client_id, amount, bank_account_id, operation_number, voided_at, void_reason) values ('payment', ${base.c}, 5, ${base.b}, 'ZT4-X5', now(), '  ')`,
		),
	).toBe("money_movements_void_check");
});

test("refund: up to the saldo a favor, over it is a 409 and nothing is created", async () => {
	const c = await creditedClient(50000);
	const body = (amount: number) => ({
		amount,
		bankAccountId: bankId,
		operationNumber: op(),
	});
	const over = await call("POST", `/${c.id}/refunds`, body(50001));
	expect([over.status, over.body]).toEqual([
		409,
		{
			error: "La devolución no puede superar el saldo a favor ($50.000).",
			field: "amount",
		},
	]);
	expect((await call("POST", `/${c.id}/refunds`, body(50000))).status).toBe(
		201,
	);
	const again = await call("POST", `/${c.id}/refunds`, body(1));
	expect(again.status).toBe(409);
	expect((await call("GET", `/${c.id}`)).body.movements).toHaveLength(2);
});

test("refund: a client with only a pending deposit has no saldo a favor", async () => {
	const c = await clientWithSena();
	const r = await call("POST", `/${c.id}/refunds`, {
		amount: 1,
		bankAccountId: bankId,
		operationNumber: op(),
	});
	expect(r.status).toBe(409);
});

test("refund: two at once never exceed the saldo a favor", async () => {
	const c = await creditedClient(50000);
	const results = await Promise.all(
		[1, 2, 3].map(() =>
			call("POST", `/${c.id}/refunds`, {
				amount: 30000,
				bankAccountId: bankId,
				operationNumber: op(),
			}),
		),
	);
	expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
	const d = (await call("GET", `/${c.id}`)).body;
	expect(d.balance).toBe(-20000);
});

test("void: needs a reason, works on pending and credited, only once", async () => {
	const c = await clientWithSena();
	const [dep] = c.movements;
	const noReason = await call("POST", `/movements/${dep.id}/void`, {
		reason: "  ",
	});
	expect([noReason.status, noReason.body.field]).toEqual([400, "reason"]);
	const ok = await call("POST", `/movements/${dep.id}/void`, {
		reason: " Error de carga ",
	});
	expect(ok.status).toBe(200);
	expect(ok.body).toMatchObject({ id: dep.id, voidReason: "Error de carga" });
	expect(ok.body.voidedAt).not.toBeNull();
	const twice = await call("POST", `/movements/${dep.id}/void`, {
		reason: "otra",
	});
	expect([twice.status, twice.body.error]).toEqual([
		409,
		"Ese movimiento ya está anulado.",
	]);
	const credited = await creditedClient(1000);
	const v = await call("POST", `/movements/${credited.movements[0].id}/void`, {
		reason: "x",
	});
	expect(v.status).toBe(200);
	expect(
		(
			await call("POST", `/movements/${crypto.randomUUID()}/void`, {
				reason: "x",
			})
		).status,
	).toBe(404);
});

test("credit: pending becomes credited; voided or already credited is a 409", async () => {
	const c = await clientWithSena();
	const [dep] = c.movements;
	const ok = await call("POST", `/movements/${dep.id}/credit`);
	expect(ok.status).toBe(200);
	expect(ok.body).toMatchObject({ id: dep.id, status: "credited" });
	const again = await call("POST", `/movements/${dep.id}/credit`);
	expect([again.status, again.body.error]).toEqual([
		409,
		"Ese pago ya está acreditado.",
	]);
	const p = await pay(c.id, 100);
	await call("POST", `/movements/${p.body.id}/void`, { reason: "x" });
	const voided = await call("POST", `/movements/${p.body.id}/credit`);
	expect([voided.status, voided.body.error]).toEqual([
		409,
		"Ese pago está anulado.",
	]);
	expect(
		(await call("POST", `/movements/${crypto.randomUUID()}/credit`)).status,
	).toBe(404);
});

test("pending payments: live pending deposits and payments with client, account and number", async () => {
	const a = await clientWithSena(50000, { date: "2026-05-02" });
	const b = await clientWithSena(50000, { date: "2026-05-01" });
	const credited = await creditedClient(1000);
	const p = await pay(a.id, 300, { date: "2026-05-03" });
	// Cash is credited when loaded: it never waits in Pendientes.
	await call("POST", `/${a.id}/payments`, cash(700, { date: "2026-05-04" }));
	const gone = await pay(a.id, 400);
	await call("POST", `/movements/${gone.body.id}/void`, { reason: "x" });
	const r = await call("GET", "/pending-payments");
	expect(r.status).toBe(200);
	const mine = r.body.filter((m: Any) => m.tiktokUser.startsWith("zt4"));
	expect(mine.map((m: Any) => m.id).sort()).toEqual(
		[a.movements[0].id, b.movements[0].id, p.body.id].sort(),
	);
	expect(mine.map((m: Any) => m.id)).not.toContain(credited.movements[0].id);
	expect(mine).toHaveLength(3);
	const row = mine.find((m: Any) => m.id === b.movements[0].id);
	expect(row).toMatchObject({
		kind: "deposit",
		clientId: b.id,
		clientName: b.name,
		tiktokUser: b.tiktokUser,
		amount: 50000,
		bankAccountAlias: "zt4.uno.cuenta",
		operationNumber: b.movements[0].operationNumber,
		date: "2026-05-01",
	});
	// Oldest first.
	expect(mine.map((m: Any) => m.date)).toEqual([
		"2026-05-01",
		"2026-05-02",
		"2026-05-03",
	]);
});

test("list: alphabetical by name, accent and case insensitive", async () => {
	await makeClient({ name: "ZT4 Zoe" });
	await makeClient({ name: "ZT4 Álvarez Ana" });
	await makeClient({ name: "ZT4 beatriz" });
	const r = await call("GET", "?search=zt4");
	expect(r.body.map((c: Any) => c.name)).toEqual([
		"ZT4 Álvarez Ana",
		"ZT4 beatriz",
		"ZT4 Zoe",
	]);
	expect(r.body[0]).toMatchObject({
		balance: 0,
		pending: 0,
		depositPending: true,
	});
	expect(r.body[0].missing).toContain("cuit");
});

test("pending deposits: clients with no live deposit, oldest first; loading one removes her", async () => {
	const a = await makeClient();
	const b = await makeClient();
	const c = await makeClient();
	const d = await clientWithSena();
	const voided = await clientWithSena();
	await call("POST", `/movements/${voided.movements[0].id}/void`, {
		reason: "Mal",
	});
	const mine = async () =>
		(await call("GET", "/pending-deposits")).body.filter((x: Any) =>
			x.tiktokUser.startsWith("zt4"),
		);
	const list = await mine();
	expect(list.map((x: Any) => x.id)).toEqual([a.id, b.id, c.id, voided.id]);
	expect(list[0]).toEqual({
		id: a.id,
		name: a.name,
		tiktokUser: a.tiktokUser,
	});
	expect(list.map((x: Any) => x.id)).not.toContain(d.id);
	// Cash counts as loaded too.
	await call("POST", `/${b.id}/payments`, cash(100, { kind: "deposit" }));
	expect((await mine()).map((x: Any) => x.id)).toEqual([a.id, c.id, voided.id]);
});

test("search: name contains (no accents/case), phone digits contained, tiktok starts with", async () => {
	const a = await makeClient({
		name: "ZT4 María Gómez",
		tiktokUser: "zt4maria",
		phone: "11 7777-1234",
	});
	await makeClient({
		name: "ZT4 Otra",
		tiktokUser: "zt4xmaria",
		phone: "11 8888-9999",
	});
	const ids = async (q: string) =>
		(await call("GET", `?search=${encodeURIComponent(q)}`)).body.map(
			(c: Any) => c.id,
		);
	expect(await ids("MARIA gom")).toEqual([a.id]);
	expect(await ids("zt4 maría")).toEqual([a.id]);
	expect(await ids("7777")).toEqual([a.id]);
	expect(await ids("(11) 7777-12")).toEqual([a.id]);
	expect(await ids("zt4maria")).toEqual([a.id]);
	expect(await ids("@ZT4MAR")).toEqual([a.id]);
	// tiktok matches only from the start.
	expect(await ids("xmaria")).toEqual([]);
	expect(await ids("nadie")).toEqual([]);
});

test("filters: all, owes, in_favor, incomplete", async () => {
	const credited = await creditedClient(50000);
	const pending = await clientWithSena();
	const complete = await makeClient();
	await call("PATCH", `/${complete.id}`, {
		cuit: "27123456780",
		ivaCondition: "exempt",
		province: "Salta",
		locality: "Salta",
		postalCode: "4400",
		delivery: "pickup",
	});
	const ids = async (f: string) =>
		(await call("GET", `?search=zt4&filter=${f}`)).body
			.map((c: Any) => c.id)
			.sort();
	expect(await ids("all")).toEqual(
		[credited.id, pending.id, complete.id].sort(),
	);
	expect(await ids("in_favor")).toEqual([credited.id]);
	// Nothing is bought yet, so nobody owes; the filter exists for when orders do.
	expect(await ids("owes")).toEqual([]);
	expect(await ids("incomplete")).toEqual([credited.id, pending.id].sort());
	const bad = await call("GET", "?filter=weird");
	expect(bad.status).toBe(400);
});

test("get: derived fields and 404 for an unknown or malformed id", async () => {
	const c = await makeClient();
	const d = (await call("GET", `/${c.id}`)).body;
	expect(d).toMatchObject({ id: c.id, name: c.name, dni: null, inFavor: 0 });
	expect((await call("GET", `/${crypto.randomUUID()}`)).status).toBe(404);
	expect((await call("GET", "/nope")).status).toBe(404);
});

test("options: lists for the closed choices", async () => {
	const r = await call("GET", "/options");
	expect(r.body.provinces).toHaveLength(24);
	expect(r.body.ivaConditions.map((i: Any) => i.label)).toEqual([
		"Consumidora final",
		"Monotributista",
		"Responsable inscripta",
		"Exenta",
	]);
});

test("balance sums past the int range do not break the reads", async () => {
	const c = await makeClient();
	const big = 2147483647;
	for (let i = 0; i < 2; i++) {
		expect((await call("POST", `/${c.id}/payments`, cash(big))).status).toBe(
			201,
		);
	}
	const one = (await call("GET", `/${c.id}`)).body;
	expect(one.balance).toBe(-2 * big);
	expect(one.inFavor).toBe(2 * big);
	const list = await call("GET", "");
	expect(list.status).toBe(200);
	expect(list.body.find((x: Any) => x.id === c.id).inFavor).toBe(2 * big);
});
