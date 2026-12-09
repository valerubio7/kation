import { mkdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { and, asc, desc, eq, inArray, type SQL, sql } from "drizzle-orm";
import { db } from "../../shared/db/client";
import {
	articles,
	colorPhotos,
	colors,
	locations,
	variants,
} from "../../shared/db/schema";
import { findSize, SIZES, type SizeType } from "./sizes";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export class StockError extends Error {
	constructor(
		readonly status: 400 | 404 | 409 | 413,
		message: string,
	) {
		super(message);
	}
}

// Constraint name of a Postgres unique violation, however the driver wraps it.
function uniqueViolation(e: unknown): string | undefined {
	for (let x = e as { code?: string; cause?: unknown } | undefined; x; ) {
		if (x.code === "23505")
			return (x as { constraint_name?: string }).constraint_name;
		x = x.cause as typeof x;
	}
}

const byName = <T extends { name: unknown }>(t: T) => asc(t.name as never);

// Catalogs

export const listSizes = () => SIZES;

export const listColors = () =>
	db.select().from(colors).orderBy(byName(colors));

export async function createColor(name: string, swatch: string) {
	if (!/^#[0-9a-f]{6}$/i.test(swatch))
		throw new StockError(400, "Swatch must be a color like #A1B2C3");
	const [row] = await db
		.insert(colors)
		.values({ name, swatch: swatch.toUpperCase() })
		.onConflictDoNothing()
		.returning();
	if (!row) throw new StockError(409, `Color already exists: ${name}`);
	return row;
}

export const listLocations = () =>
	db.select().from(locations).orderBy(byName(locations));

export async function createLocation(name: string) {
	const [row] = await db
		.insert(locations)
		.values({ name })
		.onConflictDoNothing()
		.returning();
	if (!row) throw new StockError(409, `Location already exists: ${name}`);
	return row;
}

// Photos

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const PHOTO_NAME = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;
export const PHOTO_TYPES = {
	jpg: "image/jpeg",
	png: "image/png",
	webp: "image/webp",
};

// Read on every call so tests and deployments can set it after import.
export const uploadsDir = () =>
	resolve(process.env.UPLOADS_DIR ?? join(import.meta.dir, "../../uploads"));

const photoUrl = (file: string | null) => file && `/api/stock/photos/${file}`;

// The type comes from the file's first bytes, never from its name.
function detectExt(b: Uint8Array): keyof typeof PHOTO_TYPES | undefined {
	const at = (i: number, ...bytes: number[]) =>
		bytes.every((x, k) => b[i + k] === x);
	if (at(0, 0xff, 0xd8, 0xff)) return "jpg";
	if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
	if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50))
		return "webp";
}

const removeFile = (name: string) =>
	rm(join(uploadsDir(), name), { force: true });

// Writes the new file, then runs the DB change; the new file is removed if it
// fails, the replaced one once it has succeeded. `change` returns the old file.
async function withNewPhoto(
	bytes: Uint8Array,
	change: (file: string, tx: Tx) => Promise<string | null | undefined>,
) {
	if (bytes.length > MAX_PHOTO_BYTES)
		throw new StockError(413, "Photo is larger than 10 MB");
	const ext = detectExt(bytes);
	if (!ext) throw new StockError(400, "Photo must be a JPG, PNG or WebP image");
	const file = `${crypto.randomUUID()}.${ext}`;
	await mkdir(uploadsDir(), { recursive: true });
	await Bun.write(join(uploadsDir(), file), bytes);
	let old: string | null | undefined;
	try {
		old = await db.transaction((tx: Tx) => change(file, tx));
	} catch (e) {
		await removeFile(file);
		throw e;
	}
	if (old) await removeFile(old);
}

export async function setArticlePhoto(id: string, bytes: Uint8Array) {
	await withNewPhoto(bytes, async (file, tx) => {
		const [row] = await tx
			.select({ photo: articles.photo })
			.from(articles)
			.where(eq(articles.id, id))
			.for("update");
		if (!row) throw new StockError(404, "Article not found");
		await tx.update(articles).set({ photo: file }).where(eq(articles.id, id));
		return row.photo;
	});
	return getItem(db, id);
}

