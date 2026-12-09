import { Hono } from "hono";
import { z } from "zod";
import { auth } from "../../shared/auth/auth";
import * as s from "./stock";

const INT_MAX = 2147483647;
const text = z.string().trim().min(1);
const qty = (min: number) => z.number().int().min(min).max(INT_MAX);
const sizeType = z.enum(["letters", "numbers", "single"]);

const bodies = {
	size: z.object({
		name: text.transform((n) => n.toUpperCase()),
		type: sizeType,
	}),
	named: z.object({ name: text }),
	article: z.object({
		name: text,
		sizeType,
		locationId: z.uuid(),
		supplierCode: z.string().trim().min(1).optional(),
		outlet: z.boolean().optional(),
	}),
	entry: z.object({ quantity: qty(1) }),
	classify: z.object({
		sizeId: z.uuid(),
		colorId: z.uuid(),
		description: z.string().trim().default(""),
		quantity: qty(1),
	}),
	correction: z.object({ quantity: qty(0) }),
	location: z.object({ locationId: z.uuid() }),
};

async function parse<T extends z.ZodType>(
	schema: T,
	req: Request,
): Promise<z.output<T>> {
	const body = await req.json().catch(() => {
		throw new s.StockError(400, "Invalid JSON body");
	});
	const r = schema.safeParse(body);
	if (!r.success) {
		const i = r.error.issues[0];
		throw new s.StockError(400, `${i.path.join(".") || "body"}: ${i.message}`);
	}
	return r.data;
}

// An id that is not a UUID cannot exist.
const id = (value: string, thing: string) => {
	if (!z.uuid().safeParse(value).success)
		throw new s.StockError(404, `${thing} not found`);
	return value;
};

export const stockRoutes = new Hono();

// Postgres errors caused by the input itself, not by a bug.
const inputErrors: Record<string, string> = {
	"22003": "Quantity too large",
	"22021": "Invalid characters",
};

stockRoutes.onError((e, c) => {
	if (e instanceof s.StockError) return c.json({ error: e.message }, e.status);
	for (let x = e as { code?: string; cause?: unknown } | undefined; x; ) {
		const error = x.code && inputErrors[x.code];
		if (error) return c.json({ error }, 400);
		x = x.cause as typeof x;
	}
	throw e;
});

stockRoutes.use("*", async (c, next) => {
	const session = await auth.api.getSession({ headers: c.req.raw.headers });
	if (!session) return c.json({ error: "Not signed in" }, 401);
	await next();
});

stockRoutes.get("/sizes", async (c) => c.json(await s.listSizes()));
stockRoutes.post("/sizes", async (c) =>
	c.json(await s.createSize(await parse(bodies.size, c.req.raw)), 201),
);
stockRoutes.get("/colors", async (c) => c.json(await s.listColors()));
stockRoutes.post("/colors", async (c) =>
	c.json(await s.createColor((await parse(bodies.named, c.req.raw)).name), 201),
);
stockRoutes.get("/locations", async (c) => c.json(await s.listLocations()));
stockRoutes.post("/locations", async (c) =>
	c.json(
		await s.createLocation((await parse(bodies.named, c.req.raw)).name),
		201,
	),
);

stockRoutes.post("/articles", async (c) =>
	c.json(await s.createArticle(await parse(bodies.article, c.req.raw)), 201),
);
stockRoutes.get("/articles", async (c) => {
	const q = (c.req.query("q") ?? "").trim();
	if (!q) throw new s.StockError(400, "q: must not be empty");
	return c.json(await s.searchArticles(q));
});
stockRoutes.get("/articles/:id", async (c) =>
	c.json(await s.getArticle(id(c.req.param("id"), "Article"))),
);
stockRoutes.post("/articles/:id/entries", async (c) => {
	const articleId = id(c.req.param("id"), "Article");
	const { quantity } = await parse(bodies.entry, c.req.raw);
	return c.json(await s.addEntry(articleId, quantity));
});
stockRoutes.post("/articles/:id/classify", async (c) => {
	const articleId = id(c.req.param("id"), "Article");
	return c.json(
		await s.classify(articleId, await parse(bodies.classify, c.req.raw)),
	);
});
stockRoutes.put("/rows/:id/quantity", async (c) => {
	const rowId = id(c.req.param("id"), "Stock row");
	const { quantity } = await parse(bodies.correction, c.req.raw);
	return c.json(await s.setStockQuantity(rowId, quantity));
});
stockRoutes.patch("/articles/:id/location", async (c) => {
	const articleId = id(c.req.param("id"), "Article");
	const { locationId } = await parse(bodies.location, c.req.raw);
	return c.json(await s.moveArticle(articleId, locationId));
});
