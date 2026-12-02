"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { getDb, schema } from "@/db";
import { requerirPermiso, requerirUsuario } from "@/lib/sesion";
import { ejecutar, type Resultado } from "@/lib/accion";
import { obtenerEvento } from "@/lib/evento";
import { horaActualBogota } from "@/lib/formato";
import { preciosALaHora } from "@/lib/precios";
import { cartaEvento, esActivo } from "../datos";
import type { DatosPedido, ResultadoPedido } from "./tipos";

function refrescar(eventoId: number) {
  revalidatePath(`/pos/${eventoId}`);
  revalidatePath(`/eventos/${eventoId}`, "layout");
}

export async function registrarPedido(eventoId: number, datos: DatosPedido): Promise<ResultadoPedido> {
  try {
    const u = await requerirPermiso("usar_pos");
    const ev = await obtenerEvento(eventoId);
    if (!esActivo(ev) && u.rol !== "admin") throw new Error("Este evento no está activo en el PoS.");

    // Agrupa cantidades por producto y valida
    const cantidades = new Map<number, number>();
    for (const it of datos.items ?? []) {
      const pid = Number(it.productoId);
      const cant = Math.trunc(Number(it.cantidad));
      if (!Number.isInteger(pid) || !Number.isFinite(cant) || cant <= 0) continue;
      cantidades.set(pid, (cantidades.get(pid) ?? 0) + cant);
    }
    if (cantidades.size === 0) throw new Error("El pedido está vacío.");
    for (const c of cantidades.values()) if (c > 200) throw new Error("Revisa las cantidades: hay una muy alta.");

    const db = await getDb();
    const s = schema;

    // A quién se le carga
    let reservaId: number | null = null;
    let mesa: string | null = null;
    let destino = "";
    if (datos.reservaId) {
      const [r] = await db
        .select({ id: s.reservas.id, nombre: s.reservas.nombre, mesa: s.mesas.etiqueta })
        .from(s.reservas)
        .leftJoin(s.mesas, eq(s.mesas.id, s.reservas.mesaId))
        .where(
          and(
            eq(s.reservas.id, Number(datos.reservaId)),
            eq(s.reservas.eventoId, eventoId),
            eq(s.reservas.estado, "confirmada"),
          ),
        );
      if (!r) throw new Error("La reserva no existe o no está confirmada.");
      reservaId = r.id;
      mesa = r.mesa ?? null;
      destino = r.mesa ? `${r.mesa} · ${r.nombre}` : r.nombre;
    } else {
      mesa = String(datos.mesa ?? "").trim().slice(0, 80) || null;
      if (!mesa) throw new Error("Indica la reserva o escribe la mesa / cliente.");
      destino = mesa;
    }

    // Precios recalculados en el servidor con la hora de Bogotá
    const carta = await cartaEvento(eventoId);
    const hora = horaActualBogota();
    const { bloque, productos } = preciosALaHora({
      bloques: carta.bloques,
      preciosBloque: carta.preciosBloque,
      productos: carta.productos,
      hora,
      horaInicioEvento: ev.horaInicio,
    });
    const porId = new Map(productos.map((p) => [p.id, p]));
    const items = [...cantidades.entries()].map(([pid, cantidad]) => {
      const p = porId.get(pid);
      if (!p) throw new Error("Hay un producto que ya no está en la carta. Recarga la pantalla.");
      return { productoId: p.id, nombre: p.nombre, cantidad, precioUnitario: p.precio, bloque: bloque?.nombre ?? null };
    });
    const total = items.reduce((a, i) => a + i.cantidad * i.precioUnitario, 0);
    const notas = String(datos.notas ?? "").trim().slice(0, 300) || null;

    const [pedido] = await db
      .insert(s.pedidos)
      .values({
        eventoId,
        numero: sql<number>`(select coalesce(max(${s.pedidos.numero}), 0) + 1 from ${s.pedidos} where ${s.pedidos.eventoId} = ${eventoId})`,
        reservaId,
        mesa,
        total,
        notas,
        registradoPor: u.id,
      })
      .returning({ id: s.pedidos.id, numero: s.pedidos.numero, createdAt: s.pedidos.createdAt });
    await db.insert(s.pedidoItems).values(items.map((i) => ({ ...i, pedidoId: pedido.id })));

    refrescar(eventoId);
    return {
      ok: `Pedido #${pedido.numero} registrado.`,
      ticket: {
        numero: pedido.numero,
        destino,
        bloque: bloque?.nombre ?? null,
        hora,
        registradoPor: u.nombre,
        total,
        notas,
        items: items.map((i) => ({ nombre: i.nombre, cantidad: i.cantidad, precioUnitario: i.precioUnitario })),
      },
    };
  } catch (e) {
    unstable_rethrow(e);
    return { error: e instanceof Error ? e.message : "No se pudo registrar el pedido." };
  }
}

export async function anularPedido(
  eventoId: number,
  pedidoId: number,
  _prev: Resultado,
  _fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirUsuario();
    if (u.rol !== "admin" && u.rol !== "mercadeo") throw new Error("Solo administración o mercadeo pueden anular pedidos.");
    const db = await getDb();
    const [p] = await db
      .update(schema.pedidos)
      .set({ anulado: true })
      .where(and(eq(schema.pedidos.id, pedidoId), eq(schema.pedidos.eventoId, eventoId)))
      .returning({ numero: schema.pedidos.numero });
    if (!p) throw new Error("Pedido no encontrado.");
    refrescar(eventoId);
    return `Pedido #${p.numero} anulado.`;
  });
}
