// What the Clientas screens know: shapes of the API answers and the pure rules
// that turn them into text, and forms into requests.
import { type Account, dotted, parsePrice, requestError } from "./settings";

export type Client = {
	id: string;
	name: string;
	phone: string;
	tiktokUser: string;
	cuit: string | null;
	ivaCondition: string | null;
	province: string | null;
	locality: string | null;
	postalCode: string | null;
	delivery: string | null;
	transportId: string | null;
	shippingDestination: string | null;
	dni: string | null;
	// Keys of the fields still to load (the alta is "por completar" while any).
	missing: string[];
	// Positive: she owes. Negative: she has money in her favor.
	balance: number;
	inFavor: number;
	// Payments loaded but not yet credited; they do not move the balance.
	pending: number;
	// No live seña loaded yet (computed by the server).
	depositPending: boolean;
};

export type Method = "transfer" | "cash";

export type Movement = {
	id: string;
	kind: "deposit" | "payment" | "refund";
	amount: number;
	method: Method;
	// Cash has neither.
	bankAccountAlias: string | null;
	operationNumber: string | null;
	date: string;
	status: "pending" | "credited";
	voidedAt: string | null;
	voidReason: string | null;
};

export type ClientDetail = Client & { movements: Movement[] };

export type Options = {
	ivaConditions: { value: string; label: string }[];
	provinces: string[];
};

export type PendingPayment = {
	id: string;
	kind: "deposit" | "payment";
	clientId: string;
	clientName: string;
	tiktokUser: string;
	amount: number;
	bankAccountAlias: string;
	operationNumber: string;
	date: string;
};

export type PendingDeposit = { id: string; name: string; tiktokUser: string };

export const METHODS = [
	{ value: "transfer", label: "Transferencia" },
	{ value: "cash", label: "Efectivo" },
] as const;

export const FILTERS = [
	{ value: "all", label: "Todas" },
	{ value: "owes", label: "Deben" },
	{ value: "in_favor", label: "A favor" },
	{ value: "incomplete", label: "Alta por completar" },
] as const;
export type Filter = (typeof FILTERS)[number]["value"];

export const NO_ACCOUNT_HINT =
	"No hay cuenta activa: elegí una o activala en Ajustes";

// 549 + 10 digits → "+54 9 11 5234-8890". shortcut: the area code is taken as
// 2 digits for 11 and 3 for the rest; a 4-digit one (2966) reads off by one
// digit. Use an area-code table if that matters.
export function formatPhone(phone: string) {
	const d = phone.slice(3);
	const area = d.startsWith("11") ? 2 : 3;
	const rest = d.slice(area);
	const cut = rest.length - 4;
	return `+54 9 ${d.slice(0, area)} ${rest.slice(0, cut)}-${rest.slice(cut)}`;
}

export const formatCuit = (c: string) =>
	`${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}`;
export const formatDni = dotted;

export const initialOf = (name: string) =>
	name.trim().charAt(0).toLocaleUpperCase("es");

export function balanceView(balance: number) {
	if (balance > 0)
		return { label: "Debe", amount: balance, tone: "owes" } as const;
	if (balance < 0)
		return { label: "A favor", amount: -balance, tone: "favor" } as const;
	return { label: "Al día", amount: 0, tone: "even" } as const;
}

// Names of the fields as the ficha shows them.
export const LABELS: Record<string, string> = {
	cuit: "CUIL/CUIT",
	ivaCondition: "Condición IVA",
	province: "Provincia",
	locality: "Localidad",
	postalCode: "Código postal",
	delivery: "Retira o envío",
	transportId: "Transporte",
	shippingDestination: "Sucursal o domicilio",
};
type Row = {
	key: string;
	label: string;
	value: string | null;
	note?: string;
	missing: boolean;
};

