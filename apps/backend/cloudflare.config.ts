import { defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "hub-hono",
		compatibilityDate: "2026-06-25",
		entrypoint: "src/index.ts",
	},
});
