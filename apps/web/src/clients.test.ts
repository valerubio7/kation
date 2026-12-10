import { expect, test } from "bun:test";
import {
	balanceView,
	type Client,
	dataRows,
	datosBody,
	datosFormOf,
	defaultAccountId,
	fieldError,
	formatCuit,
	formatDay,
	formatDni,
	formatPhone,
	identityBody,
	identityFormOf,
	initialOf,
	liveDni,
	type Movement,
	movementBody,
	movementView,
	newClientBody,
	splitMovements,
	todayISO,
} from "./clients";

const client: Client = {
	id: "c1",
	name: "Martina Quiroga",
	phone: "5491152348890",
	tiktokUser: "marti.quiroga",
	cuit: null,
	ivaCondition: null,
	province: null,
	locality: null,
	postalCode: null,
	delivery: null,
	transportId: null,
	shippingDestination: null,
	dni: null,
	missing: [
		"cuit",
		"ivaCondition",
		"province",
		"locality",
		"postalCode",
		"delivery",
	],
	balance: 0,
	inFavor: 0,
	pending: 0,
	depositPending: true,
};
const options = {
	ivaConditions: [{ value: "monotributista", label: "Monotributista" }],
	provinces: ["Santa Fe"],
};
const transports = [{ id: "t1", name: "Vía Cargo" }];
const movementForm = {
	method: "transfer" as const,
	amount: "50.000",
	bankAccountId: "a1",
	date: "2026-12-10",
	operationNumber: " 0048213377 ",
};

test("a phone shows as +54 9, area code, then the number", () => {
	expect(formatPhone("5491152348890")).toBe("+54 9 11 5234-8890");
	expect(formatPhone("5493416124471")).toBe("+54 9 341 612-4471");
});

test("a CUIL/CUIT shows with dashes and the DNI with dots", () => {
	expect(formatCuit("27301234568")).toBe("27-30123456-8");
	expect(formatDni("30123456")).toBe("30.123.456");
});

test("the balance reads Debe, A favor or Al día", () => {
	expect(balanceView(84500)).toEqual({
		label: "Debe",
		amount: 84500,
		tone: "owes",
	});
	expect(balanceView(-20000)).toEqual({
		label: "A favor",
		amount: 20000,
		tone: "favor",
	});
	expect(balanceView(0)).toEqual({ label: "Al día", amount: 0, tone: "even" });
});

test("the ficha rows mark what is missing and fill the rest", () => {
	const rows = dataRows(client, options, transports);
	expect(rows.map((r) => r.label)).toEqual([
		"Nombre",
		"Teléfono",
		"TikTok",
		"CUIL/CUIT",
		"Condición IVA",
		"Provincia",
		"Localidad",
		"Código postal",
		"Retira o envío",
	]);
	expect(rows.filter((r) => r.missing).map((r) => r.label)).toEqual([
		"CUIL/CUIT",
		"Condición IVA",
		"Provincia",
		"Localidad",
		"Código postal",
		"Retira o envío",
	]);
	expect(rows[1].value).toBe("+54 9 11 5234-8890");
	expect(rows[2].value).toBe("@marti.quiroga");
});

test("the ficha shows the derived DNI under the CUIL/CUIT and shipping rows only for shipping", () => {
	const full: Client = {
		...client,
		cuit: "27301234568",
		dni: "30123456",
		ivaCondition: "monotributista",
		province: "Santa Fe",
		locality: "Rosario",
		postalCode: "2000",
		delivery: "shipping",
		transportId: "t1",
		shippingDestination: null,
		missing: ["shippingDestination"],
	};
	const rows = dataRows(full, options, transports);
	const cuit = rows.find((r) => r.label === "CUIL/CUIT");
	expect(cuit).toMatchObject({
		value: "27-30123456-8",
		note: "DNI 30.123.456",
		missing: false,
	});
	expect(rows.find((r) => r.label === "Condición IVA")?.value).toBe(
		"Monotributista",
	);
	expect(rows.find((r) => r.label === "Retira o envío")?.value).toBe("Envío");
	expect(rows.find((r) => r.label === "Transporte")?.value).toBe("Vía Cargo");
	expect(rows.find((r) => r.label === "Sucursal o domicilio")).toMatchObject({
		value: null,
		missing: true,
	});
});

