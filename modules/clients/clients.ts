import { and, asc, desc, eq, getTableColumns, inArray, sql } from "drizzle-orm";
import { db } from "../../shared/db/client";
import {
	bankAccounts,
	clients,
	moneyMovements as mm,
	transports,
} from "../../shared/db/schema";
import { IVA_CONDITIONS, PROVINCES } from "./catalog";
import {
	type ClientData,
	ClientsError,
	dniOf,
	missingFields,
	normalizeCuit,
	normalizeName,
	normalizePhone,
	normalizePostalCode,
	normalizeTiktok,
	pesos,
} from "./rules";

export { ClientsError } from "./rules";

type Db = Pick<typeof db, "select">;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export const options = () => ({
	ivaConditions: IVA_CONDITIONS,
	provinces: PROVINCES,
});

// Balance

// What a client has bought. There are no orders yet: when they exist, their
// lines add up here and nowhere else.
const PURCHASED = sql<number>`0`;

const liveCharge = sql`${mm.voidedAt} is null and ${mm.kind} in ('deposit', 'payment')`;
// float8: sums of int amounts can pass the int range; exact below 2^53.
const sums = {
	credited: sql<number>`coalesce(sum(${mm.amount}) filter (where ${liveCharge} and ${mm.status} = 'credited'), 0)::float8`,
	pending: sql<number>`coalesce(sum(${mm.amount}) filter (where ${liveCharge} and ${mm.status} = 'pending'), 0)::float8`,
	refunded: sql<number>`coalesce(sum(${mm.amount}) filter (where ${mm.voidedAt} is null and ${mm.kind} = 'refund'), 0)::float8`,
	// "Seña por cargar" is computed: no live deposit.
	hasDeposit: sql<boolean>`coalesce(bool_or(${mm.kind} = 'deposit' and ${mm.voidedAt} is null), false)`,
};

// Computed on every read, never stored. Positive balance: she owes; negative:
// she has money in her favor.
function clientRows(exec: Db, clientId?: string) {
	return exec
		.select({
			...getTableColumns(clients),
			purchased: PURCHASED,
			...sums,
		})
		.from(clients)
		.leftJoin(mm, eq(mm.clientId, clients.id))
		.where(clientId ? eq(clients.id, clientId) : undefined)
		.groupBy(clients.id);
}

type Row = Awaited<ReturnType<typeof clientRows>>[number];

function view(r: Row) {
	const { purchased, credited, refunded, pending, hasDeposit, ...client } = r;
	const balance = purchased - credited + refunded;
	return {
		...client,
		dni: dniOf(r.cuit),
		missing: missingFields(r as ClientData),
		balance,
		inFavor: Math.max(0, -balance),
		pending,
		depositPending: !hasDeposit,
	};
}

// List

const plain = (s: string) =>
	s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export const FILTERS = ["all", "owes", "in_favor", "incomplete"] as const;
export type Filter = (typeof FILTERS)[number];

// shortcut: search and filters run in memory over every client; move them to
// SQL when the list is too long to load whole.
export async function listClients(search: string, filter: Filter) {
	const q = plain(search.trim());
	const digits = /^[\d\s().+-]+$/.test(q) ? q.replace(/\D/g, "") : "";
	const user = q.replace(/^@/, "");
	return (await clientRows(db))
		.map(view)
		.filter(
			(c) =>
				(!q ||
					plain(c.name).includes(q) ||
					(digits !== "" && c.phone.includes(digits)) ||
					c.tiktokUser.startsWith(user)) &&
				(filter === "all" ||
					(filter === "owes" && c.balance > 0) ||
					(filter === "in_favor" && c.balance < 0) ||
					(filter === "incomplete" && c.missing.length > 0)),
		)
		.sort((a, b) => plain(a.name).localeCompare(plain(b.name), "es"));
}

export async function getClient(id: string) {
	const [row] = await clientRows(db, id);
	if (!row) throw new ClientsError(404, "No encontramos la clienta.");
	const movements = await db
		.select({ ...getTableColumns(mm), bankAccountAlias: bankAccounts.alias })
		.from(mm)
		.leftJoin(bankAccounts, eq(bankAccounts.id, mm.bankAccountId))
		.where(eq(mm.clientId, id))
		.orderBy(desc(mm.createdAt), desc(mm.id));
	return { ...view(row), movements };
}

// Unique violations

// Postgres constraint behind an error, however the driver wraps it.
function constraintOf(e: unknown) {
	for (
		let x = e as { constraint_name?: string; cause?: unknown } | undefined;
		x;
	) {
		if (x.constraint_name) return x.constraint_name;
		x = x.cause as typeof x;
	}
}

async function owner(
	column: typeof clients.phone | typeof clients.tiktokUser,
	value: string,
) {
	const [row] = await db
		.select({ name: clients.name })
		.from(clients)
		.where(eq(column, value));
	return row?.name ?? "otra clienta";
}

