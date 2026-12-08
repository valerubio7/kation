import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "../db/client";
import * as schema from "../db/schema";

function env(name: string) {
	const value = process.env[name];
	if (!value) throw new Error(`${name} is not set`);
	return value;
}

export const auth = betterAuth({
	secret: env("BETTER_AUTH_SECRET"),
	baseURL: env("BETTER_AUTH_URL"),
	database: drizzleAdapter(db, { provider: "pg", usePlural: true, schema }),
	advanced: { database: { generateId: "uuid" } },
	socialProviders: {
		google: {
			clientId: env("GOOGLE_CLIENT_ID"),
			clientSecret: env("GOOGLE_CLIENT_SECRET"),
			disableSignUp: true,
		},
	},
});