export async function removeArticlePhoto(id: string) {
	const old = await db.transaction(async (tx: Tx) => {
		const [row] = await tx
			.select({ photo: articles.photo })
			.from(articles)
			.where(eq(articles.id, id))
			.for("update");
		if (!row) throw new StockError(404, "Article not found");
		await tx.update(articles).set({ photo: null }).where(eq(articles.id, id));
		return row.photo;
	});
	if (old) await removeFile(old);
	return getItem(db, id);
}

export async function setColorPhoto(
	id: string,
	colorId: string,
	description: string,
	bytes: Uint8Array,
) {
	await withNewPhoto(bytes, async (file, tx) => {
		const [article] = await tx
			.select({ id: articles.id })
			.from(articles)
			.where(eq(articles.id, id))
			.for("update");
		if (!article) throw new StockError(404, "Article not found");
		const [color] = await tx
			.select({ id: colors.id })
			.from(colors)
			.where(eq(colors.id, colorId));
		if (!color) throw new StockError(404, "Color not found");
		// The article lock above serializes this read with the upsert.
		const [old] = await tx
			.select({ photo: colorPhotos.photo })
			.from(colorPhotos)
			.where(
				and(
					eq(colorPhotos.articleId, id),
					eq(colorPhotos.colorId, colorId),
					sql`lower(trim(${colorPhotos.description})) = lower(trim(${description}))`,
				),
			);
		await tx.execute(sql`
			insert into color_photos (article_id, color_id, description, photo)
			values (${id}, ${colorId}, ${description}, ${file})
			on conflict (article_id, color_id, lower(trim(description)))
			do update set photo = excluded.photo
		`);
		return old?.photo;
	});
	return getArticle(id);
}

export async function removeColorPhoto(id: string, photoId: string) {
	const [row] = await db
		.delete(colorPhotos)
		.where(and(eq(colorPhotos.id, photoId), eq(colorPhotos.articleId, id)))
		.returning({ photo: colorPhotos.photo });
	if (!row) throw new StockError(404, "Photo not found");
	await removeFile(row.photo);
	return getArticle(id);
}

// Articles

const itemColumns = {
	id: articles.id,
	code: articles.code,
	name: articles.name,
	enteredOn: articles.enteredOn,
	location: locations.name,
	sizeType: articles.sizeType,
	unsortedQuantity: articles.unsortedQuantity,
	outletQuantity: articles.outletQuantity,
	// Everything the article has: classified (its variants) plus unsorted.
	stock: sql<number>`coalesce((select sum(${variants.quantity}) from ${variants} where ${variants.articleId} = ${articles.id}), 0)::int`,
	photo: articles.photo,
	// Colors with units in stock, one per color however many variants use it.
	colors: sql<
		{ name: string; swatch: string }[]
	>`(select coalesce(json_agg(json_build_object('name', d.name, 'swatch', d.swatch) order by d.name), '[]'::json) from (select distinct ${colors.name} as name, ${colors.swatch} as swatch from ${variants} inner join ${colors} on ${colors.id} = ${variants.colorId} where ${variants.articleId} = ${articles.id} and ${variants.quantity} > 0) d)`,
};

function toItem(r: { code: string; [k: string]: unknown }) {
	const { code, photo, ...rest } = r;
	// Keep `code` right after `id`.
	const { id, ...others } = rest;
	return { id, code, ...others, photo: photoUrl(photo as string | null) } as {
		id: string;
		code: string;
		name: string;
		enteredOn: string;
		location: string;
		sizeType: string;
		unsortedQuantity: number;
		outletQuantity: number;
		stock: number;
		photo: string | null;
		colors: { name: string; swatch: string }[];
	};
}

const selectItems = (x: Pick<typeof db, "select">) =>
	x
		.select(itemColumns)
		.from(articles)
		.innerJoin(locations, eq(articles.locationId, locations.id));

async function getItem(x: Pick<typeof db, "select">, id: string) {
	const [row] = await selectItems(x).where(eq(articles.id, id));
	if (!row) throw new StockError(404, "Article not found");
	return toItem(row);
}

export const getArticleItem = (id: string) => getItem(db, id);

const CODE_FORMAT = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;

