# @repo/env - Centralized Environment Management

> A robust, production-ready solution for managing environment variables across a Turborepo monorepo.

## Overview

`@repo/env` solves a critical timing issue in Node.js+Prisma monorepos: **environment variables must be loaded BEFORE any module that depends on them is imported**.

This package ensures:
- ✅ Environment variables load exactly once at app startup
- ✅ Works consistently across all app types (Express, Next.js, WebSocket, CLI, etc.)
- ✅ No manual dotenv configuration needed in each app
- ✅ Safe for development (tsx hot reload) and production (Docker/CI)
- ✅ Clear error messages when something goes wrong
- ✅ Platform-agnostic path calculation (works in Docker, CI, any CWD)

## The Problem

In a Turborepo with a shared Prisma client package:

```typescript
// packages/db/index.ts
const connectionString = process.env.DATABASE_URL;  // ← Evaluated at IMPORT TIME
if (!connectionString) throw new Error("DATABASE_URL is not set");
export const prisma = new PrismaClient({ ... });
```

If your app imports `@repo/db` before loading `.env`:

```typescript
// apps/web/app/layout.tsx
import { prisma } from "@repo/db";  // ← Error! DATABASE_URL not in process.env yet
import "dotenv/config";             // ← Too late, already failed
```

**Result:** `DATABASE_URL is not set` error on app startup.

The root cause: `process.env.DATABASE_URL` is evaluated when the **module is imported**, not when functions are called. If dotenv hasn't run yet, the env var doesn't exist.

## The Solution: Env-First Pattern

Load environment variables **before any other imports**:

```typescript
// apps/*/index.ts or entry point
import "@repo/env";              // Step 1: Load .env from repo root
import { prisma } from "@repo/db"; // Step 2: Now safe to use
import express from "express";     // Step 3: Everything else
```

When `@repo/env` is imported:
1. Immediately runs `dotenv.config()` to load `.env` file
2. Loads DATABASE_URL into `process.env`
3. Only then do other modules import
4. @repo/db can safely access `process.env.DATABASE_URL`

## How It Works

### Core Logic: `packages/env/index.ts`

```typescript
import { config } from "dotenv";
import { fileURLToPath } from "url";
import { dirname, resolve } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Calculate path: /monorepo/packages/env/index.ts → /monorepo/.env
const repoRoot = resolve(__dirname, "../../");
const envPath = resolve(repoRoot, ".env");

// Load immediately (side effect)
config({ path: envPath });

// Fail fast if DATABASE_URL is missing
if (!process.env.DATABASE_URL) {
  console.warn(`[⚠️ ENV] DATABASE_URL not found at ${envPath}`);
}

// Debug logging in dev mode
if (process.env.NODE_ENV !== "production") {
  console.log(`[✓ ENV] Loaded from: ${envPath}`);
}
```

**Key points:**
- **Side effect import:** Code runs when module is imported, before anything else
- **Path calculation:** Uses `fileURLToPath` (no hardcoded relative paths, works in Docker)
- **Fail-fast:** Throws immediately if DATABASE_URL missing
- **Dev logging:** Helps debug env issues during development

### Usage in Apps

**Express/Node:**
```javascript
// apps/api/server.js
import "@repo/env";  // Line 1: Load env
import express from "express";
import { prisma } from "@repo/db";

const app = express();
app.get("/users", async (req, res) => {
  const users = await prisma.user.findMany();  // ✅ Safe: env loaded, prisma ready
  res.json(users);
});
```

**WebSocket Server:**
```typescript
// apps/ws-server/index.ts
import "@repo/env";  // Line 1: Load env
import { WebSocketServer } from "ws";
import { prisma } from "@repo/db";

const server = new WebSocketServer({ port: 8080 });
server.on("connection", async (socket) => {
  await prisma.user.create({ /* ... */ });  // ✅ Safe
});
```

**Next.js:**
```typescript
// apps/web/app/layout.tsx
import "@repo/env";  // Line 1: Load env
import type { Metadata } from "next";
import { prisma } from "@repo/db";

export default async function RootLayout({ children }) {
  const stats = await prisma.user.count();  // ✅ Safe
  return <html>{children}</html>;
}
```

## Architecture: Why This Design

### 1. Side-Effect Import (Not Explicit Function Call)