// Turns a clash with someone else's data into a message naming who has it.
async function clash(
	e: unknown,
	data: { phone?: string; tiktokUser?: string; operationNumber?: string },
): Promise<never> {
	const c = constraintOf(e);
	if (c === "clients_phone_unique" && data.phone)
		throw new ClientsError(
			409,
			`Ese teléfono ya está cargado (a ${await owner(clients.phone, data.phone)})`,
			"phone",
		);
	if (c === "clients_tiktok_user_unique" && data.tiktokUser)
		throw new ClientsError(
			409,
			`Ese usuario de TikTok ya está cargado (a ${await owner(clients.tiktokUser, data.tiktokUser)})`,
			"tiktokUser",
		);
	if (c === "money_movements_operation_unique" && data.operationNumber) {
		const [row] = await db
			.select({ tiktokUser: clients.tiktokUser })
			.from(mm)
			.innerJoin(clients, eq(clients.id, mm.clientId))
			.where(
				and(
					sql`lower(${mm.operationNumber}) = lower(${data.operationNumber})`,
					sql`${mm.voidedAt} is null`,
				),
			);
		throw new ClientsError(
			409,
			`Ese número de operación ya está cargado (a @${row?.tiktokUser ?? "otra clienta"})`,
			"operationNumber",
		);
	}
	throw e;
}

// Money movements

// Cash carries no account and no operation number (S51).
export type MovementInput = {
	amount: number;
	date?: string;
} & (
	| { method: "transfer"; bankAccountId: string; operationNumber: string }
	| { method: "cash" }
);

const numberOf = (m: MovementInput) => ({
	operationNumber: m.method === "transfer" ? m.operationNumber : undefined,
});

// Any existing account will do: the active one is only the screen's default.
async function insertMovement(
	tx: Tx,
	kind: "deposit" | "payment" | "refund",
	clientId: string,
	m: MovementInput,
) {
	if (m.method === "transfer") {
		const [bank] = await tx
			.select({ id: bankAccounts.id })
			.from(bankAccounts)
			.where(eq(bankAccounts.id, m.bankAccountId));
		if (!bank)
			throw new ClientsError(
				400,
				"No encontramos la cuenta bancaria.",
				"bankAccountId",
			);
	}
	const [row] = await tx
		.insert(mm)
		.values({
			kind,
			clientId,
			amount: m.amount,
			method: m.method,
			...(m.method === "transfer"
				? { bankAccountId: m.bankAccountId, operationNumber: m.operationNumber }
				: {}),
			// A refund is done the moment it is registered, and so is cash.
			status: kind === "refund" || m.method === "cash" ? "credited" : "pending",
			...(m.date ? { date: m.date } : {}),
		})
		.returning();
	return row;
}

// Locks the client row: refunds and voids of one client go one at a time.
async function lockClient(tx: Tx, id: string) {
	const [row] = await tx
		.select({ id: clients.id })
		.from(clients)
		.where(eq(clients.id, id))
		.for("update");
	if (!row) throw new ClientsError(404, "No encontramos la clienta.");
}

// shortcut: a retry after a lost response can still duplicate a cash payment
// (no operation number to dedupe on); the fix would be an idempotency key.
// A seña is a payment that can be loaded once: a second live one is refused.
export async function registerPayment(
	clientId: string,
	m: MovementInput,
	kind: "deposit" | "payment" = "payment",
) {
	try {
		return await db.transaction(async (tx) => {
			await lockClient(tx, clientId);
			if (kind === "deposit") {
				const [row] = await clientRows(tx, clientId);
				if (row.hasDeposit)
					throw new ClientsError(409, "Esta clienta ya tiene la seña cargada.");
			}
			return insertMovement(tx, kind, clientId, m);
		});
	} catch (e) {
		return clash(e, numberOf(m));
	}
}

export async function registerRefund(clientId: string, m: MovementInput) {
	try {
		return await db.transaction(async (tx) => {
			await lockClient(tx, clientId);
			const [row] = await clientRows(tx, clientId);
			const { inFavor } = view(row);
			if (m.amount > inFavor)
				throw new ClientsError(
					409,
					`La devolución no puede superar el saldo a favor (${pesos(inFavor)}).`,
					"amount",
				);
			return insertMovement(tx, "refund", clientId, m);
		});
	} catch (e) {
		return clash(e, numberOf(m));
	}
}

export async function voidMovement(id: string, reason: string) {
	return db.transaction(async (tx) => {
		const [m] = await tx
			.select({ clientId: mm.clientId })
			.from(mm)
			.where(eq(mm.id, id));
		if (!m) throw new ClientsError(404, "No encontramos el movimiento.");
		await lockClient(tx, m.clientId);
		const [row] = await tx
			.update(mm)
			.set({ voidedAt: sql`now()`, voidReason: reason })
			.where(and(eq(mm.id, id), sql`${mm.voidedAt} is null`))
			.returning();
		if (!row) throw new ClientsError(409, "Ese movimiento ya está anulado.");
		return row;
	});
}

