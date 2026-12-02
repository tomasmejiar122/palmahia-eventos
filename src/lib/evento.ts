import "server-only";
import { notFound } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

export async function obtenerEvento(idParam: string | number) {
  const id = Number(idParam);
  if (!Number.isInteger(id)) notFound();
  const db = await getDb();
  const [ev] = await db.select().from(schema.eventos).where(eq(schema.eventos.id, id));
  if (!ev) notFound();
  return ev;
}

export type Evento = Awaited<ReturnType<typeof obtenerEvento>>;

export const ESTADO_EVENTO: Record<Evento["estado"], { label: string; clase: string }> = {
  presupuesto_pendiente: { label: "Presupuesto por aprobar", clase: "bg-alerta/20 text-alerta" },
  presupuesto_aprobado: { label: "En preparación", clase: "bg-naranja/20 text-naranja" },
  presupuesto_rechazado: { label: "Presupuesto rechazado", clase: "bg-carmesi/30 text-red-300" },
  cerrado: { label: "Cerrado", clase: "bg-exito/20 text-exito" },
  cancelado: { label: "Cancelado", clase: "bg-neutral-700 text-neutral-300" },
};

/** Cifras financieras del evento: proyectado vs. ejecutado. */
export async function resumenFinanciero(eventoId: number) {
  const db = await getDb();
  const s = schema;

  const lineas = await db
    .select({
      rubroId: s.presupuestoGastos.rubroId,
      rubro: s.rubros.nombre,
      tipo: s.rubros.tipo,
      presupuestado: sql<number>`sum(${s.presupuestoGastos.valor})::bigint`,
    })
    .from(s.presupuestoGastos)
    .innerJoin(s.rubros, eq(s.rubros.id, s.presupuestoGastos.rubroId))
    .where(eq(s.presupuestoGastos.eventoId, eventoId))
    .groupBy(s.presupuestoGastos.rubroId, s.rubros.nombre, s.rubros.tipo);

  const ejecutadoRows = await db
    .select({ rubroId: s.gastos.rubroId, ejecutado: sql<number>`sum(${s.gastos.valor})::bigint` })
    .from(s.gastos)
    .where(eq(s.gastos.eventoId, eventoId))
    .groupBy(s.gastos.rubroId);

  const cortesiasRow = await db
    .select({ total: sql<number>`coalesce(sum(${s.cortesias.costo} * ${s.cortesias.cantidad}),0)::bigint` })
    .from(s.cortesias)
    .where(eq(s.cortesias.eventoId, eventoId));

  const rubrosTodos = await db.select().from(s.rubros);
  const porRubro = new Map<number, { rubroId: number; rubro: string; tipo: string; presupuestado: number; ejecutado: number }>();
  for (const l of lineas) {
    porRubro.set(l.rubroId, { rubroId: l.rubroId, rubro: l.rubro, tipo: l.tipo, presupuestado: Number(l.presupuestado), ejecutado: 0 });
  }
  for (const e of ejecutadoRows) {
    const r = porRubro.get(e.rubroId);
    if (r) r.ejecutado = Number(e.ejecutado);
    else {
      const info = rubrosTodos.find((x) => x.id === e.rubroId);
      porRubro.set(e.rubroId, {
        rubroId: e.rubroId,
        rubro: info?.nombre ?? "—",
        tipo: info?.tipo ?? "variable",
        presupuestado: 0,
        ejecutado: Number(e.ejecutado),
      });
    }
  }

  const ingresos = await db.select().from(s.presupuestoIngresos).where(eq(s.presupuestoIngresos.eventoId, eventoId));
  const patrocinios = await db
    .select()
    .from(s.patrocinadores)
    .where(and(eq(s.patrocinadores.eventoId, eventoId), eq(s.patrocinadores.estado, "aprobado")));

  const [cierre] = await db.select().from(s.cierres).where(eq(s.cierres.eventoId, eventoId));

  const [pos] = await db
    .select({ total: sql<number>`coalesce(sum(${s.pedidos.total}),0)::bigint`, n: sql<number>`count(*)::int` })
    .from(s.pedidos)
    .where(and(eq(s.pedidos.eventoId, eventoId), eq(s.pedidos.anulado, false)));

  const [reservasRow] = await db
    .select({
      total: sql<number>`coalesce(sum(${s.reservas.valor}),0)::bigint`,
      personas: sql<number>`coalesce(sum(${s.reservas.personas}),0)::int`,
    })
    .from(s.reservas)
    .where(and(eq(s.reservas.eventoId, eventoId), eq(s.reservas.estado, "confirmada")));

  const [aforoRow] = await db
    .select({ n: sql<number>`coalesce(sum(${s.ingresosAforo.cantidad}),0)::int` })
    .from(s.ingresosAforo)
    .where(eq(s.ingresosAforo.eventoId, eventoId));

  const rubros = [...porRubro.values()].sort((a, b) => (a.tipo === b.tipo ? a.rubro.localeCompare(b.rubro) : a.tipo === "fijo" ? -1 : 1));
  const gastoPresupuestado = rubros.reduce((a, r) => a + r.presupuestado, 0);
  const gastoEjecutado = rubros.reduce((a, r) => a + r.ejecutado, 0);
  const ingresoProyectado = ingresos.reduce((a, i) => a + i.valor, 0);
  const patrocinioAprobado = patrocinios.reduce((a, p) => a + p.aprobadoDinero + p.aprobadoProducto, 0);
  const ventasReales = cierre
    ? cierre.ventasEfectivo + cierre.ventasTarjeta + cierre.ventasTransferencia + cierre.ventasOtros
    : 0;
  const boleteriaReal = cierre?.boleteriaReal ?? 0;
  const ingresoReal = ventasReales + boleteriaReal + patrocinioAprobado;
  const cortesias = Number(cortesiasRow[0]?.total ?? 0);

  return {
    rubros,
    ingresos,
    patrocinios,
    cierre: cierre ?? null,
    gastoPresupuestado,
    gastoEjecutado,
    ingresoProyectado,
    patrocinioAprobado,
    utilidadProyectada: ingresoProyectado - gastoPresupuestado,
    ventasReales,
    boleteriaReal,
    ingresoReal,
    utilidadReal: ingresoReal - gastoEjecutado,
    cortesias,
    posTotal: Number(pos?.total ?? 0),
    posPedidos: pos?.n ?? 0,
    reservasTotal: Number(reservasRow?.total ?? 0),
    reservasPersonas: reservasRow?.personas ?? 0,
    aforoReal: aforoRow?.n ?? 0,
  };
}

export function slugEvento(nombre: string): string {
  const base = nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `${base || "evento"}-${Math.random().toString(36).slice(2, 6)}`;
}

export const LEGALIZACION_BASE = [
  { nombre: "Aforo", fotosRequeridas: 4 },
  { nombre: "Consumo", fotosRequeridas: 4 },
  { nombre: "Degustación", fotosRequeridas: 4 },
  { nombre: "Barra", fotosRequeridas: 2 },
  { nombre: "Material de servicio", fotosRequeridas: 2 },
];

export const PIEZAS_BASE = [
  "Video promo",
  "Flyer",
  "Historias promocionales",
  "Combos de cumpleaños",
  "Combos de reservas",
];