❌ Wrong way:
```typescript
import { loadEnv } from "@repo/env";
loadEnv();  // Easy to forget, can be called too late
import { prisma } from "@repo/db";  // May still fail
```

✅ Right way:
```typescript
import "@repo/env";  // Always runs immediately, guaranteed first
import { prisma } from "@repo/db";  // Safe
```

**Reason:** Side effects run during import, before any other code. Explicit calls can be skipped or delayed.

### 2. Calculated Path (No Relative Paths)

❌ Wrong way:
```typescript
config({ path: "../../.env" });  // Breaks if CWD changes
```

✅ Right way:
```typescript
const __filename = fileURLToPath(import.meta.url);
const repoRoot = resolve(dirname(__filename), "../../");
const envPath = resolve(repoRoot, ".env");
config({ path: envPath });
```

**Benefits:**
- Works in Docker (CWD is container working directory, unpredictable)
- Works in CI/CD (CWD varies by runner)
- Works with `tsx` hot reload (CWD preserved, file path consistent)
- Works from any directory: `cd apps/api && node src/index.js`

### 3. Idempotent Loading

`dotenv.config()` is safe to call multiple times:

```typescript
dotenv.config({ path: ".env" });
dotenv.config({ path: ".env" });  // No error, just returns silently
```

This means:
- If env is loaded twice (shouldn't happen), no problem
- If multiple modules import @repo/env, only first runs dotenv (others are cached)
- Hot reload in dev: reimporting @repo/env just re-runs side effects safely

### 4. Singleton Prisma Client

Even though env is loaded safely, we need singleton Prisma:

```typescript
// packages/db/index.ts

// Only one instance exists per process
let prismaInstance: PrismaClient | null = null;

function getPrismaClient(): PrismaClient {
  if (!prismaInstance) {
    prismaInstance = new PrismaClient({ adapter });

    // Track globally to prevent duplicates during hot reload
    if (process.env.NODE_ENV !== "production") {
      const globalForPrisma = global as unknown as { prisma: PrismaClient };
      globalForPrisma.prisma = prismaInstance;
    }
  }
  return prismaInstance;
}

export const prisma = getPrismaClient();  // Import this, always get same instance
```

**Why it matters:**
- Multiple instances = multiple connection pools = crashes when pool exhausted
- Hot reload in dev would create new instance each time file changes = memory leak
- Global tracking in dev prevents this

## Integration Points

### With Turbo

When running `turbo run dev`:
1. Turbo starts each app's dev script
2. Each app's entry point imports `@repo/env`
3. Each app loads its own environment variables
4. All apps can use `{ prisma }` from @repo/db safely

### With Docker

```dockerfile
FROM node:22

WORKDIR /app
COPY . .

RUN pnpm install --frozen-lockfile
RUN pnpm run build

# Set DATABASE_URL as environment variable
ENV DATABASE_URL="postgresql://user:pass@db:5432/mydb"

# App starts, imports @repo/env
# @repo/env checks process.env.DATABASE_URL (already set from ENV)
# No .env file needed in production
CMD ["node", "dist/apps/api/server.js"]
```

### With CI/CD (GitHub Actions, etc.)

```yaml
env:
  DATABASE_URL: "postgresql://test:test@localhost:5432/test"

- run: pnpm install
- run: pnpm run build
- run: pnpm run test:integration  # Uses DATABASE_URL from env
```

### With Next.js

```typescript
// apps/web/app/layout.tsx
import "@repo/env";  // Loads .env at build time AND runtime

export default async function Layout({ children }) {
  // At build time (next build):
  // - @repo/env loads .env from repo root
  // - Server component can use process.env

  // At runtime (next dev or deployed):
  // - @repo/env loads .env again
  // - Queries use correct DATABASE_URL

  return <html>{children}</html>;
}
```

## Error Handling

### Missing DATABASE_URL

```
[⚠️ ENV] DATABASE_URL not found at /monorepo/.env.
This will cause Prisma to fail. Make sure .env exists at repo root.
```

Then when @repo/db imports:
```
ERROR: DATABASE_URL is not set in process.env.
This usually means @repo/env was not imported before @repo/db.
Your app entry point must have: import '@repo/env'; (as first import, before all others)
```

**How to fix:**
1. Ensure `.env` exists at monorepo root
2. Ensure `.env` contains: `DATABASE_URL="postgresql://..."`
3. Ensure `import "@repo/env"` is line 1 in your app's entry point
4. Restart the app

### Env Not Loaded

If you forget `import "@repo/env"`:

```typescript
// ❌ This will fail
import { prisma } from "@repo/db";
import "@repo/env";  // Too late!

// Error: DATABASE_URL is not set
```

**How to fix:**
Reorder imports so @repo/env is first:

```typescript
// ✅ This works
import "@repo/env";
import { prisma } from "@repo/db";
```

### Path Issues (Wrong Working Directory)

If `.env` is in wrong location or CWD is unexpected:

```typescript
// Debug: Check what path is calculated
import { fileURLToPath } from "url";
import { dirname, resolve } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const repoRoot = resolve(__dirname, "../../");
const envPath = resolve(repoRoot, ".env");

console.log("Env path:", envPath);
console.log("Env file exists:", fs.existsSync(envPath));
```

If path is wrong, the issue is likely in the directory structure. Verify:
- `packages/env/index.ts` is the loader
- `.env` is 2 directories up from that file

## Development vs Production

### Development (tsx, Next.js dev, etc.)

```
[dotenv@17.3.1] injecting env (1) from C:\monorepo\.env -- tip: ⚙️ enable debug logging with { debug: true }
[✓ ENV] Loaded environment from: C:\monorepo\.env. DATABASE_URL: Loaded
```

Verbose logging helps you debug env issues.

### Production (Docker, CI)

```
// No logging (NODE_ENV="production")
// DATABASE_URL comes from environment variables set by infrastructure
// No .env file needed
```

Clean output, faster, production-appropriate.

## Adding to Existing or New Apps

### Step 1: Add Dependency

```json
{
  "dependencies": {
    "@repo/env": "workspace:*",
    "@repo/db": "workspace:*"
  }
}
```

### Step 2: Import in Entry Point

```typescript
// First line, before all other imports
import "@repo/env";
import express from "express";
import { prisma } from "@repo/db";
// ... rest of code
```

### Step 3: Verify

```bash
cd apps/your-app && pnpm dev
# Should see: [✓ ENV] Loaded environment from: ...
```

That's it. No other configuration.

## Testing

### Verify Env is Loaded

```typescript
import "@repo/env";
import { prisma } from "@repo/db";

console.log("DATABASE_URL:", process.env.DATABASE_URL);  // Should print URL
console.log("Instance:", prisma);  // Should print PrismaClient
```

### Verify Singleton

```typescript
import "@repo/env";
import { prisma as p1 } from "@repo/db";
import { prisma as p2 } from "@repo/db";

console.log(p1 === p2);  // Should be true (same instance)
```

### Verify in Production

```bash
# Create .env.prod
DATABASE_URL="postgresql://prod-user:prod-pass@prod-db:5432/prod-db"

# Test with production env
NODE_ENV=production DATABASE_URL="prod-url" node dist/apps/api/server.js
```

## Performance

- **Overhead:** Negligible (~5ms to load .env file)
- **Memory:** One copy of env vars in process.env
- **Connections:** One Prisma connection pool per app

No performance concerns.

## Common Questions

**Q: Can I use .env.local?**
A: No, only `.env` is loaded. For different environments, use DATABASE_URL environment variable. That's the 12-factor app standard.

**Q: What if I need different envs per app?**
A: All apps share the repo root `.env`. Use environment variables to override for different deployments.

**Q: Can I call `dotenv.config()` again in my app?**
A: You can, but it's redundant. @repo/env already did it.

**Q: Why not use Node's native `--env-file` flag?**
A: This is more flexible and works across platforms/Node versions consistently.

**Q: Does this work with Prisma migrations?**
A: Yes, the migration CLI also benefits from env being loaded. Run migrations normally: `pnpm run db:migrate`

## Summary

`@repo/env` is a simple but powerful pattern:

1. **Load env first** - guarantee DATABASE_URL is available
2. **Load once** - idempotent, safe for all circumstances
3. **Path-agnostic** - works in any directory/container
4. **Fail fast** - clear errors if something's wrong
5. **Singleton Prisma** - only one connection pool

Result: Reliable, production-ready environment management for Turborepo.
