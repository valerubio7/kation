import { type SQLWrapper, sql } from "drizzle-orm";
import {
	boolean,
	check,
	date,
	foreignKey,
	index,
	integer,
	pgTable,
	text,
	timestamp,
	unique,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core";
import {
	DELIVERIES,
	IVA_CONDITIONS,
	MOVEMENT_KINDS,
	MOVEMENT_STATUSES,
	PROVINCES,
} from "../../modules/clients/catalog";
import { SIZE_TYPES, SIZES } from "../../modules/stock/sizes";

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });

// Tables below follow Better Auth's schema (users, sessions, accounts,
// verifications); `users` is also the list of people allowed to sign in.
export const users = pgTable(
	"users",
	{
		id: uuid().primaryKey().defaultRandom(),
		name: text().notNull(),
		email: text().notNull().unique(),
		emailVerified: boolean("email_verified").notNull().default(false),
		image: text(),
		// WhatsApp number in international digits (5491112345678): the sender
		// of a WhatsApp message is matched against it.
		phone: text().unique(),
		createdAt: timestamptz("created_at").notNull().defaultNow(),
		updatedAt: timestamptz("updated_at").notNull().defaultNow(),
	},
	(t) => [
		// Better Auth looks emails up in lowercase.
		check("users_email_lowercase", sql`${t.email} = lower(${t.email})`),
		check("users_phone_digits", sql`${t.phone} ~ '^[0-9]{10,15}$'`),
	],
);

