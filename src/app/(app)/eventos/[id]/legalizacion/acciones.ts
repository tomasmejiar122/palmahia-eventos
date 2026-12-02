"use server";

import { and, eq, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requerirPermiso } from "@/lib/sesion";
import { ejecutar, type Resultado } from "@/lib/accion";
import { guardarVarios } from "@/lib/archivos";
import { aNumero, texto } from "@/lib/formato";
import { LEGALIZACION_BASE } from "@/lib/evento";

async function itemDelEvento(eventoId: number, itemId: number) {
  const db = await getDb();
  const [it] = await db
    .select()
    .from(schema.legalizacionItems)
    .where(and(eq(schema.legalizacionItems.id, itemId), eq(schema.legalizacionItems.eventoId, eventoId)));
  if (!it) throw new Error("Ítem no encontrado.");
  return it;
}

export async function subirFotos(eventoId: number, itemId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirPermiso("legalizar");
    await itemDelEvento(eventoId, itemId);
    const archivos = fd.getAll("fotos").filter((f) => typeof f !== "string" && f.size > 0);
    if (archivos.length === 0) throw new Error("Selecciona al menos una foto.");
    for (const f of archivos) {
      if (typeof f !== "string" && f.type && !f.type.startsWith("image/")) throw new Error("Solo se permiten imágenes.");
    }
    const urls = await guardarVarios(archivos, `legalizacion/${eventoId}`);
    if (urls.length === 0) throw new Error("No se pudo guardar ninguna foto.");
    const db = await getDb();
    await db.insert(schema.legalizacionFotos).values(urls.map((url) => ({ itemId, url, subidoPor: u.id })));
    revalidatePath(`/eventos/${eventoId}`, "layout");
    return urls.length === 1 ? "Foto subida." : `${urls.length} fotos subidas.`;
  });
}

export async function borrarFoto(eventoId: number, fotoId: number, _prev: Resultado, _fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("legalizar");
    const db = await getDb();
    const [f] = await db
      .select({ id: schema.legalizacionFotos.id, itemId: schema.legalizacionFotos.itemId })
      .from(schema.legalizacionFotos)
      .where(eq(schema.legalizacionFotos.id, fotoId));
    if (!f) throw new Error("Foto no encontrada.");
    await itemDelEvento(eventoId, f.itemId);
    await db.delete(schema.legalizacionFotos).where(eq(schema.legalizacionFotos.id, fotoId));
    revalidatePath(`/eventos/${eventoId}`, "layout");
    return "Foto eliminada.";
  });
}

export async function agregarItem(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("legalizar");
    const nombre = texto(fd.get("nombre"));
    if (!nombre) throw new Error("Escribe el nombre del ítem (p. ej. el artista).");
    const fotosRequeridas = aNumero(fd.get("fotosRequeridas"));
    if (fotosRequeridas < 1 || fotosRequeridas > 50) throw new Error("Las fotos requeridas deben estar entre 1 y 50.");
    const db = await getDb();
    const [m] = await db
      .select({ orden: max(schema.legalizacionItems.orden) })
      .from(schema.legalizacionItems)
      .where(eq(schema.legalizacionItems.eventoId, eventoId));
    await db
      .insert(schema.legalizacionItems)
      .values({
        eventoId,
        nombre,
        fotosRequeridas,
        orden: Math.max(LEGALIZACION_BASE.length, (m?.orden ?? 0) + 1),
      });
    revalidatePath(`/eventos/${eventoId}`, "layout");
    return "Ítem agregado.";
  });
}

export async function eliminarItem(eventoId: number, itemId: number, _prev: Resultado, _fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("legalizar");
    const it = await itemDelEvento(eventoId, itemId);
    if (it.orden < LEGALIZACION_BASE.length && LEGALIZACION_BASE.some((b) => b.nombre === it.nombre))
      throw new Error("Los ítems base de legalización no se pueden eliminar.");
    const db = await getDb();
    await db.delete(schema.legalizacionItems).where(eq(schema.legalizacionItems.id, itemId));
    revalidatePath(`/eventos/${eventoId}`, "layout");
    return "Ítem eliminado.";
  });
}
