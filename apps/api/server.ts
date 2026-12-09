import { Hono } from "hono";
import { stockRoutes } from "../../modules/stock/routes";
import { auth } from "../../shared/auth/auth";

export const app = new Hono();

app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));
app.route("/api/stock", stockRoutes);

// One source of truth: the server listens where BETTER_AUTH_URL says.
const url = new URL(auth.options.baseURL as string);
const port = Number(url.port || (url.protocol === "https:" ? 443 : 80));

export default { port, fetch: app.fetch };
