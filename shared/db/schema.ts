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
