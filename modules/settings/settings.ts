import { asc, eq, sql } from "drizzle-orm";
import { db } from "../../shared/db/client";
import {
	bankAccounts,
	settings,
	transportKey,
	transports,
} from "../../shared/db/schema";

export class SettingsError extends Error {
	constructor(
		readonly status: 400 | 404 | 409,
		message: string,
		// Input the message is about, so the screen can mark it.
		readonly field?: string,
	) {
		super(message);
	}
}

// Amounts

export type Amounts = {
	minimumOrder?: number;
	freeShippingFrom?: number;
	deposit?: number;
};

// An amount nobody has set is null; the row itself may not exist yet.
export async function getSettings() {
	const [row] = await db
		.select({
			minimumOrder: settings.minimumOrder,
			freeShippingFrom: settings.freeShippingFrom,
			deposit: settings.deposit,
		})
		.from(settings);
	return row ?? { minimumOrder: null, freeShippingFrom: null, deposit: null };
}

// Amounts are already validated by the route (whole pesos above 0).
export async function updateSettings(amounts: Amounts) {
	if (Object.keys(amounts).length === 0)
		throw new SettingsError(400, "No hay nada para cambiar.");
	// Creates the row on the first amount; the others stay as they were.
	await db
		.insert(settings)
		.values(amounts)
		.onConflictDoUpdate({ target: settings.id, set: amounts });
	return getSettings();
}

// Bank accounts

export const listBankAccounts = () =>
	db
		.select()
		.from(bankAccounts)
		.orderBy(asc(bankAccounts.createdAt), asc(bankAccounts.alias));

const ALIAS_HELP =
	"Un alias tiene de 6 a 20 caracteres: letras, números, puntos o guiones.";

// Spaces are dropped and an alias is lowercase; a CBU is only digits.
function normalizeKey(raw: string) {
	const key = raw.replace(/\s+/g, "");
	if (!key) throw new SettingsError(400, "Escribí el alias o el CBU.", "alias");
	if (/^[0-9]+$/.test(key)) {
		if (key.length !== 22)
			throw new SettingsError(
				400,
				`Un CBU tiene 22 números; este tiene ${key.length}. Revisalo.`,
				"alias",
			);
		return key;
	}
	if (!/^[a-z0-9.-]{6,20}$/i.test(key))
		throw new SettingsError(400, ALIAS_HELP, "alias");
	return key.toLowerCase();
}

export async function createBankAccount(rawAlias: string, rawHolder: string) {
	const alias = normalizeKey(rawAlias);
	const holder = rawHolder.trim();
	if (!holder)
		throw new SettingsError(400, "Escribí el nombre del titular.", "holder");
	const [row] = await db
		.insert(bankAccounts)
		.values({ alias, holder })
		.onConflictDoNothing()
		.returning();
	if (!row)
		throw new SettingsError(
			409,
			"Ya hay una cuenta con ese alias o CBU.",
			"alias",
		);
	return row;
}

// Postgres unique violation on the one-active index, however the driver wraps it.
function activeClash(e: unknown) {
	for (let x = e as { code?: string; cause?: unknown } | undefined; x; ) {
		if (
			x.code === "23505" &&
			(x as { constraint_name?: string }).constraint_name ===
				"bank_accounts_one_active"
		)
			return true;
		x = x.cause as typeof x;
	}
	return false;
}

// One transaction: the old active account is switched off before the new one
// is switched on, so the one-active index never sees two. Two people switching
// at once: the database lets one win, the other is told to try again.
export const activateBankAccount = (id: string) =>
	activate(id).catch((e) => {
		if (activeClash(e))
			throw new SettingsError(
				409,
				"La cuenta activa cambió al mismo tiempo. Probá de nuevo.",
			);
		throw e;
	});

const activate = (id: string) =>
	db.transaction(async (tx) => {
		await tx
			.update(bankAccounts)
			.set({ active: false })
			.where(eq(bankAccounts.active, true));
		const [row] = await tx
			.update(bankAccounts)
			.set({ active: true })
			.where(eq(bankAccounts.id, id))
			.returning();
		if (!row) throw new SettingsError(404, "No encontramos la cuenta.");
		return row;
	});

// Transports

export const listTransports = () =>
	db.select().from(transports).orderBy(asc(transports.name));

export async function createTransport(raw: string) {
	const name = raw.trim().replace(/\s+/g, " ");
	if (!name) throw new SettingsError(400, "Escribí el nombre del transporte.");
	const [row] = await db
		.insert(transports)
		.values({ name })
		.onConflictDoNothing()
		.returning();
	if (row) return row;
	const [existing] = await db
		.select({ name: transports.name })
		.from(transports)
		.where(
			sql`${transportKey(transports.name)} = ${transportKey(sql`${name}`)}`,
		);
	throw new SettingsError(
		409,
		`Ya hay un transporte llamado “${existing?.name ?? name}”.`,
	);
}