export async function createArticle(input: {
	code: string;
	name: string;
	sizeType: SizeType;
	locationId: string;
}) {
	const code = input.code.trim().toUpperCase();
	if (code.length > 20 || !CODE_FORMAT.test(code))
		throw new StockError(
			400,
			"Code must be 1 to 20 letters, numbers or single hyphens, without a hyphen at the start or end",
		);
	try {
		return await db.transaction(async (tx) => {
			const [loc] = await tx
				.select({ id: locations.id })
				.from(locations)
				.where(eq(locations.id, input.locationId));
			if (!loc) throw new StockError(404, "Location not found");
			const [row] = await tx
				.insert(articles)
				.values({
					code,
					name: input.name,
					sizeType: input.sizeType,
					locationId: input.locationId,
				})
				.returning({ id: articles.id });
			return getItem(tx, row.id);
		});
	} catch (e) {
		const violated = uniqueViolation(e);
		if (violated === "articles_name_unique")
			throw new StockError(409, `Article name already exists: ${input.name}`);
		if (violated === "articles_code_unique")
			throw new StockError(409, `Article code already exists: ${code}`);
		throw e;
	}
}

const unknownSize = (input: string) =>
	new StockError(400, `Unknown size: ${input}`);

// Articles with units in the size or in any of its equivalents.
export function sizeFilter(input: string): SQL {
	const size = findSize(input);
	if (!size) throw unknownSize(input);
	return sql`exists (select 1 from ${variants} where ${variants.articleId} = ${articles.id} and ${variants.quantity} > 0 and ${inArray(variants.size, [size.name, ...size.equivalents])})`;
}

export async function listArticles(only?: SQL) {
	const rows = await selectItems(db)
		.where(only)
		.orderBy(desc(articles.createdAt), asc(articles.code));
	return rows.map(toItem);
}

export async function searchArticles(q: string, only?: SQL) {
	// starts_with and strpos take the text literally: no LIKE metacharacters.
	const byCode = await selectItems(db)
		.where(and(sql`starts_with(${articles.code}, ${q.toUpperCase()})`, only))
		.orderBy(asc(articles.code));
	const byName = await selectItems(db)
		.where(and(sql`strpos(lower(${articles.name}), lower(${q})) > 0`, only))
		.orderBy(asc(articles.name));
	const seen = new Set(byCode.map((r) => r.id));
	return [...byCode, ...byName.filter((r) => !seen.has(r.id))].map(toItem);
}

export async function getArticle(id: string) {
	const item = await getItem(db, id);
	const rows = await db
		.select({
			id: variants.id,
			size: variants.size,
			color: colors.name,
			description: variants.description,
			quantity: variants.quantity,
			photo: colorPhotos.photo,
		})
		.from(variants)
		.innerJoin(colors, eq(variants.colorId, colors.id))
		.leftJoin(
			colorPhotos,
			and(
				eq(colorPhotos.articleId, variants.articleId),
				eq(colorPhotos.colorId, variants.colorId),
				sql`lower(trim(${colorPhotos.description})) = lower(trim(${variants.description}))`,
			),
		)
		.where(eq(variants.articleId, id))
		.orderBy(asc(variants.size), asc(colors.name), asc(variants.description));
	const photos = await db
		.select({
			id: colorPhotos.id,
			color: colors.name,
			description: colorPhotos.description,
			photo: colorPhotos.photo,
		})
		.from(colorPhotos)
		.innerJoin(colors, eq(colorPhotos.colorId, colors.id))
		.where(eq(colorPhotos.articleId, id))
		.orderBy(asc(colors.name), asc(colorPhotos.description));
	const withUrl = <T extends { photo: string | null }>(r: T) => ({
		...r,
		photo: photoUrl(r.photo),
	});
	return {
		...item,
		variants: rows.map((v) => ({
			...withUrl(v),
			sizeEquivalents: findSize(v.size)?.equivalents ?? [],
		})),
		colorPhotos: photos.map(withUrl),
	};
}

export async function addEntry(id: string, quantity: number) {
	const [row] = await db
		.update(articles)
		.set({ unsortedQuantity: sql`${articles.unsortedQuantity} + ${quantity}` })
		.where(eq(articles.id, id))
		.returning({ id: articles.id });
	if (!row) throw new StockError(404, "Article not found");
	return getItem(db, id);
}

