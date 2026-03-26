/**
 * Named export for explicit env loading.
 *
 * Usage: import { loadEnv } from "@repo/env/load"
 * This is less common - usually you just: import "@repo/env"
 */

import "../../index.js";

export function isEnvLoaded(): boolean {
  return !!process.env.DATABASE_URL;
}

export function getEnvStatus() {
  return {
    loaded: !!process.env.DATABASE_URL,
    databaseUrl: process.env.DATABASE_URL ? "✓" : "✗",
    node_env: process.env.NODE_ENV || "development",
  };
}