export function dataRows(
	c: Client,
	options: Options,
	transports: { id: string; name: string }[],
): Row[] {
	const row = (key: keyof Client, label: string, value: string | null) => ({
		key,
		label,
		value: c.missing.includes(key) ? null : value,
		missing: c.missing.includes(key),
	});
	const rows: Row[] = [
		{ key: "name", label: "Nombre", value: c.name, missing: false },
		{
			key: "phone",
			label: "Teléfono",
			value: formatPhone(c.phone),
			missing: false,
		},
		{
			key: "tiktokUser",
			label: "TikTok",
			value: `@${c.tiktokUser}`,
			missing: false,
		},
		{
			...row("cuit", LABELS.cuit, c.cuit && formatCuit(c.cuit)),
			note: c.dni ? `DNI ${formatDni(c.dni)}` : "El DNI se calcula solo",
		},
		row(
			"ivaCondition",
			LABELS.ivaCondition,
			options.ivaConditions.find((i) => i.value === c.ivaCondition)?.label ??
				null,
		),
		row("province", LABELS.province, c.province),
		row("locality", LABELS.locality, c.locality),
		row("postalCode", LABELS.postalCode, c.postalCode),
		row(
			"delivery",
			LABELS.delivery,
			c.delivery === "shipping" ? "Envío" : "Retira en local",
		),
	];
	if (c.delivery === "shipping")
		rows.push(
			row(
				"transportId",
				LABELS.transportId,
				transports.find((t) => t.id === c.transportId)?.name ?? null,
			),
			row(
				"shippingDestination",
				LABELS.shippingDestination,
				c.shippingDestination,
			),
		);
	return rows;
}

// The default account of a payment: the active one; none leaves it to choose.
export const defaultAccountId = (accounts: Account[]) =>
	accounts.find((a) => a.active)?.id ?? "";

