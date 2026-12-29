import { bindings, defineConfig } from "cf/config";

const SESSION_KV_ID = "f5f7790f5e934684aab2ed00ee4e43aa";
const PREVIEW_SESSION_KV_ID = "156f268d3d744f99b39ff7d442ff67c4";
const DATABASE_ID = "d385a152-aad6-4a9a-a843-07e03372cc52";
const PREVIEW_DATABASE_ID = "39708c76-c96a-4b9a-80cb-1fe854ac64c2";
const E2E_LOGTO_ENDPOINT = process.env.E2E_LOGTO_ENDPOINT;

export default defineConfig(({ isPreview }) => ({
	worker: {
		name: "hub",
		compatibilityDate: "2026-08-04",
		compatibilityFlags: E2E_LOGTO_ENDPOINT ? [] : ["global_fetch_strictly_public"],

		observability: {
			enabled: true,
		},
		env: {
			DB: bindings.d1(
				isPreview
					? { id: PREVIEW_DATABASE_ID, name: "hub-preview" }
					: { id: DATABASE_ID, name: "hub_d1" },
			),
			SESSION: bindings.kv({
				id: isPreview ? PREVIEW_SESSION_KV_ID : SESSION_KV_ID,
			}),
			LOGTO_ENDPOINT: bindings.text(E2E_LOGTO_ENDPOINT ?? "https://idp.antro.dev"),
			LOGTO_CLIENT_ID: bindings.text("49bux6e2oi9fkuj61ap81"),
			LOGTO_CLIENT_SECRET: bindings.secret(),
		},
	},
}));
