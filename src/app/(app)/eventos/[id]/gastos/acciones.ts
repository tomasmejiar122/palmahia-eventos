"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requerirPermiso } from "@/lib/sesion";
import { ejecutar, type Resultado } from "@/lib/accion";
import { aNumero, pesos, texto, textoOpcional } from "@/lib/formato";
import { guardarArchivo } from "@/lib/archivos";
import { crearTarea, cerrarTareas } from "@/lib/tareas";
import { obtenerEvento } from "@/lib/evento";

async function disponibleRubro(eventoId: number, rubroId: number) {
  const db = await getDb();
  const [p] = await db
    .select({ v: sql<number>`coalesce(sum(${schema.presupuestoGastos.valor}),0)::bigint` })
    .from(schema.presupuestoGastos)
    .where(and(eq(schema.presupuestoGastos.eventoId, eventoId), eq(schema.presupuestoGastos.rubroId, rubroId)));
  const [e] = await db
    .select({ v: sql<number>`coalesce(sum(${schema.gastos.valor}),0)::bigint` })
    .from(schema.gastos)
    .where(and(eq(schema.gastos.eventoId, eventoId), eq(schema.gastos.rubroId, rubroId)));
  return Number(p?.v ?? 0) - Number(e?.v ?? 0);
}

export async function registrarGasto(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirPermiso("registrar_gasto");
    const ev = await obtenerEvento(eventoId);
    if (ev.estado === "presupuesto_pendiente" || ev.estado === "presupuesto_rechazado")
      throw new Error("El presupuesto debe estar aprobado para ejecutar gastos.");
    const db = await getDb();

    const rubroId = Number(fd.get("rubroId"));
    const descripcion = texto(fd.get("descripcion"));
    const proveedor = textoOpcional(fd.get("proveedor"));
    const valor = aNumero(fd.get("valor"));
    const justificacion = textoOpcional(fd.get("justificacion"));
    const fueraPresupuesto = fd.get("fuera") === "on";
    if (!rubroId || !descripcion || valor <= 0) throw new Error("Selecciona el rubro, describe el gasto y escribe el valor.");

    const [rubro] = await db.select().from(schema.rubros).where(eq(schema.rubros.id, rubroId));
    if (!rubro) throw new Error("Rubro inválido.");
    if (u.rol === "mercadeo" && rubro.tipo !== "variable")
      throw new Error("Desde mercadeo solo puedes registrar gastos de rubros variables (mercadeo y experiencia).");

    const disponible = await disponibleRubro(eventoId, rubroId);
    const excede = valor > disponible;

    if (excede || fueraPresupuesto) {
      if (!justificacion)
        throw new Error(
          excede
            ? `Este gasto supera lo disponible en "${rubro.nombre}" (disponible ${pesos(Math.max(0, disponible))}). Escribe la justificación para enviarlo a aprobación de Valentina.`
            : "Escribe la justificación de la solicitud por fuera del presupuesto.",
        );
      const facturaUrl = await guardarArchivo(fd.get("factura"), `eventos/${eventoId}/facturas`);
      const [sol] = await db
        .insert(schema.solicitudes)
        .values({ eventoId, rubroId, descripcion, proveedor, justificacion, valor, facturaUrl, solicitadoPor: u.id })
        .returning({ id: schema.solicitudes.id });
      await crearTarea({
        eventoId,
        titulo: `Aprobar gasto por fuera del presupuesto: ${descripcion} (${pesos(valor)})`,
        rol: "admin",
        clave: `solicitud_${sol.id}`,
        link: `/aprobaciones`,
      });
      revalidatePath(`/eventos/${eventoId}`, "layout");
      return "Enviado a aprobación de Valentina como gasto por fuera del presupuesto.";
    }

    const facturaUrl = await guardarArchivo(fd.get("factura"), `eventos/${eventoId}/facturas`);
    await db.insert(schema.gastos).values({ eventoId, rubroId, descripcion, proveedor, valor, facturaUrl, registradoPor: u.id });
    revalidatePath(`/eventos/${eventoId}`, "layout");
    return "Gasto registrado.";
  });
}

export async function adjuntarFactura(gastoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("registrar_gasto");
    const db = await getDb();
    const [g] = await db.select().from(schema.gastos).where(eq(schema.gastos.id, gastoId));
    if (!g) throw new Error("Gasto no encontrado.");
    const url = await guardarArchivo(fd.get("factura"), `eventos/${g.eventoId}/facturas`);
    if (!url) throw new Error("Selecciona el archivo de la factura.");
    await db.update(schema.gastos).set({ facturaUrl: url }).where(eq(schema.gastos.id, gastoId));
    revalidatePath(`/eventos/${g.eventoId}`, "layout");
    return "Factura adjuntada.";
  });
}

export async function eliminarGasto(gastoId: number, _prev: Resultado, _fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirPermiso("registrar_gasto");
    const db = await getDb();
    const [g] = await db.select().from(schema.gastos).where(eq(schema.gastos.id, gastoId));
    if (!g) throw new Error("Gasto no encontrado.");
    if (u.rol !== "admin" && g.registradoPor !== u.id) throw new Error("Solo quien lo registró o Valentina pueden eliminarlo.");
    await db.delete(schema.gastos).where(eq(schema.gastos.id, gastoId));
    revalidatePath(`/eventos/${g.eventoId}`, "layout");
    return "Gasto eliminado.";
  });
}

export async function resolverSolicitud(solicitudId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirPermiso("aprobar_solicitud");
    const db = await getDb();
    const [s] = await db.select().from(schema.solicitudes).where(eq(schema.solicitudes.id, solicitudId));
    if (!s) throw new Error("Solicitud no encontrada.");
    if (s.estado !== "pendiente") throw new Error("Esta solicitud ya fue resuelta.");
    const aprobar = fd.get("decision") === "aprobar";
    const comentario = textoOpcional(fd.get("comentario"));
    await db
      .update(schema.solicitudes)
      .set({ estado: aprobar ? "aprobada" : "rechazada", comentario, resueltoPor: u.id, resueltoEn: new Date() })
      .where(eq(schema.solicitudes.id, solicitudId));
    if (aprobar) {
      await db.insert(schema.gastos).values({
        eventoId: s.eventoId,
        rubroId: s.rubroId,
        descripcion: s.descripcion,
        proveedor: s.proveedor,
        valor: s.valor,
        facturaUrl: s.facturaUrl,
        solicitudId: s.id,
        registradoPor: s.solicitadoPor,
      });
    }
    await cerrarTareas(s.eventoId, `solicitud_${s.id}`, u.id);
    if (s.solicitadoPor)
      await crearTarea({
        eventoId: s.eventoId,
        titulo: `${aprobar ? "Aprobada" : "Rechazada"}: ${s.descripcion} (${pesos(s.valor)})`,
        descripcion: comentario ?? undefined,
        usuarioId: s.solicitadoPor,
        link: `/eventos/${s.eventoId}/gastos`,
      });
    revalidatePath("/", "layout");
    return aprobar ? "Solicitud aprobada: el gasto quedó registrado." : "Solicitud rechazada.";
  });
}