export const sessions = pgTable(
	"sessions",
	{
		id: uuid().primaryKey().defaultRandom(),
		expiresAt: timestamptz("expires_at").notNull(),
		token: text().notNull().unique(),
		createdAt: timestamptz("created_at").notNull().defaultNow(),
		updatedAt: timestamptz("updated_at").notNull().defaultNow(),
		ipAddress: text("ip_address"),
		userAgent: text("user_agent"),
		userId: uuid("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
	},
	(t) => [index("sessions_user_id_idx").on(t.userId)],
);

export const accounts = pgTable(
	"accounts",
	{
		id: uuid().primaryKey().defaultRandom(),
		accountId: text("account_id").notNull(),
		providerId: text("provider_id").notNull(),
		userId: uuid("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		accessToken: text("access_token"),
		refreshToken: text("refresh_token"),
		idToken: text("id_token"),
		accessTokenExpiresAt: timestamptz("access_token_expires_at"),
		refreshTokenExpiresAt: timestamptz("refresh_token_expires_at"),
		scope: text(),
		password: text(),
		createdAt: timestamptz("created_at").notNull().defaultNow(),
		updatedAt: timestamptz("updated_at").notNull().defaultNow(),
	},
	(t) => [index("accounts_user_id_idx").on(t.userId)],
);

export const verifications = pgTable(
	"verifications",
	{
		id: uuid().primaryKey().defaultRandom(),
		identifier: text().notNull(),
		value: text().notNull(),
		expiresAt: timestamptz("expires_at").notNull(),
		createdAt: timestamptz("created_at").notNull().defaultNow(),
		updatedAt: timestamptz("updated_at").notNull().defaultNow(),
	},
	(t) => [index("verifications_identifier_idx").on(t.identifier)],
);

// (size_type, size) pairs a variant may have, built from the fixed sizes.
const sizePairs = sql.raw(
	`(${SIZES.map((s) => `('${s.type}', '${s.name}')`).join(", ")})`,
);
const sizeTypes = sql.raw(`(${SIZE_TYPES.map((t) => `'${t}'`).join(", ")})`);
const inList = (values: readonly string[]) =>
	sql.raw(`(${values.map((v) => `'${v}'`).join(", ")})`);

export const colors = pgTable(
	"colors",
	{
		id: uuid().primaryKey().defaultRandom(),
		name: text().notNull(),
		// Uppercase #RRGGBB, shown as a dot next to the color name.
		swatch: text().notNull(),
		createdAt: timestamptz("created_at").notNull().defaultNow(),
	},
	(t) => [
		uniqueIndex("colors_name_unique").on(sql`lower(${t.name})`),
		check("colors_swatch_format", sql`${t.swatch} ~ '^#[0-9A-F]{6}$'`),
	],
);

export const locations = pgTable(
	"locations",
	{
		id: uuid().primaryKey().defaultRandom(),
		name: text().notNull(),
		createdAt: timestamptz("created_at").notNull().defaultNow(),
	},
	(t) => [uniqueIndex("locations_name_unique").on(sql`lower(${t.name})`)],
);

// Money is whole pesos, always above 0. One row, one column per amount; an
// amount is NULL (or the row missing) until someone sets it.
export const settings = pgTable(
	"settings",
	{
		// Always true: the primary key leaves room for a single row.
		id: boolean().primaryKey().default(true),
		minimumOrder: integer("minimum_order"),
		freeShippingFrom: integer("free_shipping_from"),
		deposit: integer(),
	},
	(t) => [
		check("settings_single_row", sql`${t.id}`),
		check("settings_minimum_order_check", sql`${t.minimumOrder} > 0`),
		check("settings_free_shipping_from_check", sql`${t.freeShippingFrom} > 0`),
		check("settings_deposit_check", sql`${t.deposit} > 0`),
	],
);

export const bankAccounts = pgTable(
	"bank_accounts",
	{
		id: uuid().primaryKey().defaultRandom(),
		// Lowercase alias (6-20 of a-z 0-9 . -) or a 22-digit CBU.
		alias: text().notNull(),
		holder: text().notNull(),
		active: boolean().notNull().default(false),
		createdAt: timestamptz("created_at").notNull().defaultNow(),
	},
	(t) => [
		unique("bank_accounts_alias_unique").on(t.alias),
		// At most one active account, enforced by the database.
		uniqueIndex("bank_accounts_one_active")
			.on(t.active)
			.where(sql`${t.active}`),
		check(
			"bank_accounts_alias_format",
			sql`${t.alias} ~ '^[0-9]{22}$' or (${t.alias} ~ '^[a-z0-9.-]{6,20}$' and ${t.alias} !~ '^[0-9]+$')`,
		),
		check("bank_accounts_holder_check", sql`trim(${t.holder}) <> ''`),
	],
);

// Name without case, accents or repeated spaces: "via  cargo" is "Vía Cargo".
export const transportKey = (name: SQLWrapper) =>
	sql`lower(regexp_replace(translate(trim(${name}), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'), '\\s+', ' ', 'g'))`;

export const transports = pgTable(
	"transports",
	{
		id: uuid().primaryKey().defaultRandom(),
		name: text().notNull(),
		createdAt: timestamptz("created_at").notNull().defaultNow(),
	},
	(t) => [uniqueIndex("transports_name_unique").on(transportKey(t.name))],
);

export const articles = pgTable(
	"articles",
	{
		id: uuid().primaryKey().defaultRandom(),
		code: text().notNull(),
		enteredOn: date("entered_on")
			.notNull()
			.default(
				sql`(now() at time zone 'America/Argentina/Buenos_Aires')::date`,
			),
		name: text().notNull(),
		sizeType: text("size_type").notNull(),
		unsortedQuantity: integer("unsorted_quantity").notNull().default(0),
		// Units without size, color or description.
		outletQuantity: integer("outlet_quantity").notNull().default(0),
		locationId: uuid("location_id")
			.notNull()
			.references(() => locations.id, { onDelete: "restrict" }),
		// Whole pesos for every variant; null until someone sets them.
		listPrice: integer("list_price"),
		outletPrice: integer("outlet_price"),
		createdAt: timestamptz("created_at").notNull().defaultNow(),
	},
	(t) => [
		check("articles_list_price_check", sql`${t.listPrice} > 0`),
		check("articles_outlet_price_check", sql`${t.outletPrice} > 0`),
		check(
			"articles_code_format",
			sql`${t.code} ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$' and char_length(${t.code}) <= 20`,
		),
		check("articles_size_type_check", sql`${t.sizeType} in ${sizeTypes}`),
		check("articles_unsorted_quantity_check", sql`${t.unsortedQuantity} >= 0`),
		check("articles_outlet_quantity_check", sql`${t.outletQuantity} >= 0`),
		unique("articles_code_unique").on(t.code),
		uniqueIndex("articles_name_unique").on(sql`lower(trim(${t.name}))`),
		// Target of the variants composite foreign key.
		unique("articles_id_size_type_unique").on(t.id, t.sizeType),
	],
);

export const variants = pgTable(
	"variants",
	{
		id: uuid().primaryKey().defaultRandom(),
		articleId: uuid("article_id")
			.notNull()
			.references(() => articles.id),
		size: text().notNull(),
		colorId: uuid("color_id")
			.notNull()
			.references(() => colors.id),
		description: text().notNull().default(""),
		sizeType: text("size_type").notNull(),
		quantity: integer().notNull().default(0),
		createdAt: timestamptz("created_at").notNull().defaultNow(),
	},
	(t) => [
		check("variants_quantity_check", sql`${t.quantity} >= 0`),
		check(
			"variants_size_check",
			sql`(${t.sizeType}, ${t.size}) in ${sizePairs}`,
		),
		// Empty description means none, so it is unique too.
		uniqueIndex("variants_article_size_color_description_unique").on(
			t.articleId,
			t.size,
			t.colorId,
			sql`lower(trim(${t.description}))`,
		),
		// Forces the size format to be the article's.
		foreignKey({
			name: "variants_article_size_type_fk",
			columns: [t.articleId, t.sizeType],
			foreignColumns: [articles.id, articles.sizeType],
		}),
	],
);

// One photo per article + color + description, shared by every size.
export const colorPhotos = pgTable(
	"color_photos",
	{
		id: uuid().primaryKey().defaultRandom(),
		articleId: uuid("article_id")
			.notNull()
			.references(() => articles.id, { onDelete: "cascade" }),
		colorId: uuid("color_id")
			.notNull()
			.references(() => colors.id, { onDelete: "restrict" }),
		description: text().notNull().default(""),
		photo: text().notNull(),
		createdAt: timestamptz("created_at").notNull().defaultNow(),
	},
	(t) => [
		// Same rule as variants: case and extra spaces do not make a new one.
		uniqueIndex("color_photos_article_color_description_unique").on(
			t.articleId,
			t.colorId,
			sql`lower(trim(${t.description}))`,
		),
	],
);

// One row per WhatsApp message from a team member, claimed before it is
// processed so a repeated delivery does nothing. Only the transcription is
// kept, never the audio.
export const whatsappMessages = pgTable(
	"whatsapp_messages",
	{
		id: uuid().primaryKey().defaultRandom(),
		waMessageId: text("wa_message_id").notNull().unique(),
		userId: uuid("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		text: text(),
		// Why a message failed for good (kept so a WAHA retry does nothing).
		error: text(),
		createdAt: timestamptz("created_at").notNull().defaultNow(),
	},
	(t) => [index("whatsapp_messages_user_id_idx").on(t.userId)],
);

// "Alta por completar" is not stored: it is computed from the nullable columns.
export const clients = pgTable(
	"clients",
	{
		id: uuid().primaryKey().defaultRandom(),
		// Full name in one field.
		name: text().notNull(),
		// 549 + 10 digits.
		phone: text().notNull(),
		// Lowercase, without @.
		tiktokUser: text("tiktok_user").notNull(),
		// 11 digits with a valid check digit; the DNI is derived, never stored.
		cuit: text(),
		ivaCondition: text("iva_condition"),
		province: text(),
		locality: text(),
		postalCode: text("postal_code"),
		delivery: text(),
		transportId: uuid("transport_id").references(() => transports.id, {
			onDelete: "restrict",
		}),
		// Branch or home address, only when delivery is shipping.
		shippingDestination: text("shipping_destination"),
		createdAt: timestamptz("created_at").notNull().defaultNow(),
	},
	(t) => [
		unique("clients_phone_unique").on(t.phone),
		unique("clients_tiktok_user_unique").on(t.tiktokUser),
		check("clients_name_check", sql`trim(${t.name}) <> ''`),
		check("clients_phone_format", sql`${t.phone} ~ '^549[0-9]{10}$'`),
		check(
			"clients_tiktok_user_format",
			sql`${t.tiktokUser} ~ '^[a-z0-9._]{2,24}$'`,
		),
		check("clients_cuit_format", sql`${t.cuit} ~ '^[0-9]{11}$'`),
		check(
			"clients_iva_condition_check",
			sql`${t.ivaCondition} in ${inList(IVA_CONDITIONS.map((c) => c.value))}`,
		),
		check("clients_province_check", sql`${t.province} in ${inList(PROVINCES)}`),
		check(
			"clients_delivery_check",
			sql`${t.delivery} in ${inList(DELIVERIES)}`,
		),
		check(
			"clients_locality_check",
			sql`${t.locality} is null or trim(${t.locality}) <> ''`,
		),
		check(
			"clients_postal_code_check",
			sql`${t.postalCode} is null or trim(${t.postalCode}) <> ''`,
		),
		// Transport and destination only make sense for shipping.
		check(
			"clients_shipping_only",
			sql`${t.delivery} = 'shipping' or (${t.transportId} is null and ${t.shippingDestination} is null)`,
		),
		check(
			"clients_shipping_destination_check",
			sql`${t.shippingDestination} is null or trim(${t.shippingDestination}) <> ''`,
		),
	],
);

// Deposits (seña), payments and refunds: whole pesos above 0. A refund is
// created credited. Nothing is edited or deleted; a movement is voided with a
// reason. The balance is computed from these rows, never stored.
export const moneyMovements = pgTable(
	"money_movements",
	{
		id: uuid().primaryKey().defaultRandom(),
		kind: text().notNull(),
		clientId: uuid("client_id")
			.notNull()
			.references(() => clients.id, { onDelete: "restrict" }),
		amount: integer().notNull(),
		// Cash has no bank account and no operation number: both stay NULL.
		method: text().notNull().default("transfer"),
		bankAccountId: uuid("bank_account_id").references(() => bankAccounts.id, {
			onDelete: "restrict",
		}),
		date: date()
			.notNull()
			.default(
				sql`(now() at time zone 'America/Argentina/Buenos_Aires')::date`,
			),
		operationNumber: text("operation_number"),
		status: text().notNull().default("pending"),
		voidedAt: timestamptz("voided_at"),
		voidReason: text("void_reason"),
		createdAt: timestamptz("created_at").notNull().defaultNow(),
	},
	(t) => [
		index("money_movements_client_id_idx").on(t.clientId),
		// Unique across the three kinds among live movements: a voided payment
		// is loaded again with the same number (S21).
		uniqueIndex("money_movements_operation_unique")
			.on(sql`lower(${t.operationNumber})`)
			.where(sql`${t.voidedAt} is null`),
		check(
			"money_movements_kind_check",
			sql`${t.kind} in ${inList(MOVEMENT_KINDS)}`,
		),
		check(
			"money_movements_status_check",
			sql`${t.status} in ${inList(MOVEMENT_STATUSES)}`,
		),
		check("money_movements_amount_check", sql`${t.amount} > 0`),
		check(
			"money_movements_operation_number_check",
			sql`trim(${t.operationNumber}) <> ''`,
		),
		check(
			"money_movements_method_check",
			sql`(${t.method} = 'transfer' and ${t.bankAccountId} is not null and ${t.operationNumber} is not null) or (${t.method} = 'cash' and ${t.bankAccountId} is null and ${t.operationNumber} is null)`,
		),
		// Cash is in the till when it is registered.
		check(
			"money_movements_cash_credited",
			sql`${t.method} <> 'cash' or ${t.status} = 'credited'`,
		),
		check(
			"money_movements_refund_credited",
			sql`${t.kind} <> 'refund' or ${t.status} = 'credited'`,
		),
		check(
			"money_movements_void_check",
			sql`(${t.voidedAt} is null and ${t.voidReason} is null) or (${t.voidedAt} is not null and coalesce(trim(${t.voidReason}), '') <> '')`,
		),
	],
);
