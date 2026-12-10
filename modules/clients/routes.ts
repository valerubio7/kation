import { Hono } from "hono";
import { z } from "zod";
import { auth } from "../../shared/auth/auth";
import {
	DELIVERIES,
	IVA_CONDITIONS,
	MOVEMENT_METHODS,
	PROVINCES,
} from "./catalog";
import * as s from "./clients";

const INT_MAX = 2147483647;
const amount = z
	.number("Escribí un monto.")
	.int("Tiene que ser un monto en pesos enteros.")
	.min(1, "Tiene que ser mayor a 0.")
	.max(INT_MAX, "El monto es demasiado grande.");

const movementBase = z.object({
	amount,
	method: z
		.enum(MOVEMENT_METHODS, "Elegí transferencia o efectivo.")
		.default("transfer"),
	bankAccountId: z.uuid("Elegí la cuenta bancaria.").optional(),
	operationNumber: z
		.string("Escribí el número de operación.")
		.trim()
		.min(1, "Escribí el número de operación.")
		.max(50, "El número de operación es demasiado largo.")
		.optional(),
	date: z
		.string()
		.regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha no es válida.")
		.refine((d) => {
			const t = new Date(`${d}T00:00:00Z`);
			return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(d);
		}, "La fecha no es válida.")
		.optional(),
});

// Transfer needs account and operation number; cash has neither.
const withMethod = <T extends z.ZodType<z.output<typeof movementBase>>>(
	schema: T,
) =>
	schema.superRefine((m, ctx) => {
		const cash = m.method === "cash";
		for (const [field, message] of [
			["bankAccountId", "Elegí la cuenta bancaria."],
			["operationNumber", "Escribí el número de operación."],
		] as const) {
			const given = m[field] !== undefined;
			if (cash && given)
				ctx.addIssue({
					code: "custom",
					path: [field],
					message: "En efectivo no hay cuenta ni número de operación.",
				});
			if (!cash && !given)
				ctx.addIssue({ code: "custom", path: [field], message });
		}
	});

const movement = withMethod(movementBase);
const payment = withMethod(
	movementBase.extend({
		kind: z
			.enum(["deposit", "payment"], "El tipo no es válido.")
			.default("payment"),
	}),
);

const nullableText = z
	.string("Los datos no son válidos.")
	.nullable()
	.optional();
const oneOf = (values: readonly [string, ...string[]], message: string) =>
	z.enum(values, message).nullable().optional();

const bodies = {
	create: z.object({
		name: z.string().catch(""),
		phone: z.string().catch(""),
		tiktokUser: z.string().catch(""),
	}),
	patch: z.object({
		name: z.string("Escribí el nombre.").optional(),
		phone: z.string("Escribí el teléfono.").optional(),
		tiktokUser: z.string("Escribí el usuario de TikTok.").optional(),
		cuit: nullableText,
		ivaCondition: oneOf(
			IVA_CONDITIONS.map((c) => c.value) as [string, ...string[]],
			"Elegí una condición de IVA de la lista.",
		),
		province: oneOf(PROVINCES, "Elegí una provincia de la lista."),
		locality: nullableText,
		postalCode: nullableText,
		delivery: oneOf(DELIVERIES, "Elegí retiro o envío."),
		transportId: z.uuid("Elegí un transporte.").nullable().optional(),
		shippingDestination: nullableText,
	}),
	movement,
	payment,
	void: z.object({
		reason: z
			.string("Escribí el motivo.")
			.trim()
			.min(1, "Escribí el motivo.")
			.max(500, "El motivo es demasiado largo."),
	}),
};

async function parse<T extends z.ZodType>(
	schema: T,
	req: Request,
): Promise<z.output<T>> {
	const body = await req.json().catch(() => {
		throw new s.ClientsError(400, "Los datos no son válidos.");
	});
	const r = schema.safeParse(body);
	if (!r.success) {
		const issue = r.error.issues[0];
		throw new s.ClientsError(400, issue.message, issue.path.at(-1)?.toString());
	}
	return r.data;
}

// The checked body as the service takes it: cash carries no account or number.
function toInput(m: z.output<typeof movement>): s.MovementInput {
	return m.method === "cash"
		? { method: "cash", amount: m.amount, date: m.date }
		: {
				method: "transfer",
				amount: m.amount,
				date: m.date,
				bankAccountId: m.bankAccountId as string,
				operationNumber: m.operationNumber as string,
			};
}

function uuid(id: string, message: string) {
	if (!z.uuid().safeParse(id).success) throw new s.ClientsError(404, message);
	return id;
}

export const clientsRoutes = new Hono();

clientsRoutes.onError((e, c) => {
	if (e instanceof s.ClientsError)
		return c.json({ error: e.message, field: e.field }, e.status);
	throw e;
});

clientsRoutes.use("*", async (c, next) => {
	const session = await auth.api.getSession({ headers: c.req.raw.headers });
	if (!session) return c.json({ error: "Not signed in" }, 401);
	await next();
});

clientsRoutes.get("/options", (c) => c.json(s.options()));

clientsRoutes.get("/pending-payments", async (c) =>
	c.json(await s.listPendingPayments()),
);

clientsRoutes.get("/pending-deposits", async (c) =>
	c.json(await s.listPendingDeposits()),
);

clientsRoutes.get("/", async (c) => {
	const filter = c.req.query("filter") ?? "all";
	if (!(s.FILTERS as readonly string[]).includes(filter))
		throw new s.ClientsError(400, "El filtro no es válido.", "filter");
	return c.json(
		await s.listClients(c.req.query("search") ?? "", filter as s.Filter),
	);
});

clientsRoutes.post("/", async (c) =>
	c.json(await s.createClient(await parse(bodies.create, c.req.raw)), 201),
);

clientsRoutes.post("/movements/:id/void", async (c) => {
	const id = uuid(c.req.param("id"), "No encontramos el movimiento.");
	const { reason } = await parse(bodies.void, c.req.raw);
	return c.json(await s.voidMovement(id, reason));
});

clientsRoutes.post("/movements/:id/credit", async (c) =>
	c.json(
		await s.creditMovement(uuid(c.req.param("id"), "No encontramos el pago.")),
	),
);

clientsRoutes.get("/:id", async (c) =>
	c.json(
		await s.getClient(uuid(c.req.param("id"), "No encontramos la clienta.")),
	),
);

clientsRoutes.patch("/:id", async (c) => {
	const id = uuid(c.req.param("id"), "No encontramos la clienta.");
	return c.json(await s.updateClient(id, await parse(bodies.patch, c.req.raw)));
});

clientsRoutes.post("/:id/payments", async (c) => {
	const id = uuid(c.req.param("id"), "No encontramos la clienta.");
	const { kind, ...m } = await parse(bodies.payment, c.req.raw);
	return c.json(await s.registerPayment(id, toInput(m), kind), 201);
});

clientsRoutes.post("/:id/refunds", async (c) => {
	const id = uuid(c.req.param("id"), "No encontramos la clienta.");
	return c.json(
		await s.registerRefund(
			id,
			toInput(await parse(bodies.movement, c.req.raw)),
		),
		201,
	);
});