test("the avatar shows the first letter", () => {
	expect(initialOf("  martina quiroga")).toBe("M");
});

test("the bank account starts as the active one, or empty without one", () => {
	const a = { id: "a1", alias: "x.y", holder: "H", active: false };
	const b = { id: "b1", alias: "z.w", holder: "H", active: true };
	expect(defaultAccountId([a, b])).toBe("b1");
	expect(defaultAccountId([a])).toBe("");
	expect(defaultAccountId([])).toBe("");
});

test("today is the local date as yyyy-mm-dd", () => {
	expect(todayISO(new Date(2026, 11, 9, 23, 30))).toBe("2026-12-09");
	expect(todayISO(new Date(2026, 0, 5))).toBe("2026-01-05");
});

test("a day shows as dd/mm", () => {
	expect(formatDay("2026-12-09")).toBe("09/12");
});

test("a movement form becomes the request, the operation number trimmed", () => {
	expect(movementBody(movementForm)).toEqual({
		body: {
			method: "transfer",
			amount: 50000,
			bankAccountId: "a1",
			date: "2026-12-10",
			operationNumber: "0048213377",
		},
	});
});

test("cash sends only amount and date: no account, no operation number", () => {
	// Whatever was typed before switching to efectivo is left out.
	expect(movementBody({ ...movementForm, method: "cash" })).toEqual({
		body: { method: "cash", amount: 50000, date: "2026-12-10" },
	});
	expect(
		movementBody({
			...movementForm,
			method: "cash",
			bankAccountId: "",
			operationNumber: "",
		}),
	).toEqual({ body: { method: "cash", amount: 50000, date: "2026-12-10" } });
	// Amount and date are still checked.
	expect(movementBody({ ...movementForm, method: "cash", amount: "" })).toEqual(
		{ problem: { field: "amount", message: "Escribí un monto." } },
	);
	expect(movementBody({ ...movementForm, method: "cash", date: "" })).toEqual({
		problem: { field: "date", message: "Elegí la fecha." },
	});
});

test("a movement form points at the first field that is wrong", () => {
	expect(movementBody({ ...movementForm, amount: "" })).toEqual({
		problem: { field: "amount", message: "Escribí un monto." },
	});
	expect(movementBody({ ...movementForm, amount: "0" })).toEqual({
		problem: { field: "amount", message: "Tiene que ser mayor a 0." },
	});
	expect(movementBody({ ...movementForm, date: "" })).toEqual({
		problem: { field: "date", message: "Elegí la fecha." },
	});
	expect(movementBody({ ...movementForm, bankAccountId: "" })).toEqual({
		problem: { field: "bankAccountId", message: "Elegí la cuenta bancaria." },
	});
	expect(movementBody({ ...movementForm, operationNumber: "  " })).toEqual({
		problem: {
			field: "operationNumber",
			message: "Escribí el número de operación.",
		},
	});
});

test("a new client sends only her data, and only once she paid the seña", () => {
	const form = {
		name: " Agustina Paz ",
		phone: "11 5234 8890",
		tiktokUser: "@agus.paz22",
		paidDeposit: true,
	};
	expect(newClientBody(form)).toEqual({
		body: {
			name: "Agustina Paz",
			phone: "11 5234 8890",
			tiktokUser: "@agus.paz22",
		},
	});
	expect(newClientBody({ ...form, paidDeposit: false })).toEqual({
		problem: { field: "paidDeposit", message: "Marcá que pagó la seña." },
	});
	expect(newClientBody({ ...form, name: " " })).toEqual({
		problem: { field: "name", message: "Escribí el nombre." },
	});
	expect(newClientBody({ ...form, phone: "" })).toEqual({
		problem: { field: "phone", message: "Escribí el teléfono." },
	});
	expect(newClientBody({ ...form, tiktokUser: "" })).toEqual({
		problem: { field: "tiktokUser", message: "Escribí el usuario de TikTok." },
	});
});

