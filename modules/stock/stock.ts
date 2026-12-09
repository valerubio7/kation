import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "../../shared/db/client";
import {
	articles,
	colors,
	locations,
	sizes,
	stock,
} from "../../shared/db/schema";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export class StockError extends Error {
	constructor(
		readonly status: 400 | 404 | 409,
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
};

function toItem(r: { number: number; year: number; [k: string]: unknown }) {
	const { number, year, ...rest } = r;
	const code = `${number}-${String(year % 100).padStart(2, "0")}`;
	// Keep `code` right after `id`.
	const { id, ...others } = rest;
	return { id, code, ...others } as {
		id: string;
		code: string;
		name: string;
		outlet: boolean;
		supplierCode: string | null;
		enteredOn: string;
		location: string;
		sizeType: string;
		unsortedQuantity: number;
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
			id: stock.id,
			size: sizes.name,
			color: colors.name,
			description: stock.description,
			quantity: stock.quantity,
		})
		.from(stock)
		.innerJoin(sizes, eq(stock.sizeId, sizes.id))
		.innerJoin(colors, eq(stock.colorId, colors.id))
		.where(eq(stock.articleId, id))
		.orderBy(asc(sizes.name), asc(colors.name), asc(stock.description));
	return { ...item, stock: rows };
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
			insert into stock (article_id, size_id, color_id, description, size_type, quantity)
			values (${id}, ${size.id}, ${color.id}, ${input.description}, ${size.type}, ${input.quantity})
			on conflict (article_id, size_id, color_id, lower(trim(description)))
			do update set quantity = stock.quantity + excluded.quantity
		`);
		return getItem(tx, id);
	});
}

export async function setStockQuantity(id: string, quantity: number) {
	const [row] = await db
		.update(stock)
		.set({ quantity })
		.where(eq(stock.id, id))
		.returning();
	if (!row) throw new StockError(404, "Stock row not found");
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
