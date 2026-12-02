"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requerirPermiso, requerirUsuario } from "@/lib/sesion";
import { ejecutar, type Resultado } from "@/lib/accion";
import { aNumero, textoOpcional } from "@/lib/formato";

export async function guardarCierre(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirPermiso("llenar_cierre");
    const datos = {
      ventasEfectivo: aNumero(fd.get("ventasEfectivo")),
      ventasTarjeta: aNumero(fd.get("ventasTarjeta")),
      ventasTransferencia: aNumero(fd.get("ventasTransferencia")),
      ventasOtros: aNumero(fd.get("ventasOtros")),
      boleteriaReal: aNumero(fd.get("boleteriaReal")),
      costoMercanciaReal: aNumero(fd.get("costoMercanciaReal")),
      observaciones: textoOpcional(fd.get("observaciones")),
      actualizadoPor: u.id,
      actualizadoEn: new Date(),
    };
    if (Object.values(datos).some((v) => typeof v === "number" && v < 0))
      throw new Error("Los valores no pueden ser negativos.");
    const db = await getDb();
    await db
      .insert(schema.cierres)
      .values({ eventoId, ...datos })
      .onConflictDoUpdate({ target: schema.cierres.eventoId, set: datos });
    revalidatePath(`/eventos/${eventoId}`, "layout");
    return "Ejecución real guardada.";
  });
}

export async function marcarCerrado(eventoId: number, _prev: Resultado, _fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirUsuario();
    if (u.rol !== "admin") throw new Error("Solo administración puede cerrar el evento.");
    const db = await getDb();
    await db.update(schema.eventos).set({ estado: "cerrado" }).where(eq(schema.eventos.id, eventoId));
    revalidatePath(`/eventos/${eventoId}`, "layout");
    revalidatePath("/eventos");
    return "Evento marcado como cerrado.";
  });
}
