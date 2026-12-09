import { mkdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "../../shared/db/client";
import {
	articles,
	colorPhotos,
	colors,
	locations,
	sizes,
	variants,
} from "../../shared/db/schema";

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

export const listSizes = () => db.select().from(sizes).orderBy(asc(sizes.name));

export async function createSize(input: {
	name: string;
	type: "letters" | "numbers" | "single";
}) {
	const { name } = input;
	const [row] = await db
		.insert(sizes)
		.values({ name, type: input.type })
		.onConflictDoNothing()
		.returning();
	if (!row) throw new StockError(409, `Size already exists: ${name}`);
	return row;
}

export const listColors = () =>
	db.select().from(colors).orderBy(byName(colors));

export async function createColor(name: string) {
	const [row] = await db
		.insert(colors)
		.values({ name })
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
	number: articles.number,
	year: articles.year,
	name: articles.name,
	outlet: articles.outlet,
	supplierCode: articles.supplierCode,
	enteredOn: articles.enteredOn,
	location: locations.name,
	sizeType: articles.sizeType,
	unsortedQuantity: articles.unsortedQuantity,
	photo: articles.photo,
};

function toItem(r: { number: number; year: number; [k: string]: unknown }) {
	const { number, year, photo, ...rest } = r;
	const code = `${number}-${String(year % 100).padStart(2, "0")}`;
	// Keep `code` right after `id`.
	const { id, ...others } = rest;
	return { id, code, ...others, photo: photoUrl(photo as string | null) } as {
		id: string;
		code: string;
		name: string;
		outlet: boolean;
		supplierCode: string | null;
		enteredOn: string;
		location: string;
		sizeType: string;
		unsortedQuantity: number;
		photo: string | null;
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

export async function createArticle(input: {
	name: string;
	sizeType: "letters" | "numbers" | "single";
	locationId: string;
	supplierCode?: string;
	outlet?: boolean;
}) {
	try {
		return await db.transaction(async (tx) => {
			const [loc] = await tx
				.select({ id: locations.id })
				.from(locations)
				.where(eq(locations.id, input.locationId));
			if (!loc) throw new StockError(404, "Location not found");
			// The article year is the current year in Argentina.
			const [{ year }] = (await tx.execute(
				sql`select extract(year from now() at time zone 'America/Argentina/Buenos_Aires')::int as year`,
			)) as unknown as { year: number }[];
			// Separate statements: the max must be read after the lock is held.
			await tx.execute(sql`select pg_advisory_xact_lock(1, ${year})`);
			const [{ next }] = (await tx.execute(
				sql`select coalesce(max(number) + 1, 1000)::int as next from articles where year = ${year}`,
			)) as unknown as { next: number }[];
			if (next > 9999)
				throw new StockError(409, `No article numbers left for ${year}`);
			const [row] = await tx
				.insert(articles)
				.values({
					number: next,
					name: input.name,
					sizeType: input.sizeType,
					locationId: input.locationId,
					supplierCode: input.supplierCode,
					outlet: input.outlet,
				})
				.returning({ id: articles.id });
			return getItem(tx, row.id);
		});
	} catch (e) {
		if (uniqueViolation(e) === "articles_name_unique")
			throw new StockError(409, `Article name already exists: ${input.name}`);
		throw e;
	}
}

export async function listArticles() {
	const rows = await selectItems(db).orderBy(
		desc(articles.year),
		desc(articles.number),
	);
	return rows.map(toItem);
}

export async function searchArticles(q: string) {
	// Full code: 1247-26.
	const code = q.match(/^(\d{4})-(\d{2})$/);
	if (code) {
		const rows = await selectItems(db).where(
			and(
				eq(articles.number, Number(code[1])),
				sql`${articles.year} % 100 = ${Number(code[2])}`,
			),
		);
		return rows.map(toItem);
	}
	const byName = await selectItems(db)
		.where(sql`strpos(lower(${articles.name}), lower(${q})) > 0`)
		.orderBy(asc(articles.name));
	if (!/^\d{4}$/.test(q)) return byName.map(toItem);
	// 4 digits: number matches first (newest year first), then names.
	const byNumber = await selectItems(db)
		.where(eq(articles.number, Number(q)))
		.orderBy(desc(articles.year));
	const seen = new Set(byNumber.map((r) => r.id));
	return [...byNumber, ...byName.filter((r) => !seen.has(r.id))].map(toItem);
}

export async function getArticle(id: string) {
	const item = await getItem(db, id);
	const rows = await db
		.select({
			id: variants.id,
			size: sizes.name,
			color: colors.name,
			description: variants.description,
			quantity: variants.quantity,
			photo: colorPhotos.photo,
		})
		.from(variants)
		.innerJoin(sizes, eq(variants.sizeId, sizes.id))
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
		.orderBy(asc(sizes.name), asc(colors.name), asc(variants.description));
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
		variants: rows.map(withUrl),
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

export async function classify(
	id: string,
	input: {
		sizeId: string;
		colorId: string;
		description: string;
		quantity: number;
	},
) {
	return db.transaction(async (tx: Tx) => {
		const [article] = await tx
			.select({ sizeType: articles.sizeType })
			.from(articles)
			.where(eq(articles.id, id));
		if (!article) throw new StockError(404, "Article not found");
		const [size] = await tx
			.select()
			.from(sizes)
			.where(eq(sizes.id, input.sizeId));
		if (!size) throw new StockError(404, "Size not found");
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
		// The row lock taken here serializes concurrent classifications.
		const [moved] = await tx
			.update(articles)
			.set({
				unsortedQuantity: sql`${articles.unsortedQuantity} - ${input.quantity}`,
			})
			.where(
				and(
					eq(articles.id, id),
					sql`${articles.unsortedQuantity} >= ${input.quantity}`,
				),
			)
			.returning({ id: articles.id });
		if (!moved) {
			const [{ left }] = await tx
				.select({ left: articles.unsortedQuantity })
				.from(articles)
				.where(eq(articles.id, id));
			throw new StockError(409, `Not enough unsorted units: ${left} left`);
		}
		await tx.execute(sql`
			insert into variants (article_id, size_id, color_id, description, size_type, quantity)
			values (${id}, ${size.id}, ${color.id}, ${input.description}, ${size.type}, ${input.quantity})
			on conflict (article_id, size_id, color_id, lower(trim(description)))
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
