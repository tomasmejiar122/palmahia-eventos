"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requerirPermiso } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import type { Usuario } from "@/lib/sesion";
import { ejecutar, type Resultado } from "@/lib/accion";
import { texto, textoOpcional } from "@/lib/formato";
import { guardarArchivo } from "@/lib/archivos";
import { cerrarTareas, crearTarea } from "@/lib/tareas";
import { ESTADOS_PIEZA, deInputBogota, type EstadoPieza } from "./config";

function revalidar(eventoId: number) {
  revalidatePath(`/eventos/${eventoId}`, "layout");
  revalidatePath("/parrilla");
}

async function piezaDelEvento(eventoId: number, piezaId: number) {
  const db = await getDb();
  const [p] = await db
    .select()
    .from(schema.piezasContenido)
    .where(and(eq(schema.piezasContenido.id, piezaId), eq(schema.piezasContenido.eventoId, eventoId)));
  if (!p) throw new Error("Pieza no encontrada en este evento.");
  return p;
}

function leerEstado(v: FormDataEntryValue | null): EstadoPieza {
  const e = String(v ?? "") as EstadoPieza;
  if (!ESTADOS_PIEZA.includes(e)) throw new Error("Estado inválido.");
  return e;
}

const ANTES_DE_APROBAR: EstadoPieza[] = ["pendiente", "en_diseno", "revision"];

/** Valida el cambio de estado y dispara/cierra la tarea de revisión. */
async function transicion(u: Usuario, eventoId: number, piezaId: number, tipo: string, de: EstadoPieza, a: EstadoPieza) {
  if (de === a) return;
  if (ANTES_DE_APROBAR.includes(de) && (a === "aprobada" || a === "publicada") && !puede(u.rol, "aprobar_contenido"))
    throw new Error("Solo Producción o Administración pueden aprobar piezas. Pásala a “En revisión”.");
  const clave = `revisar_pieza_${piezaId}`;
  if (a === "revision") {
    await crearTarea({
      eventoId,
      titulo: `Revisar pieza de contenido: ${tipo}`,
      rol: "produccion",
      clave,
      link: `/eventos/${eventoId}/contenido`,
    });
  } else if (de === "revision") {
    await cerrarTareas(eventoId, clave, u.id);
  }
}

export async function crearPieza(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_contenido");
    const tipo = texto(fd.get("tipo"));
    if (!tipo) throw new Error("Escribe el tipo de pieza.");
    const db = await getDb();
    await db.insert(schema.piezasContenido).values({
      eventoId,
      tipo,
      red: textoOpcional(fd.get("red")),
      fechaPublicacion: deInputBogota(texto(fd.get("fechaPublicacion"))),
      notas: textoOpcional(fd.get("notas")),
    });
    revalidar(eventoId);
    return "Pieza agregada.";
  });
}

export async function editarPieza(
  eventoId: number,
  piezaId: number,
  _prev: Resultado,
  fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirPermiso("gestionar_contenido");
    const antes = await piezaDelEvento(eventoId, piezaId);
    const tipo = texto(fd.get("tipo"));
    if (!tipo) throw new Error("Escribe el tipo de pieza.");
    const estado = leerEstado(fd.get("estado"));
    const fechaTxt = texto(fd.get("fechaPublicacion"));
    const fechaPublicacion = fechaTxt ? deInputBogota(fechaTxt) : null;
    if (fechaTxt && !fechaPublicacion) throw new Error("Fecha de publicación inválida.");
    await transicion(u, eventoId, piezaId, tipo, antes.estado, estado);
    const archivoUrl = await guardarArchivo(fd.get("archivo"), "contenido");
    const db = await getDb();
    await db
      .update(schema.piezasContenido)
      .set({
        tipo,
        red: textoOpcional(fd.get("red")),
        fechaPublicacion,
        estado,
        linkPublicacion: textoOpcional(fd.get("linkPublicacion")),
        notas: textoOpcional(fd.get("notas")),
        ...(archivoUrl ? { archivoUrl } : {}),
      })
      .where(eq(schema.piezasContenido.id, piezaId));
    revalidar(eventoId);
    return "Pieza actualizada.";
  });
}

/** Cambio rápido de estado (enviar a revisión, aprobar, devolver, publicar). */
export async function cambiarEstadoPieza(
  eventoId: number,
  piezaId: number,
  estado: EstadoPieza,
  _prev: Resultado,
  _fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    const necesita = estado === "aprobada" ? "aprobar_contenido" : "gestionar_contenido";
    const u = await requerirPermiso(necesita);
    const antes = await piezaDelEvento(eventoId, piezaId);
    if (!ESTADOS_PIEZA.includes(estado)) throw new Error("Estado inválido.");
    await transicion(u, eventoId, piezaId, antes.tipo, antes.estado, estado);
    const db = await getDb();
    await db.update(schema.piezasContenido).set({ estado }).where(eq(schema.piezasContenido.id, piezaId));
    revalidar(eventoId);
    return "Estado actualizado.";
  });
}

export async function eliminarPieza(
  eventoId: number,
  piezaId: number,
  _prev: Resultado,
  _fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirPermiso("gestionar_contenido");
    await piezaDelEvento(eventoId, piezaId);
    const db = await getDb();
    await db.delete(schema.piezasContenido).where(eq(schema.piezasContenido.id, piezaId));
    await cerrarTareas(eventoId, `revisar_pieza_${piezaId}`, u.id);
    revalidar(eventoId);
    return "Pieza eliminada.";
  });
}
