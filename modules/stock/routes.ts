import { join } from "node:path";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { auth } from "../../shared/auth/auth";
import { SIZE_TYPES } from "./sizes";
import * as s from "./stock";

const INT_MAX = 2147483647;
const text = z.string().trim().min(1);
const qty = (min: number) => z.number().int().min(min).max(INT_MAX);
const sizeType = z.enum(SIZE_TYPES);

const bodies = {
	named: z.object({ name: text }),
	// A bad or missing swatch becomes "" and is rejected by the service.
	color: z.object({ name: text, swatch: z.string().catch("") }),
	article: z.object({
		// Trimmed, uppercased and checked by the service.
		code: z.string(),
		name: text,
		sizeType,
		locationId: z.uuid(),
	}),
	entry: z.object({ quantity: qty(1) }),
	// Either a variant or the outlet; any other shape is rejected.
	classify: z.union([
		z.strictObject({
			size: text,
			colorId: z.uuid(),
			description: z.string().trim().default(""),
			quantity: qty(1),
		}),
		z.strictObject({ outlet: z.literal(true), quantity: qty(1) }),
	]),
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
stockRoutes.get("/colors", async (c) => c.json(await s.listColors()));
stockRoutes.post("/colors", async (c) => {
	const { name, swatch } = await parse(bodies.color, c.req.raw);
	return c.json(await s.createColor(name, swatch), 201);
});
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
	const size = c.req.query("size");
	const only = size ? s.sizeFilter(size) : undefined;
	return c.json(
		q ? await s.searchArticles(q, only) : await s.listArticles(only),
	);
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
stockRoutes.post("/variants/:id/outlet", async (c) => {
	const variantId = id(c.req.param("id"), "Variant");
	const { quantity } = await parse(bodies.entry, c.req.raw);
	return c.json(await s.variantToOutlet(variantId, quantity));
});
stockRoutes.put("/articles/:id/outlet", async (c) => {
	const articleId = id(c.req.param("id"), "Article");
	const { quantity } = await parse(bodies.correction, c.req.raw);
	return c.json(await s.setOutletQuantity(articleId, quantity));
});
stockRoutes.put("/variants/:id/quantity", async (c) => {
	const variantId = id(c.req.param("id"), "Variant");
	const { quantity } = await parse(bodies.correction, c.req.raw);
	return c.json(await s.setVariantQuantity(variantId, quantity));
});
stockRoutes.patch("/articles/:id/location", async (c) => {
	const articleId = id(c.req.param("id"), "Article");
	const { locationId } = await parse(bodies.location, c.req.raw);
	return c.json(await s.moveArticle(articleId, locationId));
});

// Photos

// The one place a multipart body is read; the service checks size and type.
// Reject oversized uploads before reading them into memory; the margin covers multipart overhead.
const photoLimit = bodyLimit({
	maxSize: 10 * 1024 * 1024 + 64 * 1024,
	onError: (c) => c.json({ error: "Photo is larger than 10 MB" }, 413),
});

async function photoForm(req: Request) {
	const form = await req.formData().catch(() => {
		throw new s.StockError(400, "Invalid form body");
	});
	const photo = form.get("photo");
	if (!(photo instanceof File)) throw new s.StockError(400, "photo: Required");
	return { form, bytes: new Uint8Array(await photo.arrayBuffer()) };
}

stockRoutes.put("/articles/:id/photo", photoLimit, async (c) => {
	const articleId = id(c.req.param("id"), "Article");
	const { bytes } = await photoForm(c.req.raw);
	return c.json(await s.setArticlePhoto(articleId, bytes));
});
stockRoutes.delete("/articles/:id/photo", async (c) =>
	c.json(await s.removeArticlePhoto(id(c.req.param("id"), "Article"))),
);
stockRoutes.put("/articles/:id/color-photos", photoLimit, async (c) => {
	const articleId = id(c.req.param("id"), "Article");
	const { form, bytes } = await photoForm(c.req.raw);
	const r = z
		.object({
			colorId: z.uuid(),
			description: z.string().trim().default(""),
		})
		.safeParse({
			colorId: form.get("colorId"),
			description: form.get("description") ?? undefined,
		});
	if (!r.success) {
		const i = r.error.issues[0];
		throw new s.StockError(400, `${i.path.join(".")}: ${i.message}`);
	}
	return c.json(
		await s.setColorPhoto(articleId, r.data.colorId, r.data.description, bytes),
	);
});
stockRoutes.delete("/articles/:id/color-photos/:photoId", async (c) =>
	c.json(
		await s.removeColorPhoto(
			id(c.req.param("id"), "Article"),
			id(c.req.param("photoId"), "Photo"),
		),
	),
);
stockRoutes.get("/photos/:file", async (c) => {
	const name = c.req.param("file");
	if (!s.PHOTO_NAME.test(name)) throw new s.StockError(404, "Photo not found");
	const file = Bun.file(join(s.uploadsDir(), name));
	if (!(await file.exists())) throw new s.StockError(404, "Photo not found");
	const ext = name.split(".")[1] as keyof typeof s.PHOTO_TYPES;
	return new Response(file, {
		headers: {
			"content-type": s.PHOTO_TYPES[ext],
			"cache-control": "private, max-age=31536000, immutable",
		},
	});
});
