"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requerirPermiso, requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { ejecutar, type Resultado } from "@/lib/accion";
import { aNumero, texto, textoOpcional } from "@/lib/formato";
import { restarDias, restarDiasHabiles } from "@/lib/festivos";
import { crearTarea, cerrarTareas } from "@/lib/tareas";
import { LEGALIZACION_BASE, PIEZAS_BASE, obtenerEvento, slugEvento } from "@/lib/evento";

type DatosPresupuesto = {
  nombre: string;
  fecha: string;
  lugar: string;
  horaInicio: string;
  horaEntradaPersonal: string;
  aforoProyectado: number;
  requierePermiso: boolean;
  gastos: { rubroId: number; descripcion: string | null; valor: number }[];
  ingresos: { tipo: "mercancia" | "boleteria" | "otro"; descripcion: string | null; valor: number }[];
  patrocinadores: string[];
};

function leerPresupuesto(fd: FormData): DatosPresupuesto {
  const nombre = texto(fd.get("nombre"));
  const fecha = texto(fd.get("fecha"));
  const lugar = texto(fd.get("lugar"));
  const horaInicio = texto(fd.get("horaInicio"));
  const horaEntradaPersonal = texto(fd.get("horaEntradaPersonal"));
  if (!nombre || !fecha || !lugar || !horaInicio || !horaEntradaPersonal)
    throw new Error("Completa nombre, fecha, lugar, hora de inicio y hora de entrada del personal.");

  const rubrosG = fd.getAll("gasto_rubro");
  const descG = fd.getAll("gasto_desc");
  const valG = fd.getAll("gasto_valor");
  const gastos = rubrosG
    .map((r, i) => ({ rubroId: Number(r), descripcion: textoOpcional(descG[i]), valor: aNumero(valG[i]) }))
    .filter((g) => g.rubroId > 0 && g.valor > 0);

  const tiposI = fd.getAll("ingreso_tipo");
  const descI = fd.getAll("ingreso_desc");
  const valI = fd.getAll("ingreso_valor");
  const ingresos = tiposI
    .map((t, i) => ({
      tipo: String(t) as DatosPresupuesto["ingresos"][number]["tipo"],
      descripcion: textoOpcional(descI[i]),
      valor: aNumero(valI[i]),
    }))
    .filter((x) => ["mercancia", "boleteria", "otro"].includes(x.tipo) && x.valor > 0);

  const patrocinadores = fd
    .getAll("patrocinador")
    .map((p) => texto(p))
    .filter(Boolean);

  return {
    nombre,
    fecha,
    lugar,
    horaInicio,
    horaEntradaPersonal,
    aforoProyectado: aNumero(fd.get("aforoProyectado")),
    requierePermiso: fd.get("requierePermiso") === "si",
    gastos,
    ingresos,
    patrocinadores,
  };
}

async function tareaPermiso(eventoId: number, fecha: string) {
  await crearTarea({
    eventoId,
    titulo: "Enviar solicitud de permiso de espacio público",
    descripcion: "Debe radicarse mínimo 20 días hábiles antes del evento.",
    rol: "produccion",
    fechaLimite: restarDiasHabiles(fecha, 20),
    clave: "permiso_espacio_publico",
    link: `/eventos/${eventoId}`,
  });
}

