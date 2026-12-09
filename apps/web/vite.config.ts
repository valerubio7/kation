import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const api = "http://localhost:3100";

export default defineConfig({
	plugins: [react()],
	server: {
		proxy: {
			// Better Auth checks Origin against its own URL; present the API origin.
			"/api": { target: api, headers: { origin: api } },
		},
	},
});
