import bcrypt from "bcryptjs";
import { usuarios, rubros } from "./schema";
import type { PgDatabase } from "drizzle-orm/pg-core";

/**
 * Datos iniciales. Solo se insertan si las tablas están vacías.
 *
 * Usuarios de prueba (cédula / PIN) — cámbialos en producción desde Admin → Usuarios:
 *   Valentina Escobar  1000000001 / 1234  (admin)
 *   Vanessa Giraldo    1000000002 / 1234  (produccion)
 *   Valeria            1000000003 / 1234  (diseno)
 *   Jeny               1000000004 / 1234  (promociones)
 *   Andrés Alzate      1000000005 / 1234  (ejecucion)
 *   Jessica            1000000006 / 1234  (mercadeo)
 *   Mesero de prueba   1000000007 / 1234  (mesero)
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function seed(db: PgDatabase<any, any>) {
  const existentes = await db.select({ id: usuarios.id }).from(usuarios).limit(1);
  if (existentes.length === 0) {
    const pinHash = await bcrypt.hash(process.env.SEED_PIN ?? "1234", 10);
    await db.insert(usuarios).values([
      { nombre: "Valentina Escobar", cedula: "1000000001", pinHash, rol: "admin" },
      { nombre: "Vanessa Giraldo", cedula: "1000000002", pinHash, rol: "produccion" },
      { nombre: "Valeria", cedula: "1000000003", pinHash, rol: "diseno" },
      { nombre: "Jeny", cedula: "1000000004", pinHash, rol: "promociones" },
      { nombre: "Andrés Alzate", cedula: "1000000005", pinHash, rol: "ejecucion" },
      { nombre: "Jessica", cedula: "1000000006", pinHash, rol: "mercadeo" },
      { nombre: "Mesero de prueba", cedula: "1000000007", pinHash, rol: "mesero" },
    ]);
  }

  const hayRubros = await db.select({ id: rubros.id }).from(rubros).limit(1);
  if (hayRubros.length === 0) {
    const fijos = [
      "Arriendo del lugar",
      "Costo de mercancía vendida",
      "Personal (meseros, seguridad, logística)",
      "Sonido e iluminación",
      "Permisos y trámites",
    ];
    const variables = [
      "Artistas y DJ",
      "Decoración y ambientación",
      "Pauta digital",
      "Impresos y volantes",
      "Producción audiovisual",
      "Cortesías",
      "Activaciones y experiencia",
      "Transporte",
    ];
    await db.insert(rubros).values([
      ...fijos.map((nombre, i) => ({ nombre, tipo: "fijo" as const, orden: i })),
      ...variables.map((nombre, i) => ({ nombre, tipo: "variable" as const, orden: 100 + i })),
    ]);
  }
}
