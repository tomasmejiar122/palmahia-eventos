import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { hoyISO } from "@/lib/formato";
import type { Evento } from "@/lib/evento";

function sumarDias(iso: string, n: number): string {
  const d = new Date(iso.slice(0, 10) + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Fechas (Bogotá) en que un evento cuenta como activo para el PoS: ayer, hoy y mañana. */
export function ventanaActiva(): string[] {
  const hoy = hoyISO();
  return [sumarDias(hoy, -1), hoy, sumarDias(hoy, 1)];
}

export function esActivo(ev: Pick<Evento, "estado" | "fecha">): boolean {
  return ev.estado === "presupuesto_aprobado" && ventanaActiva().includes(ev.fecha.slice(0, 10));
}

export async function eventosActivos() {
  const db = await getDb();
  return db
    .select()
    .from(schema.eventos)
    .where(and(eq(schema.eventos.estado, "presupuesto_aprobado"), inArray(schema.eventos.fecha, ventanaActiva())))
    .orderBy(asc(schema.eventos.fecha), asc(schema.eventos.horaInicio));
}

/** Carta del evento: productos, bloques y precios de lista. */
export async function cartaEvento(eventoId: number) {
  const db = await getDb();
  const s = schema;
  const productos = await db
    .select({
      id: s.productos.id,
      nombre: s.productos.nombre,
      categoria: s.productos.categoria,
      precioBase: s.productos.precioBase,
      orden: s.productos.orden,
    })
    .from(s.productos)
    .where(eq(s.productos.eventoId, eventoId))
    .orderBy(asc(s.productos.orden), asc(s.productos.id));
  const bloques = await db.select().from(s.bloquesPrecio).where(eq(s.bloquesPrecio.eventoId, eventoId));
  const preciosBloque = bloques.length
    ? await db
        .select({ bloqueId: s.preciosBloque.bloqueId, productoId: s.preciosBloque.productoId, precio: s.preciosBloque.precio })
        .from(s.preciosBloque)
        .where(
          inArray(
            s.preciosBloque.bloqueId,
            bloques.map((b) => b.id),
          ),
        )
    : [];
  return { productos, bloques, preciosBloque };
}

/** Reservas confirmadas con su mesa y lo consumido (pedidos no anulados). */
export async function reservasConConsumo(eventoId: number) {
  const db = await getDb();
  const s = schema;
  const reservas = await db
    .select({
      id: s.reservas.id,
      nombre: s.reservas.nombre,
      codigo: s.reservas.codigo,
      personas: s.reservas.personas,
      consumible: s.reservas.consumible,
      mesa: s.mesas.etiqueta,
    })
    .from(s.reservas)
    .leftJoin(s.mesas, eq(s.mesas.id, s.reservas.mesaId))
    .where(and(eq(s.reservas.eventoId, eventoId), eq(s.reservas.estado, "confirmada")))
    .orderBy(asc(s.mesas.etiqueta), asc(s.reservas.nombre));
  const consumos = await db
    .select({ reservaId: s.pedidos.reservaId, total: sql<number>`coalesce(sum(${s.pedidos.total}),0)::bigint` })
    .from(s.pedidos)
    .where(and(eq(s.pedidos.eventoId, eventoId), eq(s.pedidos.anulado, false)))
    .groupBy(s.pedidos.reservaId);
  const porReserva = new Map(consumos.filter((c) => c.reservaId != null).map((c) => [c.reservaId!, Number(c.total)]));
  return reservas.map((r) => {
    const consumido = porReserva.get(r.id) ?? 0;
    return { ...r, consumido, excedente: Math.max(0, consumido - r.consumible) };
  });
}

export type ReservaPos = Awaited<ReturnType<typeof reservasConConsumo>>[number];
