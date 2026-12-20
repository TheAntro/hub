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
		},
	},
});
