import Link from "next/link";
import { redirect } from "next/navigation";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { obtenerEvento } from "@/lib/evento";
import { fechaLarga, hora, horaActualBogota, pesos } from "@/lib/formato";
import { finDeBloque, ordenarBloques, preciosALaHora } from "@/lib/precios";
import { Chip, Seccion, Vacio } from "@/components/ui";
import { Enviar, FormAccion } from "@/components/form-accion";
import { cartaEvento, esActivo, reservasConConsumo } from "../datos";
import { anularPedido, registrarPedido } from "./acciones";
import { PosCliente } from "./pos-cliente";

export const metadata = { title: "PoS" };

export default async function PosEventoPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requerirUsuario();
  if (!puede(u.rol, "usar_pos")) redirect("/");
  const { id } = await params;
  const ev = await obtenerEvento(id);
  const activo = esActivo(ev);
  const puedeAnular = u.rol === "admin" || u.rol === "mercadeo";

  const volver = (
    <Link href="/pos" className="text-sm font-semibold text-naranja">
      ← Eventos activos
    </Link>
  );

  if (!activo && u.rol !== "admin") {
    return (
      <div className="space-y-4">
        {volver}
        <Vacio>Este evento no está activo en el PoS (debe estar aprobado y ser de ayer, hoy o mañana).</Vacio>
      </div>
    );
  }

  const db = await getDb();
  const s = schema;
  const carta = await cartaEvento(ev.id);
  const horaAhora = horaActualBogota();
  const { bloque, productos } = preciosALaHora({
    bloques: carta.bloques,
    preciosBloque: carta.preciosBloque,
    productos: carta.productos,
    hora: horaAhora,
    horaInicioEvento: ev.horaInicio,
  });
  const ordenados = ordenarBloques(carta.bloques, ev.horaInicio);
  const iBloque = bloque ? ordenados.findIndex((b) => b.id === bloque.id) : -1;
  const reservas = await reservasConConsumo(ev.id);

  const pedidos = await db
    .select({
      id: s.pedidos.id,
      numero: s.pedidos.numero,
      total: s.pedidos.total,
      mesa: s.pedidos.mesa,
      notas: s.pedidos.notas,
      anulado: s.pedidos.anulado,
      createdAt: s.pedidos.createdAt,
      reserva: s.reservas.nombre,
      registradoPor: s.usuarios.nombre,
    })
    .from(s.pedidos)
    .leftJoin(s.reservas, eq(s.reservas.id, s.pedidos.reservaId))
    .leftJoin(s.usuarios, eq(s.usuarios.id, s.pedidos.registradoPor))
    .where(eq(s.pedidos.eventoId, ev.id))
    .orderBy(desc(s.pedidos.numero))
    .limit(30);
  const items = pedidos.length
    ? await db
        .select({
          pedidoId: s.pedidoItems.pedidoId,
          nombre: s.pedidoItems.nombre,
          cantidad: s.pedidoItems.cantidad,
        })
        .from(s.pedidoItems)
        .where(
          inArray(
            s.pedidoItems.pedidoId,
            pedidos.map((p) => p.id),
          ),
        )
    : [];
  const itemsPorPedido = new Map<number, string[]>();
  for (const i of items)
    itemsPorPedido.set(i.pedidoId, [...(itemsPorPedido.get(i.pedidoId) ?? []), `${i.cantidad} × ${i.nombre}`]);

  const totales = await db
    .select({ total: s.pedidos.total })
    .from(s.pedidos)
    .where(and(eq(s.pedidos.eventoId, ev.id), eq(s.pedidos.anulado, false)));
  const totalEvento = totales.reduce((a, p) => a + p.total, 0);

  return (
    <div className="mx-auto max-w-5xl pb-40">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          {volver}
          <h1 className="titulo mt-2 text-2xl md:text-3xl">{ev.nombre}</h1>
          <p className="mt-1 text-sm text-tenue">
            {fechaLarga(ev.fecha)} · Inicio {ev.horaInicio}
          </p>
        </div>
        {!activo && <Chip clase="bg-alerta/20 text-alerta">Evento no activo (vista de administración)</Chip>}
      </div>

      <PosCliente
        bloque={bloque ? { nombre: bloque.nombre, horaInicio: bloque.horaInicio, fin: finDeBloque(ordenados, iBloque) } : null}
        hora={horaAhora}
        productos={productos.map((p) => ({
          id: p.id,
          nombre: p.nombre,
          categoria: p.categoria,
          precio: p.precio,
          precioBase: p.precioBase,
        }))}
        reservas={reservas.map((r) => ({
          id: r.id,
          nombre: r.nombre,
          mesa: r.mesa,
          personas: r.personas,
          consumible: r.consumible,
          consumido: r.consumido,
          excedente: r.excedente,
        }))}
        registrar={registrarPedido.bind(null, ev.id)}
      />

      <div className="mt-2 space-y-6">
        <Seccion titulo="Consumo por reserva">
          {reservas.length === 0 ? (
            <Vacio>No hay reservas confirmadas.</Vacio>
          ) : (
            <div className="-mx-5 overflow-x-auto px-5">
              <table className="tabla min-w-[32rem]">
                <thead>
                  <tr>
                    <th>Reserva</th>
                    <th>Mesa</th>
                    <th className="text-right">Consumible</th>
                    <th className="text-right">Consumido</th>
                    <th className="text-right">Excedente</th>
                  </tr>
                </thead>
                <tbody>
                  {reservas.map((r) => (
                    <tr key={r.id}>
                      <td>
                        {r.nombre}
                        <span className="block text-xs text-tenue">{r.personas} personas</span>
                      </td>
                      <td>{r.mesa ?? <span className="text-tenue">Sin mesa</span>}</td>
                      <td className="text-right">{pesos(r.consumible)}</td>
                      <td className="text-right">{pesos(r.consumido)}</td>
                      <td className={`text-right font-semibold ${r.excedente > 0 ? "text-naranja" : "text-tenue"}`}>
                        {pesos(r.excedente)}
                        {r.excedente === 0 && r.consumible > r.consumido && (
                          <span className="block text-[11px] font-normal">
                            faltan {pesos(r.consumible - r.consumido)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Seccion>

        <Seccion
          titulo="Últimos pedidos"
          accion={<span className="text-sm text-tenue">Total registrado: {pesos(totalEvento)}</span>}
        >
          {pedidos.length === 0 ? (
            <Vacio>Todavía no hay pedidos.</Vacio>
          ) : (
            <ul className="divide-y divide-linea/60">
              {pedidos.map((p) => (
                <li key={p.id} className={`flex flex-wrap items-start gap-3 py-3 ${p.anulado ? "opacity-50" : ""}`}>
                  <span className="titulo w-12 text-xl text-naranja">#{p.numero}</span>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-semibold">
                      {p.reserva ? `${p.mesa ? `${p.mesa} · ` : ""}${p.reserva}` : (p.mesa ?? "—")}
                      {p.anulado && <Chip clase="ml-2 bg-carmesi/30 text-red-300">Anulado</Chip>}
                    </p>
                    <p className="text-tenue">{(itemsPorPedido.get(p.id) ?? []).join(", ")}</p>
                    {p.notas && <p className="text-xs text-tenue">Notas: {p.notas}</p>}
                    <p className="text-xs text-tenue">
                      {hora(p.createdAt)} · {p.registradoPor ?? "—"}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className={`font-bold ${p.anulado ? "line-through" : ""}`}>{pesos(p.total)}</span>
                    {puedeAnular && !p.anulado && (
                      <FormAccion
                        action={anularPedido.bind(null, ev.id, p.id)}
                        confirmar={`¿Anular el pedido #${p.numero}?`}
                        mostrarOk={false}
                      >
                        <Enviar className="boton-mini" pendiente="…">
                          Anular
                        </Enviar>
                      </FormAccion>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Seccion>
      </div>
    </div>
  );
}
