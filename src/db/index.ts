import "server-only";
import path from "node:path";
import os from "node:os";
import * as schema from "./schema";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import { seed } from "./seed";

export type Db = PgliteDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __palmahiaDb?: Promise<Db> };

async function crear(): Promise<Db> {
  // Tolera comillas alrededor del valor (pasa al copiar desde archivos .env)
  const url = process.env.DATABASE_URL?.trim().replace(/^["']|["']$/g, "");
  if (url) {
    const { Pool } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-serverless");
    const db = drizzle(new Pool({ connectionString: url }), { schema });
    return db as unknown as Db;
  }
  // Desarrollo local sin Neon: Postgres embebido (PGlite), fuera de OneDrive para evitar conflictos de sincronización
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = process.env.PGLITE_DIR ?? path.join(os.homedir(), ".palmahia-eventos", "pglite");
  const { mkdirSync } = await import("node:fs");
  mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  await seed(db);
  return db;
}

export function getDb(): Promise<Db> {
  if (!globalForDb.__palmahiaDb) globalForDb.__palmahiaDb = crear();
  return globalForDb.__palmahiaDb;
}

export { schema };
