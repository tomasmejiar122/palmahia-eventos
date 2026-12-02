import "server-only";
import { and, eq, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Rol } from "./permisos";
import type { Usuario } from "./sesion";

type NuevaTarea = {
  eventoId?: number | null;
  titulo: string;
  descripcion?: string;
  rol?: Rol;
  usuarioId?: number;
  fechaLimite?: string | null;
  /** Identificador para no duplicar la misma tarea automática en un evento */
  clave?: string;
  link?: string;
};

/** Crea una tarea (si ya existe una pendiente con la misma clave y evento, no la duplica). */
export async function crearTarea(t: NuevaTarea) {
  const db = await getDb();
  if (t.clave && t.eventoId) {
    const [existe] = await db
      .select({ id: schema.tareas.id })
      .from(schema.tareas)
      .where(
        and(
          eq(schema.tareas.eventoId, t.eventoId),
          eq(schema.tareas.clave, t.clave),
          eq(schema.tareas.estado, "pendiente"),
        ),
      );
    if (existe) return;
  }
  await db.insert(schema.tareas).values({
    eventoId: t.eventoId ?? null,
    titulo: t.titulo,
    descripcion: t.descripcion,
    rol: t.rol,
    usuarioId: t.usuarioId,
    fechaLimite: t.fechaLimite ?? null,
    clave: t.clave,
    link: t.link,
  });
}

/** Marca como hechas las tareas pendientes con esa clave en el evento. */
export async function cerrarTareas(eventoId: number, clave: string, usuarioId?: number) {
  const db = await getDb();
  await db
    .update(schema.tareas)
    .set({ estado: "hecha", completadaPor: usuarioId, completadaEn: new Date() })
    .where(
      and(eq(schema.tareas.eventoId, eventoId), eq(schema.tareas.clave, clave), eq(schema.tareas.estado, "pendiente")),
    );
}

export function filtroMisTareas(u: Usuario) {
  return or(eq(schema.tareas.rol, u.rol), eq(schema.tareas.usuarioId, u.id));
}

export async function contarMisTareas(u: Usuario): Promise<number> {
  const db = await getDb();
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.tareas)
    .where(and(eq(schema.tareas.estado, "pendiente"), filtroMisTareas(u)));
  return r?.n ?? 0;
}
