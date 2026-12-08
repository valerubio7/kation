import { Hono } from "hono";
import { auth } from "../../shared/auth/auth";

export const app = new Hono();

app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

export default { port: 3000, fetch: app.fetch };
