/**
 * Stand-in for lib/demo.ts in the normal build, so the demo backend and sample files are never
 * shipped to production. Vite swaps the "@wau/demo" import between the two (vite.config.ts).
 */
import type { Api } from "./api";

export const demoApi = null as unknown as Api;
