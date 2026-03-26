import { config } from "dotenv";

//
// Load .env only if it exists (dev)
// In production CI/CD env vars already present
//
config();

function required(name: string): string {
  const v = process.env[name];
  if (!v) {
    throw new Error(`Missing env var: ${name}`);
  }
  return v;
}

export const ENV = {
  DATABASE_URL: required("DATABASE_URL"),
  NODE_ENV: process.env.NODE_ENV ?? "development",
};