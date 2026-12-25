import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "hub",
		compatibilityDate: "2026-08-04",
		compatibilityFlags: ["global_fetch_strictly_public"],

		observability: {
			enabled: true,
		},
		env: {
			SESSION: bindings.kv({ id: "f5f7790f5e934684aab2ed00ee4e43aa" }),
			LOGTO_ENDPOINT: bindings.text("https://idp.antro.dev"),
			LOGTO_CLIENT_ID: bindings.text("49bux6e2oi9fkuj61ap81"),
			LOGTO_CLIENT_SECRET: bindings.secret(),
		},
	},
});
