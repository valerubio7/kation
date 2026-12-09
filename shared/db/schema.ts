import { sql } from "drizzle-orm";
import {
	boolean,
	check,
	date,
	foreignKey,
	index,
	integer,
	pgTable,
	smallint,
	text,
	timestamp,
	unique,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core";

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
		createdAt: timestamptz("created_at").notNull().defaultNow(),
		updatedAt: timestamptz("updated_at").notNull().defaultNow(),
	},
	// Better Auth looks emails up in lowercase.
	(t) => [check("users_email_lowercase", sql`${t.email} = lower(${t.email})`)],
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

const sizeTypes = sql`('letters', 'numbers', 'single')`;

export const sizes = pgTable(
	"sizes",
	{
		id: uuid().primaryKey().defaultRandom(),
		name: text().notNull(),
		type: text().notNull(),
		createdAt: timestamptz("created_at").notNull().defaultNow(),
	},
	(t) => [
		check("sizes_name_uppercase", sql`${t.name} = upper(${t.name})`),
		check("sizes_type_check", sql`${t.type} in ${sizeTypes}`),
		unique("sizes_name_unique").on(t.name),
		// Target of the variants composite foreign key.
		unique("sizes_id_type_unique").on(t.id, t.type),
	],
);

export const colors = pgTable(
	"colors",
	{
		id: uuid().primaryKey().defaultRandom(),
		name: text().notNull(),
		createdAt: timestamptz("created_at").notNull().defaultNow(),
	},
	(t) => [uniqueIndex("colors_name_unique").on(sql`lower(${t.name})`)],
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

export const articles = pgTable(
	"articles",
	{
		id: uuid().primaryKey().defaultRandom(),
		number: integer().notNull(),
		enteredOn: date("entered_on")
			.notNull()
			.default(
				sql`(now() at time zone 'America/Argentina/Buenos_Aires')::date`,
			),
		year: smallint()
			.notNull()
			.generatedAlwaysAs(sql`extract(year from entered_on)`),
		name: text().notNull(),
		supplierCode: text("supplier_code"),
		outlet: boolean().notNull().default(false),
		sizeType: text("size_type").notNull(),
		unsortedQuantity: integer("unsorted_quantity").notNull().default(0),
		// File name inside the uploads folder.
		photo: text(),
		locationId: uuid("location_id")
			.notNull()
			.references(() => locations.id, { onDelete: "restrict" }),
		createdAt: timestamptz("created_at").notNull().defaultNow(),
	},
	(t) => [
		check("articles_number_range", sql`${t.number} between 1000 and 9999`),
		check("articles_size_type_check", sql`${t.sizeType} in ${sizeTypes}`),
		check("articles_unsorted_quantity_check", sql`${t.unsortedQuantity} >= 0`),
		unique("articles_year_number_unique").on(t.year, t.number),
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
		sizeId: uuid("size_id").notNull(),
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
		// Empty description means none, so it is unique too.
		uniqueIndex("variants_article_size_color_description_unique").on(
			t.articleId,
			t.sizeId,
			t.colorId,
			sql`lower(trim(${t.description}))`,
		),
		// Together these force the size to have the article's size type.
		foreignKey({
			name: "variants_size_type_fk",
			columns: [t.sizeId, t.sizeType],
			foreignColumns: [sizes.id, sizes.type],
		}),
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
