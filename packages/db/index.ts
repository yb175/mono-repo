/**
 * Shared Prisma client for the monorepo.
 *
 * IMPORTANT: Importing this module requires that @repo/env has been loaded first.
 * Your app's entry point should have:
 *   import "@repo/env";  // BEFORE any @repo/db imports!
 *   import { prisma } from "@repo/db";
 *
 * The Prisma client is initialized here at module load time.
 * It's a singleton - only one instance exists for the entire app.
 *
 * Usage:
 *   import { prisma } from "@repo/db";
 *   await prisma.user.findMany();
 */

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/index.js";

// Validate env was loaded
const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  const errorMsg =
    "DATABASE_URL is not set in process.env. " +
    "This usually means @repo/env was not imported before @repo/db. " +
    "Your app entry point must have: import '@repo/env'; (as first import, before all others)";
  throw new Error(errorMsg);
}

// Create the Prisma client with PostgreSQL adapter
const adapter = new PrismaPg({ connectionString });

let prismaInstance: PrismaClient | null = null;

function getPrismaClient(): PrismaClient {
  if (!prismaInstance) {
    prismaInstance = new PrismaClient({ adapter });

    // In development, prevent multiple PrismaClient instances
    if (process.env.NODE_ENV !== "production") {
      const globalForPrisma = global as unknown as { prisma: PrismaClient };
      globalForPrisma.prisma = prismaInstance;
    }
  }
  return prismaInstance;
}

export const prisma = getPrismaClient();

// Export the client instance for singleton pattern
export type { PrismaClient };
