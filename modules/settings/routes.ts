import { Hono } from "hono";
import { z } from "zod";
import { auth } from "../../shared/auth/auth";
import * as s from "./settings";

const INT_MAX = 2147483647;
const amount = z
	.number("Escribí un monto.")
	.int("Tiene que ser un monto en pesos enteros.")
	.min(1, "Tiene que ser mayor a 0.")
	.max(INT_MAX, "El monto es demasiado grande.");

const bodies = {
	// Unknown keys are dropped; an empty result is rejected by the service.
	amounts: z.object({
		minimumOrder: amount.optional(),
		freeShippingFrom: amount.optional(),
		deposit: amount.optional(),
	}),
	account: z.object({
		alias: z.string().catch(""),
		holder: z.string().catch(""),
	}),
	transport: z.object({ name: z.string().catch("") }),
};

async function parse<T extends z.ZodType>(
	schema: T,
	req: Request,
): Promise<z.output<T>> {
	const body = await req.json().catch(() => {
		throw new s.SettingsError(400, "Los datos no son válidos.");
	});
	const r = schema.safeParse(body);
	if (!r.success) throw new s.SettingsError(400, r.error.issues[0].message);
	return r.data;
}

export const settingsRoutes = new Hono();

settingsRoutes.onError((e, c) => {
	if (e instanceof s.SettingsError)
		return c.json({ error: e.message, field: e.field }, e.status);
	throw e;
});

settingsRoutes.use("*", async (c, next) => {
	const session = await auth.api.getSession({ headers: c.req.raw.headers });
	if (!session) return c.json({ error: "Not signed in" }, 401);
	await next();
});

settingsRoutes.get("/", async (c) => c.json(await s.getSettings()));
settingsRoutes.patch("/", async (c) =>
	c.json(await s.updateSettings(await parse(bodies.amounts, c.req.raw))),
);

settingsRoutes.get("/bank-accounts", async (c) =>
	c.json(await s.listBankAccounts()),
);
settingsRoutes.post("/bank-accounts", async (c) => {
	const { alias, holder } = await parse(bodies.account, c.req.raw);
	return c.json(await s.createBankAccount(alias, holder), 201);
});
settingsRoutes.post("/bank-accounts/:id/activate", async (c) => {
	const id = c.req.param("id");
	if (!z.uuid().safeParse(id).success)
		throw new s.SettingsError(404, "No encontramos la cuenta.");
	return c.json(await s.activateBankAccount(id));
});

settingsRoutes.get("/transports", async (c) =>
	c.json(await s.listTransports()),
);
settingsRoutes.post("/transports", async (c) => {
	const { name } = await parse(bodies.transport, c.req.raw);
	return c.json(await s.createTransport(name), 201);
});
