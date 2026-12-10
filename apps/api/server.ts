import { join, normalize } from "node:path";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { clientsRoutes } from "../../modules/clients/routes";
import { settingsRoutes } from "../../modules/settings/routes";
import { stockRoutes } from "../../modules/stock/routes";
import { handleWebhook } from "../../modules/whatsapp/whatsapp";
import { auth } from "../../shared/auth/auth";

export const app = new Hono();

app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));
app.route("/api/stock", stockRoutes);
app.route("/api/settings", settingsRoutes);
app.route("/api/clients", clientsRoutes);

// WAHA calls this; it is authenticated by its HMAC signature, not a session.
// The size cap runs first: the signature check has to read the whole body.
app.post(
	"/webhooks/whatsapp",
	bodyLimit({
		maxSize: 1024 * 1024,
		onError: (c) => c.body(null, 413),
	}),
	async (c) => {
		const status = await handleWebhook(
			await c.req.text(),
			c.req.header("X-Webhook-Hmac"),
		);
		return c.body(null, status);
	},
);

app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));

// The built SPA; unknown paths fall back to index.html so client routes load.
const dist = process.env.WEB_DIST ?? join(import.meta.dir, "../web/dist");
app.get("*", async (c) => {
	const path = normalize(join(dist, new URL(c.req.url).pathname));
	const file = Bun.file(path);
	if (path.startsWith(dist) && (await file.exists()) && !path.endsWith("/"))
		return new Response(file);
	if (c.req.path.startsWith("/assets/")) return c.notFound();
	const index = Bun.file(join(dist, "index.html"));
	if (!(await index.exists())) {
		if (process.env.NODE_ENV === "production")
			return c.text("App not built", 500);
		// Local dev: the page lives on the Vite server, same cookies.
		return c.redirect(
			`http://localhost:5173${c.req.path}${new URL(c.req.url).search}`,
		);
	}
	return new Response(index);
});

// One source of truth: the server listens where BETTER_AUTH_URL says.
const url = new URL(auth.options.baseURL as string);
const port = Number(url.port || (url.protocol === "https:" ? 443 : 80));

export default { port, fetch: app.fetch };