/** Tareas y datos que se disparan cuando el presupuesto queda aprobado */
async function alAprobar(eventoId: number) {
  const db = await getDb();
  const ev = await obtenerEvento(eventoId);

  await crearTarea({
    eventoId,
    titulo: "Montar flyer inicial del evento",
    descripcion: "Con el flyer se genera la propuesta de patrocinio para impresión.",
    rol: "diseno",
    fechaLimite: null,
    clave: "flyer_inicial",
    link: `/eventos/${eventoId}/patrocinios`,
  });

  const semanaAntes = restarDias(ev.fecha, 7);
  await crearTarea({
    eventoId,
    titulo: "Cargar promociones y carta del evento",
    descripcion: "Una semana antes: promociones, carta con precios por horario y compra mínima si aplica.",
    rol: "promociones",
    fechaLimite: semanaAntes,
    clave: "semana_previa_jeny",
    link: `/eventos/${eventoId}/semana-previa`,
  });
  await crearTarea({
    eventoId,
    titulo: "Diseñar carta y publicar promociones",
    rol: "diseno",
    fechaLimite: semanaAntes,
    clave: "semana_previa_valeria",
    link: `/eventos/${eventoId}/semana-previa`,
  });
  await crearTarea({
    eventoId,
    titulo: "Definir compra mínima (si aplica)",
    rol: "produccion",
    fechaLimite: semanaAntes,
    clave: "compra_minima",
    link: `/eventos/${eventoId}/semana-previa`,
  });
  await crearTarea({
    eventoId,
    titulo: "Configurar mesas y abrir link de reservas",
    rol: "mercadeo",
    clave: "reservas",
    link: `/eventos/${eventoId}/reservas`,
  });

  const piezas = await db
    .select({ id: schema.piezasContenido.id })
    .from(schema.piezasContenido)
    .where(eq(schema.piezasContenido.eventoId, eventoId));
  if (piezas.length === 0) {
    await db.insert(schema.piezasContenido).values(PIEZAS_BASE.map((tipo) => ({ eventoId, tipo })));
  }
}

async function guardarLineas(eventoId: number, d: DatosPresupuesto) {
  const db = await getDb();
  await db.delete(schema.presupuestoGastos).where(eq(schema.presupuestoGastos.eventoId, eventoId));
  await db.delete(schema.presupuestoIngresos).where(eq(schema.presupuestoIngresos.eventoId, eventoId));
  if (d.gastos.length) await db.insert(schema.presupuestoGastos).values(d.gastos.map((g) => ({ ...g, eventoId })));
  if (d.ingresos.length) await db.insert(schema.presupuestoIngresos).values(d.ingresos.map((g) => ({ ...g, eventoId })));
}

export async function crearEvento(_prev: Resultado, fd: FormData): Promise<Resultado> {
  let nuevoId = 0;
  const r = await ejecutar(async () => {
    const u = await requerirPermiso("crear_presupuesto");
    const d = leerPresupuesto(fd);
    const db = await getDb();
    const esAdmin = puede(u.rol, "aprobar_presupuesto");

    const [ev] = await db
      .insert(schema.eventos)
      .values({
        nombre: d.nombre,
        fecha: d.fecha,
        lugar: d.lugar,
        horaInicio: d.horaInicio,
        horaEntradaPersonal: d.horaEntradaPersonal,
        aforoProyectado: d.aforoProyectado,
        requierePermiso: d.requierePermiso,
        slugReserva: slugEvento(d.nombre),
        estado: esAdmin ? "presupuesto_aprobado" : "presupuesto_pendiente",
        creadoPor: u.id,
        aprobadoPor: esAdmin ? u.id : null,
        aprobadoEn: esAdmin ? new Date() : null,
      })
      .returning({ id: schema.eventos.id });
    nuevoId = ev.id;

    await guardarLineas(ev.id, d);
    if (d.patrocinadores.length)
      await db.insert(schema.patrocinadores).values(d.patrocinadores.map((nombre) => ({ eventoId: ev.id, nombre })));
    await db
      .insert(schema.legalizacionItems)
      .values(LEGALIZACION_BASE.map((it, i) => ({ ...it, eventoId: ev.id, orden: i })));

    if (d.requierePermiso) await tareaPermiso(ev.id, d.fecha);
    if (esAdmin) await alAprobar(ev.id);
    else
      await crearTarea({
        eventoId: ev.id,
        titulo: `Aprobar presupuesto: ${d.nombre}`,
        rol: "admin",
        clave: "aprobar_presupuesto",
        link: `/eventos/${ev.id}/presupuesto`,
      });
  });
  if (r?.error) return r;
  redirect(`/eventos/${nuevoId}`);
}