test("the datos edit starts from what is saved, and clearing a field sends null", () => {
	const form = datosFormOf(client);
	expect(form).toEqual({
		cuit: "",
		ivaCondition: "",
		province: "",
		locality: "",
		postalCode: "",
		delivery: "",
		transportId: "",
		shippingDestination: "",
	});
	expect(datosBody(form)).toEqual({
		cuit: null,
		ivaCondition: null,
		province: null,
		locality: null,
		postalCode: null,
		delivery: null,
		transportId: null,
		shippingDestination: null,
	});
	const full = datosFormOf({
		...client,
		cuit: "27301234568",
		ivaCondition: "monotributista",
		locality: "Rosario",
	});
	expect(full.cuit).toBe("27-30123456-8");
	// Spaces around a value are trimmed; a field emptied again goes back to null.
	expect(
		datosBody({ ...full, locality: "  Villa María ", ivaCondition: "" }),
	).toMatchObject({
		cuit: "27-30123456-8",
		locality: "Villa María",
		ivaCondition: null,
	});
});

test("switching from envío to retira drops the transport and the destination", () => {
	const form = {
		...datosFormOf(client),
		delivery: "shipping",
		transportId: "t1",
		shippingDestination: "Sucursal Centro",
	};
	expect(datosBody(form)).toMatchObject({
		delivery: "shipping",
		transportId: "t1",
		shippingDestination: "Sucursal Centro",
	});
	expect(datosBody({ ...form, delivery: "pickup" })).toMatchObject({
		delivery: "pickup",
		transportId: null,
		shippingDestination: null,
	});
});

test("the DNI shows live, from the middle 8 of a complete CUIL/CUIT only", () => {
	expect(liveDni("27-30123456-8")).toBe("30.123.456");
	expect(liveDni("27301234568")).toBe("30.123.456");
	expect(liveDni("27-3012345")).toBeNull();
	expect(liveDni("")).toBeNull();
});

test("the header edit sends name, phone and TikTok, and points at the first one missing", () => {
	const form = identityFormOf(client);
	expect(form).toEqual({
		name: "Martina Quiroga",
		phone: "+54 9 11 5234-8890",
		tiktokUser: "marti.quiroga",
	});
	expect(
		identityBody({ ...form, name: " Marti Q ", tiktokUser: "@marti" }),
	).toEqual({
		body: {
			name: "Marti Q",
			phone: "+54 9 11 5234-8890",
			tiktokUser: "@marti",
		},
	});
	expect(identityBody({ ...form, name: " " })).toEqual({
		problem: { field: "name", message: "Escribí el nombre." },
	});
	expect(identityBody({ ...form, phone: "" })).toEqual({
		problem: { field: "phone", message: "Escribí el teléfono." },
	});
	expect(identityBody({ ...form, tiktokUser: "" })).toEqual({
		problem: { field: "tiktokUser", message: "Escribí el usuario de TikTok." },
	});
});

test("a movement reads as Seña, Pago or Devolución with its state", () => {
	const base = {
		id: "m",
		amount: 30000,
		method: "transfer" as const,
		bankAccountAlias: "kation.ventas",
		operationNumber: "0048213377",
		date: "2026-12-09",
		voidedAt: null,
		voidReason: null,
	};
	expect(
		movementView({ ...base, kind: "deposit", status: "credited" }),
	).toMatchObject({
		title: "Seña",
		tag: { label: "Acreditado", tone: "credited" },
		sign: "+",
		live: true,
		detail: "09/12 · Transferencia · kation.ventas · op. 0048213377",
	});
	expect(
		movementView({ ...base, kind: "payment", status: "pending" }),
	).toMatchObject({
		title: "Pago",
		tag: { label: "Por acreditar", tone: "pending" },
		sign: "+",
	});
	expect(
		movementView({ ...base, kind: "refund", status: "credited" }),
	).toMatchObject({
		title: "Devolución",
		tag: { label: "Acreditado", tone: "credited" },
		sign: "−",
		live: true,
	});
	// Cash shows the method and nothing about an account.
	expect(
		movementView({
			...base,
			kind: "payment",
			status: "credited",
			method: "cash",
			bankAccountAlias: null,
			operationNumber: null,
		}),
	).toMatchObject({
		title: "Pago",
		tag: { label: "Acreditado", tone: "credited" },
		detail: "09/12 · Efectivo",
	});
	expect(
		movementView({
			...base,
			kind: "payment",
			status: "pending",
			voidedAt: "2026-12-09T10:00:00Z",
			voidReason: "cargué mal el monto",
		}),
	).toMatchObject({
		tag: { label: "Anulado", tone: "void" },
		live: false,
		why: "Motivo: cargué mal el monto",
	});
});