// Takes units out of the unsorted quantity; the conditional update's row lock
// serializes concurrent calls. `also` is added to the same update.
async function takeUnsorted(
	tx: Tx,
	id: string,
	quantity: number,
	also: { outletQuantity?: SQL } = {},
) {
	const [moved] = await tx
		.update(articles)
		.set({
			unsortedQuantity: sql`${articles.unsortedQuantity} - ${quantity}`,
			...also,
		})
		.where(
			and(
				eq(articles.id, id),
				sql`${articles.unsortedQuantity} >= ${quantity}`,
			),
		)
		.returning({ id: articles.id });
	if (moved) return;
	const [{ left }] = await tx
		.select({ left: articles.unsortedQuantity })
		.from(articles)
		.where(eq(articles.id, id));
	throw new StockError(409, `Not enough unsorted units: ${left} left`);
}

export async function classify(
	id: string,
	input:
		| { outlet: true; quantity: number }
		| {
				size: string;
				colorId: string;
				description: string;
				quantity: number;
		  },
) {
	return db.transaction(async (tx: Tx) => {
		if ("outlet" in input) {
			const [exists] = await tx
				.select({ id: articles.id })
				.from(articles)
				.where(eq(articles.id, id));
			if (!exists) throw new StockError(404, "Article not found");
			await takeUnsorted(tx, id, input.quantity, {
				outletQuantity: sql`${articles.outletQuantity} + ${input.quantity}`,
			});
			return getItem(tx, id);
		}
		const [article] = await tx
			.select({ sizeType: articles.sizeType })
			.from(articles)
			.where(eq(articles.id, id));
		if (!article) throw new StockError(404, "Article not found");
		const size = findSize(input.size);
		if (!size) throw unknownSize(input.size);
		const [color] = await tx
			.select({ id: colors.id })
			.from(colors)
			.where(eq(colors.id, input.colorId));
		if (!color) throw new StockError(404, "Color not found");
		if (size.type !== article.sizeType)
			throw new StockError(
				400,
				`Size ${size.name} is not a ${article.sizeType} size`,
			);
		await takeUnsorted(tx, id, input.quantity);
		await tx.execute(sql`
			insert into variants (article_id, size, color_id, description, size_type, quantity)
			values (${id}, ${size.name}, ${color.id}, ${input.description}, ${size.type}, ${input.quantity})
			on conflict (article_id, size, color_id, lower(trim(description)))
			do update set quantity = variants.quantity + excluded.quantity
		`);
		return getItem(tx, id);
	});
}

export async function setVariantQuantity(id: string, quantity: number) {
	const [row] = await db
		.update(variants)
		.set({ quantity })
		.where(eq(variants.id, id))
		.returning();
	if (!row) throw new StockError(404, "Variant not found");
	return row;
}

export async function variantToOutlet(id: string, quantity: number) {
	return db.transaction(async (tx: Tx) => {
		// The conditional update's row lock serializes concurrent moves.
		const [moved] = await tx
			.update(variants)
			.set({ quantity: sql`${variants.quantity} - ${quantity}` })
			.where(and(eq(variants.id, id), sql`${variants.quantity} >= ${quantity}`))
			.returning({ articleId: variants.articleId });
		if (!moved) {
			const [v] = await tx
				.select({ left: variants.quantity })
				.from(variants)
				.where(eq(variants.id, id));
			if (!v) throw new StockError(404, "Variant not found");
			throw new StockError(
				409,
				`Not enough units in this variant: ${v.left} left`,
			);
		}
		await tx
			.update(articles)
			.set({ outletQuantity: sql`${articles.outletQuantity} + ${quantity}` })
			.where(eq(articles.id, moved.articleId));
		return getItem(tx, moved.articleId);
	});
}

export async function setOutletQuantity(id: string, quantity: number) {
	const [row] = await db
		.update(articles)
		.set({ outletQuantity: quantity })
		.where(eq(articles.id, id))
		.returning({ id: articles.id });
	if (!row) throw new StockError(404, "Article not found");
	return getItem(db, id);
}

export async function moveArticle(id: string, locationId: string) {
	const [loc] = await db
		.select({ id: locations.id })
		.from(locations)
		.where(eq(locations.id, locationId));
	if (!loc) throw new StockError(404, "Location not found");
	const [row] = await db
		.update(articles)
		.set({ locationId })
		.where(eq(articles.id, id))
		.returning({ id: articles.id });
	if (!row) throw new StockError(404, "Article not found");
	return getItem(db, id);
}
