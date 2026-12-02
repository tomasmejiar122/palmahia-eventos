"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requerirPermiso, requerirUsuario } from "@/lib/sesion";
import { ejecutar, type Resultado } from "@/lib/accion";
import { aNumero, texto, textoOpcional } from "@/lib/formato";

/** Contador de manillas: +1 al entrar alguien, −1 para corregir. */
export async function registrarManilla(eventoId: number, cantidad: number): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirPermiso("registrar_en_vivo");
    if (cantidad !== 1 && cantidad !== -1) throw new Error("Cantidad inválida.");
    const db = await getDb();
    await db.insert(schema.ingresosAforo).values({ eventoId, cantidad, registradoPor: u.id });
    revalidatePath(`/eventos/${eventoId}`, "layout");
    return cantidad === 1 ? "+1 manilla." : "Corrección registrada.";
  });
}

export async function registrarCortesia(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirPermiso("registrar_en_vivo");
    const descripcion = texto(fd.get("descripcion"));
    if (!descripcion) throw new Error("Escribe qué se entregó.");
    const cantidad = aNumero(fd.get("cantidad")) || 1;
    if (cantidad < 1) throw new Error("La cantidad debe ser al menos 1.");
    const costo = aNumero(fd.get("costo"));
    if (costo < 0) throw new Error("El costo no puede ser negativo.");
    const db = await getDb();
    await db.insert(schema.cortesias).values({
      eventoId,
      descripcion,
      beneficiario: textoOpcional(fd.get("beneficiario")),
      cantidad,
      costo,
      registradoPor: u.id,
    });
    revalidatePath(`/eventos/${eventoId}`, "layout");
    return "Cortesía registrada.";
  });
}

export async function eliminarCortesia(
  eventoId: number,
  cortesiaId: number,
  _prev: Resultado,
  _fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirUsuario();
    if (u.rol !== "admin" && u.rol !== "mercadeo") throw new Error("No tienes permiso para esta acción.");
    const db = await getDb();
    await db
      .delete(schema.cortesias)
      .where(and(eq(schema.cortesias.id, cortesiaId), eq(schema.cortesias.eventoId, eventoId)));
    revalidatePath(`/eventos/${eventoId}`, "layout");
    return "Cortesía eliminada.";
  });
}
