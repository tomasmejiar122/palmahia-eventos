/**
 * Aplica las migraciones y el seed inicial sobre Neon.
 * Uso: DATABASE_URL="postgres://..." npm run db:migrar
 */
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import * as schema from "../src/db/schema";
import { seed } from "../src/db/seed";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL");
  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  await seed(db);
  await pool.end();
  console.log("Migraciones y seed aplicados.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