export async function actualizarPresupuesto(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("editar_presupuesto");
    const d = leerPresupuesto(fd);
    const db = await getDb();
    const antes = await obtenerEvento(eventoId);
    await db
      .update(schema.eventos)
      .set({
        nombre: d.nombre,
        fecha: d.fecha,
        lugar: d.lugar,
        horaInicio: d.horaInicio,
        horaEntradaPersonal: d.horaEntradaPersonal,
        aforoProyectado: d.aforoProyectado,
        requierePermiso: d.requierePermiso,
        estado: antes.estado === "presupuesto_rechazado" ? "presupuesto_pendiente" : antes.estado,
      })
      .where(eq(schema.eventos.id, eventoId));
    await guardarLineas(eventoId, d);
    if (d.requierePermiso) await tareaPermiso(eventoId, d.fecha);
    if (antes.estado === "presupuesto_rechazado")
      await crearTarea({
        eventoId,
        titulo: `Aprobar presupuesto (corregido): ${d.nombre}`,
        rol: "admin",
        clave: "aprobar_presupuesto",
        link: `/eventos/${eventoId}/presupuesto`,
      });
    revalidatePath(`/eventos/${eventoId}`, "layout");
    return "Presupuesto actualizado.";
  });
}

export async function aprobarPresupuesto(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirPermiso("aprobar_presupuesto");
    const db = await getDb();
    const decision = fd.get("decision");
    if (decision === "rechazar") {
      await db
        .update(schema.eventos)
        .set({ estado: "presupuesto_rechazado", motivoRechazo: textoOpcional(fd.get("motivo")) })
        .where(eq(schema.eventos.id, eventoId));
      await cerrarTareas(eventoId, "aprobar_presupuesto", u.id);
      await crearTarea({
        eventoId,
        titulo: "Corregir presupuesto rechazado",
        descripcion: textoOpcional(fd.get("motivo")) ?? undefined,
        rol: "produccion",
        clave: "corregir_presupuesto",
        link: `/eventos/${eventoId}/presupuesto`,
      });
      revalidatePath(`/eventos/${eventoId}`, "layout");
      return "Presupuesto rechazado.";
    }
    await db
      .update(schema.eventos)
      .set({ estado: "presupuesto_aprobado", aprobadoPor: u.id, aprobadoEn: new Date(), motivoRechazo: null })
      .where(eq(schema.eventos.id, eventoId));
    await cerrarTareas(eventoId, "aprobar_presupuesto", u.id);
    await cerrarTareas(eventoId, "corregir_presupuesto", u.id);
    await alAprobar(eventoId);
    revalidatePath(`/eventos/${eventoId}`, "layout");
    return "Presupuesto aprobado. Se crearon las tareas para el equipo.";
  });
}

export async function cambiarEstadoEvento(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("aprobar_presupuesto");
    const estado = String(fd.get("estado"));
    if (!["cerrado", "cancelado", "presupuesto_aprobado"].includes(estado)) throw new Error("Estado inválido.");
    const db = await getDb();
    await db
      .update(schema.eventos)
      .set({ estado: estado as "cerrado" | "cancelado" | "presupuesto_aprobado" })
      .where(eq(schema.eventos.id, eventoId));
    revalidatePath(`/eventos/${eventoId}`, "layout");
    return "Estado actualizado.";
  });
}

export async function completarTarea(tareaId: number, _prev: Resultado, _fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirUsuario();
    const db = await getDb();
    const [t] = await db.select().from(schema.tareas).where(eq(schema.tareas.id, tareaId));
    if (!t) throw new Error("Tarea no encontrada.");
    if (t.rol !== u.rol && t.usuarioId !== u.id && u.rol !== "admin") throw new Error("Esta tarea no es tuya.");
    await db
      .update(schema.tareas)
      .set({ estado: "hecha", completadaPor: u.id, completadaEn: new Date() })
      .where(eq(schema.tareas.id, tareaId));
    revalidatePath("/", "layout");
    return "Tarea completada.";
  });
}