test("a rejected request is pinned to its field, or to the form", () => {
	const fields = ["name", "phone", "operationNumber"] as const;
	const fallback = "No pudimos guardar. Probá de nuevo.";
	expect(
		fieldError(
			400,
			{ error: "Escribilo sin el 0 ni el 15", field: "phone" },
			fallback,
			fields,
		),
	).toEqual({ field: "phone", message: "Escribilo sin el 0 ni el 15" });
	expect(
		fieldError(
			409,
			{
				error: "Ese número de operación ya está cargado (a @cami_ferr)",
				field: "operationNumber",
			},
			fallback,
			fields,
		),
	).toEqual({
		field: "operationNumber",
		message: "Ese número de operación ya está cargado (a @cami_ferr)",
	});
	expect(
		fieldError(400, { error: "No hay nada para cambiar." }, fallback, fields),
	).toEqual({ field: "form", message: "No hay nada para cambiar." });
	expect(
		fieldError(400, { error: "x", field: "other" }, fallback, fields),
	).toEqual({ field: "form", message: "x" });
	expect(
		fieldError(500, { error: "boom", field: "phone" }, fallback, fields),
	).toEqual({ field: "form", message: fallback });
});

const mv = (over: Partial<Movement>): Movement => ({
	id: "m",
	kind: "payment",
	amount: 1000,
	method: "transfer",
	bankAccountAlias: "kation.ventas",
	operationNumber: "77",
	date: "2026-12-10",
	status: "credited",
	voidedAt: null,
	voidReason: null,
	...over,
});

test("each movement gets a colored circle by type, as in the F frames", () => {
	const circle = (m: Partial<Movement>) => movementView(mv(m)).circle;
	expect(circle({ kind: "payment" })).toEqual({ tone: "in", icon: "in" });
	expect(circle({ kind: "deposit" })).toEqual({ tone: "in", icon: "in" });
	expect(circle({ kind: "refund" })).toEqual({ tone: "ref", icon: "out" });
	expect(circle({ status: "pending" })).toEqual({ tone: "pend", icon: "in" });
	// Cash shows the banknote whatever the direction.
	expect(
		circle({ method: "cash", bankAccountAlias: null, operationNumber: null }),
	).toEqual({ tone: "in", icon: "cash" });
	expect(
		circle({
			status: "pending",
			voidedAt: "2026-12-10T10:00:00Z",
			voidReason: "x",
		}),
	).toEqual({ tone: "void", icon: "void" });
});

test("a movement line reads method, then date and account", () => {
	expect(movementView(mv({}))).toMatchObject({
		method: "Transferencia",
		account: "10/12 · kation.ventas · op. 77",
	});
	expect(
		movementView(
			mv({ method: "cash", bankAccountAlias: null, operationNumber: null }),
		),
	).toMatchObject({ method: "Efectivo", account: "10/12 · sin cuenta" });
});

test("movements split into the ones por acreditar and the historial, order kept", () => {
	const a = mv({ id: "a", status: "pending" });
	const b = mv({ id: "b" });
	const c = mv({ id: "c", status: "pending" });
	// A voided pending one is history, not por acreditar.
	const d = mv({
		id: "d",
		status: "pending",
		voidedAt: "2026-12-10T10:00:00Z",
	});
	const e = mv({ id: "e", kind: "refund" });
	const r = splitMovements([a, b, c, d, e]);
	expect(r.pending.map((m) => m.id)).toEqual(["a", "c"]);
	expect(r.history.map((m) => m.id)).toEqual(["b", "d", "e"]);
	expect(splitMovements([])).toEqual({ pending: [], history: [] });
});
