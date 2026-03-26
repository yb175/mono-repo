/**
 * Root environment loader for the monorepo.
 *
 * This module should be imported as the VERY FIRST thing in any app's entry point
 * before ANY other imports, especially before importing @repo/db.
 *
 * Usage at app entry point:
 *   import "@repo/env";  // Side effect: loads .env from repo root
 *   import { prisma } from "@repo/db";  // Now safe to use
 */

import { config } from "dotenv";
import { fileURLToPath } from "url";
import { dirname, resolve } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Calculate path to repo root from this file
// Path: /c/monorepo/my-turborepo/packages/env/index.ts -> /c/monorepo/my-turborepo/.env
const repoRoot = resolve(__dirname, "../../");
const envPath = resolve(repoRoot, ".env");

// Load environment variables from .env file at repo root
// This runs once when this module is first imported
config({ path: envPath });

// Validate that DATABASE_URL is set (fail fast if missing)
if (!process.env.DATABASE_URL) {
  console.warn(
    `[⚠️  ENV] DATABASE_URL not found at ${envPath}. ` +
    `This will cause Prisma to fail. Make sure .env exists at repo root.`
  );
}

// Log what was loaded (helpful for debugging)
if (process.env.NODE_ENV !== "production") {
  console.log(
    `[✓ ENV] Loaded environment from: ${envPath}. ` +
    `DATABASE_URL: ${process.env.DATABASE_URL ? "Loaded" : "Missing"}`
  );
}