// The date field takes local calendar days, as the people using it live them.
export function todayISO(now = new Date()) {
	const p = (n: number) => String(n).padStart(2, "0");
	return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export const formatDay = (iso: string) =>
	`${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

// Forms

export type Problem = { field: string; message: string };

export type MovementForm = {
	method: Method;
	amount: string;
	date: string;
	bankAccountId: string;
	operationNumber: string;
};

// Cash carries no account and no operation number.
export type MovementBody = { amount: number; date: string } & (
	| { method: "cash" }
	| {
			method: "transfer";
			bankAccountId: string;
			operationNumber: string;
	  }
);

// A required amount: the optional-price rules, but empty is an error.
function parseMoney(text: string) {
	const r = parsePrice(text);
	if ("error" in r) return r;
	return r.price === null
		? { error: "Escribí un monto." }
		: { amount: r.price };
}

// Checks in the order the fields appear; the server checks again.
export function movementBody(
	f: MovementForm,
): { body: MovementBody } | { problem: Problem } {
	const amount = parseMoney(f.amount);
	if ("error" in amount)
		return { problem: { field: "amount", message: amount.error } };
	if (!f.date)
		return { problem: { field: "date", message: "Elegí la fecha." } };
	if (f.method === "cash")
		return { body: { method: "cash", amount: amount.amount, date: f.date } };
	if (!f.bankAccountId)
		return {
			problem: { field: "bankAccountId", message: "Elegí la cuenta bancaria." },
		};
	const operationNumber = f.operationNumber.trim();
	if (!operationNumber)
		return {
			problem: {
				field: "operationNumber",
				message: "Escribí el número de operación.",
			},
		};
	return {
		body: {
			method: "transfer",
			amount: amount.amount,
			date: f.date,
			bankAccountId: f.bankAccountId,
			operationNumber,
		},
	};
}

type NewClientBody = { name: string; phone: string; tiktokUser: string };

// "Pagó la seña" only lets her be created; it is not stored (S52).
export type NewClientForm = NewClientBody & { paidDeposit: boolean };

export function newClientBody(
	f: NewClientForm,
): { body: NewClientBody } | { problem: Problem } {
	const name = f.name.trim();
	if (!name)
		return { problem: { field: "name", message: "Escribí el nombre." } };
	if (!f.phone.trim())
		return { problem: { field: "phone", message: "Escribí el teléfono." } };
	if (!f.tiktokUser.trim())
		return {
			problem: {
				field: "tiktokUser",
				message: "Escribí el usuario de TikTok.",
			},
		};
	if (!f.paidDeposit)
		return {
			problem: { field: "paidDeposit", message: "Marcá que pagó la seña." },
		};
	return {
		body: {
			name,
			phone: f.phone.trim(),
			tiktokUser: f.tiktokUser.trim(),
		},
	};
}

// Datos are edited in place in the card (S55), the header's name, phone and
// TikTok in place in the header: two forms, two bodies.
export type DatosForm = {
	cuit: string;
	ivaCondition: string;
	province: string;
	locality: string;
	postalCode: string;
	delivery: string;
	transportId: string;
	shippingDestination: string;
};

export const datosFormOf = (c: Client): DatosForm => ({
	cuit: c.cuit ? formatCuit(c.cuit) : "",
	ivaCondition: c.ivaCondition ?? "",
	province: c.province ?? "",
	locality: c.locality ?? "",
	postalCode: c.postalCode ?? "",
	delivery: c.delivery ?? "",
	transportId: c.transportId ?? "",
	shippingDestination: c.shippingDestination ?? "",
});

const orNull = (v: string) => v.trim() || null;

export function datosBody(
	f: DatosForm,
): Record<keyof DatosForm, string | null> {
	const shipping = f.delivery === "shipping";
	return {
		cuit: orNull(f.cuit),
		ivaCondition: orNull(f.ivaCondition),
		province: orNull(f.province),
		locality: orNull(f.locality),
		postalCode: orNull(f.postalCode),
		delivery: orNull(f.delivery),
		// Only a shipment has a carrier and a destination.
		transportId: shipping ? orNull(f.transportId) : null,
		shippingDestination: shipping ? orNull(f.shippingDestination) : null,
	};
}

// The DNI is the middle 8 digits of a complete CUIL/CUIT; the server checks the
// control digit when it saves.
export function liveDni(cuit: string) {
	const digits = cuit.replace(/\D/g, "");
	return digits.length === 11 ? formatDni(digits.slice(2, 10)) : null;
}

export type IdentityForm = { name: string; phone: string; tiktokUser: string };

export const identityFormOf = (c: Client): IdentityForm => ({
	name: c.name,
	phone: formatPhone(c.phone),
	tiktokUser: c.tiktokUser,
});

export function identityBody(
	f: IdentityForm,
): { body: IdentityForm } | { problem: Problem } {
	const name = f.name.trim();
	if (!name)
		return { problem: { field: "name", message: "Escribí el nombre." } };
	if (!f.phone.trim())
		return { problem: { field: "phone", message: "Escribí el teléfono." } };
	if (!f.tiktokUser.trim())
		return {
			problem: {
				field: "tiktokUser",
				message: "Escribí el usuario de TikTok.",
			},
		};
	return {
		body: {
			name,
			phone: f.phone.trim(),
			tiktokUser: f.tiktokUser.trim(),
		},
	};
}

// A failure goes under the field the server names, else under the form.
export function fieldError(
	status: number,
	data: { error?: string; field?: string },
	fallback: string,
	fields: readonly string[],
): Problem {
	const message = requestError(status, data, fallback);
	const known =
		(status === 400 || status === 409) &&
		data.field !== undefined &&
		fields.includes(data.field);
	return { field: known ? (data.field as string) : "form", message };
}

// Cuenta

// The ficha reads a movement as F draws it: a colored circle by type, the kind,
// the method, then date and account, and its state as a tag.
export function movementView(m: Movement) {
	const voided = m.voidedAt !== null;
	const title = { deposit: "Seña", payment: "Pago", refund: "Devolución" }[
		m.kind
	];
	let tag: { label: string; tone: "void" | "credited" | "pending" };
	if (voided) tag = { label: "Anulado", tone: "void" };
	else if (m.status === "credited")
		tag = { label: "Acreditado", tone: "credited" };
	else tag = { label: "Por acreditar", tone: "pending" };
	const tone = voided
		? "void"
		: m.status === "pending"
			? "pend"
			: m.kind === "refund"
				? "ref"
				: "in";
	const icon = voided
		? "void"
		: m.method === "cash"
			? "cash"
			: m.kind === "refund"
				? "out"
				: "in";
	const day = formatDay(m.date);
	const method = m.method === "cash" ? "Efectivo" : "Transferencia";
	const account =
		m.method === "cash"
			? `${day} · sin cuenta`
			: `${day} · ${m.bankAccountAlias} · op. ${m.operationNumber}`;
	return {
		title,
		tag,
		circle: { tone, icon } as const,
		method,
		account,
		// Money in is +, a refund is − (as F shows it).
		sign: m.kind === "refund" ? "−" : "+",
		live: !voided,
		detail: `${day} · ${method}${m.method === "cash" ? "" : ` · ${m.bankAccountAlias} · op. ${m.operationNumber}`}`,
		why: voided ? `Motivo: ${m.voidReason}` : undefined,
	};
}

// "Por acreditar" is the live pending ones; everything else is historial.
export function splitMovements(movements: Movement[]) {
	const isPending = (m: Movement) =>
		m.voidedAt === null && m.status === "pending";
	return {
		pending: movements.filter(isPending),
		history: movements.filter((m) => !isPending(m)),
	};
}
