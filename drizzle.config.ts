import { defineConfig } from "drizzle-kit";

const url = process.env.DATABASE_ADMIN_URL;
if (!url) throw new Error("DATABASE_ADMIN_URL is not set");

export default defineConfig({
	dialect: "postgresql",
	schema: "shared/db/schema.ts",
	dbCredentials: { url },
});