export async function creditMovement(id: string) {
	const [row] = await db
		.update(mm)
		.set({ status: "credited" })
		.where(
			and(eq(mm.id, id), eq(mm.status, "pending"), sql`${mm.voidedAt} is null`),
		)
		.returning();
	if (row) return row;
	const [m] = await db.select().from(mm).where(eq(mm.id, id));
	if (!m) throw new ClientsError(404, "No encontramos el pago.");
	throw new ClientsError(
		409,
		m.voidedAt ? "Ese pago está anulado." : "Ese pago ya está acreditado.",
	);
}

// Pagos por acreditar: oldest first.
export const listPendingPayments = () =>
	db
		.select({
			id: mm.id,
			kind: mm.kind,
			clientId: clients.id,
			clientName: clients.name,
			tiktokUser: clients.tiktokUser,
			amount: mm.amount,
			bankAccountAlias: bankAccounts.alias,
			operationNumber: mm.operationNumber,
			date: mm.date,
		})
		.from(mm)
		.innerJoin(clients, eq(clients.id, mm.clientId))
		.innerJoin(bankAccounts, eq(bankAccounts.id, mm.bankAccountId))
		.where(
			and(
				eq(mm.status, "pending"),
				sql`${mm.voidedAt} is null`,
				inArray(mm.kind, ["deposit", "payment"]),
			),
		)
		.orderBy(asc(mm.date), asc(mm.createdAt));

// Señas por cargar: clients with no live deposit, oldest first.
export const listPendingDeposits = () =>
	db
		.select({
			id: clients.id,
			name: clients.name,
			tiktokUser: clients.tiktokUser,
		})
		.from(clients)
		.where(
			sql`not exists (select 1 from ${mm} where ${mm.clientId} = ${clients.id} and ${mm.kind} = 'deposit' and ${mm.voidedAt} is null)`,
		)
		.orderBy(asc(clients.createdAt), asc(clients.id));

// Clients

// Her seña is loaded later, as a payment (S52).
export async function createClient(input: {
	name: string;
	phone: string;
	tiktokUser: string;
}) {
	const name = normalizeName(input.name);
	const phone = normalizePhone(input.phone);
	const tiktokUser = normalizeTiktok(input.tiktokUser);
	let id: string;
	try {
		[{ id }] = await db
			.insert(clients)
			.values({ name, phone, tiktokUser })
			.returning({ id: clients.id });
	} catch (e) {
		return clash(e, { phone, tiktokUser });
	}
	return getClient(id);
}

export type ClientPatch = Partial<{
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
}>;

const text = (v: string | null, field: string) => {
	const t = v?.trim().replace(/\s+/g, " ");
	if (v !== null && !t)
		throw new ClientsError(400, "Escribí un valor o dejalo vacío.", field);
	return t ?? null;
};

export async function updateClient(id: string, p: ClientPatch) {
	if (Object.keys(p).length === 0)
		throw new ClientsError(400, "No hay nada para cambiar.");
	const set: Record<string, unknown> = {};
	if (p.name !== undefined) set.name = normalizeName(p.name);
	if (p.phone !== undefined) set.phone = normalizePhone(p.phone);
	if (p.tiktokUser !== undefined)
		set.tiktokUser = normalizeTiktok(p.tiktokUser);
	// An empty text clears the field, like null.
	const blank = (v: string | null) =>
		v === null || v.trim() === "" ? null : v;
	if (p.cuit !== undefined)
		set.cuit = blank(p.cuit) && normalizeCuit(p.cuit as string);
	if (p.postalCode !== undefined)
		set.postalCode =
			blank(p.postalCode) && normalizePostalCode(p.postalCode as string);
	if (p.locality !== undefined)
		set.locality = text(blank(p.locality), "locality");
	if (p.shippingDestination !== undefined)
		set.shippingDestination = text(
			blank(p.shippingDestination),
			"shippingDestination",
		);
	for (const k of [
		"ivaCondition",
		"province",
		"delivery",
		"transportId",
	] as const)
		if (p[k] !== undefined) set[k] = p[k];

	try {
		await db.transaction(async (tx) => {
			const [cur] = await tx
				.select()
				.from(clients)
				.where(eq(clients.id, id))
				.for("update");
			if (!cur) throw new ClientsError(404, "No encontramos la clienta.");
			const next = { ...cur, ...set } as typeof cur;
			if (next.delivery !== "shipping") {
				const given =
					(set.transportId ?? null) !== null ||
					(set.shippingDestination ?? null) !== null;
				if (given)
					throw new ClientsError(
						400,
						"El transporte y el destino son solo para envíos.",
						set.transportId ? "transportId" : "shippingDestination",
					);
				// Leaving shipping drops its data.
				set.transportId = null;
				set.shippingDestination = null;
			}
			if (set.transportId) {
				const [t] = await tx
					.select({ id: transports.id })
					.from(transports)
					.where(eq(transports.id, set.transportId as string));
				if (!t)
					throw new ClientsError(
						400,
						"No encontramos el transporte.",
						"transportId",
					);
			}
			await tx.update(clients).set(set).where(eq(clients.id, id));
		});
	} catch (e) {
		return clash(e, set as { phone?: string; tiktokUser?: string });
	}
	return getClient(id);
}
