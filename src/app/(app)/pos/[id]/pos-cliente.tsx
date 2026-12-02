"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { pesos } from "@/lib/formato";
import type { DatosPedido, ResultadoPedido, Ticket } from "./tipos";

type ProductoPos = { id: number; nombre: string; categoria: string; precio: number; precioBase: number };
type ReservaPos = {
  id: number;
  nombre: string;
  mesa: string | null;
  personas: number;
  consumible: number;
  consumido: number;
  excedente: number;
};

export function PosCliente({
  bloque,
  hora,
  productos,
  reservas,
  registrar,
}: {
  bloque: { nombre: string; horaInicio: string; fin: string | null } | null;
  hora: string;
  productos: ProductoPos[];
  reservas: ReservaPos[];
  registrar: (datos: DatosPedido) => Promise<ResultadoPedido>;
}) {
  const router = useRouter();
  const [cant, setCant] = useState<Record<number, number>>({});
  const [tipo, setTipo] = useState<"reserva" | "libre">(reservas.length ? "reserva" : "libre");
  const [reservaId, setReservaId] = useState("");
  const [mesa, setMesa] = useState("");
  const [notas, setNotas] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [pendiente, iniciar] = useTransition();

  // Refresca precios / bloque vigente y consumos cada minuto (no borra el pedido en curso).
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 60_000);
    return () => clearInterval(t);
  }, [router]);

  const porCategoria = useMemo(() => {
    const m = new Map<string, ProductoPos[]>();
    for (const p of productos) m.set(p.categoria, [...(m.get(p.categoria) ?? []), p]);
    return [...m.entries()];
  }, [productos]);

  const lineas = productos.filter((p) => (cant[p.id] ?? 0) > 0).map((p) => ({ ...p, cantidad: cant[p.id] }));
  const total = lineas.reduce((a, l) => a + l.cantidad * l.precio, 0);
  const unidades = lineas.reduce((a, l) => a + l.cantidad, 0);
  const reserva = reservas.find((r) => String(r.id) === reservaId) ?? null;

  const cambiar = (id: number, d: number) =>
    setCant((c) => {
      const n = Math.max(0, Math.min(200, (c[id] ?? 0) + d));
      const nuevo = { ...c };
      if (n === 0) delete nuevo[id];
      else nuevo[id] = n;
      return nuevo;
    });

  const enviar = () => {
    setError(null);
    if (!lineas.length) return setError("Agrega al menos un producto.");
    if (tipo === "reserva" && !reservaId) return setError("Elige la reserva a la que se carga el pedido.");
    if (tipo === "libre" && !mesa.trim()) return setError("Escribe la mesa o el nombre del cliente.");
    iniciar(async () => {
      const r = await registrar({
        items: lineas.map((l) => ({ productoId: l.id, cantidad: l.cantidad })),
        reservaId: tipo === "reserva" ? Number(reservaId) : null,
        mesa: tipo === "libre" ? mesa : null,
        notas,
      });
      if ("error" in r) {
        setError(r.error);
        return;
      }
      setTicket(r.ticket);
      setCant({});
      setNotas("");
      setReservaId("");
      setMesa("");
      router.refresh();
    });
  };

  return (
    <div>
      {/* Bloque vigente */}
      <div className="degradado mb-4 rounded-2xl p-4">
        <p className="text-xs font-semibold tracking-wider text-white/80 uppercase">Precios vigentes · {hora}</p>
        <p className="titulo mt-1 text-2xl">{bloque ? bloque.nombre : "Precio base"}</p>
        {bloque && (
          <p className="mt-1 text-sm text-white/80">
            Desde {bloque.horaInicio}
            {bloque.fin ? ` hasta ${bloque.fin}` : " en adelante"}
          </p>
        )}
      </div>

      {/* A quién se carga */}
      <section className="tarjeta mb-4">
        <p className="etiqueta mb-2">¿A quién se le carga?</p>
        <div className="mb-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            className={tipo === "reserva" ? "boton" : "boton-sec"}
            onClick={() => setTipo("reserva")}
            disabled={!reservas.length}
          >
            Reserva
          </button>
          <button type="button" className={tipo === "libre" ? "boton" : "boton-sec"} onClick={() => setTipo("libre")}>
            Mesa / cliente libre
          </button>
        </div>
        {tipo === "reserva" ? (
          <>
            <select className="campo py-3 text-base" value={reservaId} onChange={(e) => setReservaId(e.target.value)}>
              <option value="">Elige la reserva…</option>
              {reservas.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.mesa ? `${r.mesa} · ` : "Sin mesa · "}
                  {r.nombre}
                </option>
              ))}
            </select>
            {reserva && (
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
                <div className="rounded-xl bg-grafito p-2">
                  <p className="text-[11px] text-tenue uppercase">Consumible</p>
                  <p className="font-bold">{pesos(reserva.consumible)}</p>
                </div>
                <div className="rounded-xl bg-grafito p-2">
                  <p className="text-[11px] text-tenue uppercase">Consumido</p>
                  <p className="font-bold">{pesos(reserva.consumido)}</p>
                </div>
                <div className="rounded-xl bg-grafito p-2">
                  <p className="text-[11px] text-tenue uppercase">Por encima</p>
                  <p className={`font-bold ${reserva.excedente > 0 ? "text-naranja" : ""}`}>{pesos(reserva.excedente)}</p>
                </div>
                {total > 0 && (
                  <p className="col-span-3 text-xs text-tenue">
                    Con este pedido: {pesos(reserva.consumido + total)}
                    {reserva.consumido + total > reserva.consumible
                      ? ` · ${pesos(reserva.consumido + total - reserva.consumible)} por encima del consumible`
                      : ` · quedan ${pesos(reserva.consumible - reserva.consumido - total)} de consumible`}
                  </p>
                )}
              </div>
            )}
          </>
        ) : (
          <input
            className="campo py-3 text-base"
            value={mesa}
            onChange={(e) => setMesa(e.target.value)}
            placeholder="Ej.: Barra 3, Mesa 12, Juan Pérez"
          />
        )}
      </section>

      {/* Productos */}
      {productos.length === 0 ? (
        <p className="rounded-xl border border-dashed border-linea p-6 text-center text-sm text-tenue">
          Este evento no tiene carta cargada.
        </p>
      ) : (
        porCategoria.map(([categoria, items]) => (
          <section key={categoria} className="mb-5">
            <h2 className="etiqueta mb-2">{categoria}</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {items.map((p) => {
                const n = cant[p.id] ?? 0;
                return (
                  <div
                    key={p.id}
                    className={`flex flex-col rounded-2xl border p-3 transition ${
                      n > 0 ? "border-naranja bg-naranja/10" : "border-linea bg-carbon"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => cambiar(p.id, 1)}
                      className="min-h-16 flex-1 text-left active:scale-[.98]"
                    >
                      <span className="block leading-tight font-semibold">{p.nombre}</span>
                      <span className="mt-1 block text-lg font-extrabold text-naranja">{pesos(p.precio)}</span>
                      {p.precio !== p.precioBase && (
                        <span className="block text-[11px] text-tenue line-through">{pesos(p.precioBase)}</span>
                      )}
                    </button>
                    <div className="mt-2 flex items-center justify-between gap-1">
                      <button
                        type="button"
                        aria-label={`Quitar ${p.nombre}`}
                        onClick={() => cambiar(p.id, -1)}
                        disabled={n === 0}
                        className="h-11 w-11 rounded-full border border-linea text-xl font-bold disabled:opacity-30"
                      >
                        −
                      </button>
                      <span className="min-w-8 text-center text-lg font-bold">{n}</span>
                      <button
                        type="button"
                        aria-label={`Agregar ${p.nombre}`}
                        onClick={() => cambiar(p.id, 1)}
                        className="h-11 w-11 rounded-full bg-naranja text-xl font-bold text-white"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))
      )}

      {/* Resumen del pedido */}
      {lineas.length > 0 && (
        <section className="tarjeta mb-4">
          <p className="etiqueta mb-2">Pedido</p>
          <ul className="divide-y divide-linea/60 text-sm">
            {lineas.map((l) => (
              <li key={l.id} className="flex justify-between gap-2 py-1.5">
                <span>
                  {l.cantidad} × {l.nombre}
                </span>
                <span className="font-semibold">{pesos(l.cantidad * l.precio)}</span>
              </li>
            ))}
          </ul>
          <input
            className="campo mt-3"
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            placeholder="Notas (opcional)"
          />
          <p className="mt-2 text-xs text-tenue">El precio final se confirma al registrar, según la hora del servidor.</p>
        </section>
      )}

      {/* Barra inferior */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-linea bg-negro/95 px-4 py-3 backdrop-blur md:left-64">
        {error && (
          <p className="mb-2 rounded-lg border border-carmesi/60 bg-carmesi/20 px-3 py-2 text-sm text-red-200">{error}</p>
        )}
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <div className="flex-1">
            <p className="text-xs text-tenue">
              {unidades} {unidades === 1 ? "producto" : "productos"}
            </p>
            <p className="text-2xl font-extrabold">{pesos(total)}</p>
          </div>
          {lineas.length > 0 && (
            <button type="button" className="boton-sec" onClick={() => setCant({})} disabled={pendiente}>
              Limpiar
            </button>
          )}
          <button
            type="button"
            className="boton px-6 py-3 text-base"
            onClick={enviar}
            disabled={pendiente || lineas.length === 0}
          >
            {pendiente ? "Registrando…" : "Registrar pedido"}
          </button>
        </div>
      </div>

      {/* Ticket */}
      {ticket && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" role="dialog">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 font-mono text-sm text-black">
            <p className="text-center text-xs tracking-widest uppercase">Palmahía · registro interno</p>
            <p className="mt-1 text-center text-3xl font-extrabold">#{ticket.numero}</p>
            <p className="text-center font-semibold">{ticket.destino}</p>
            <p className="text-center text-xs">
              {ticket.hora}
              {ticket.bloque ? ` · ${ticket.bloque}` : ""}
            </p>
            <div className="my-3 border-t border-dashed border-black/40" />
            <ul className="space-y-1">
              {ticket.items.map((i, k) => (
                <li key={k} className="flex justify-between gap-2">
                  <span>
                    {i.cantidad} × {i.nombre}
                  </span>
                  <span>{pesos(i.cantidad * i.precioUnitario)}</span>
                </li>
              ))}
            </ul>
            <div className="my-3 border-t border-dashed border-black/40" />
            <p className="flex justify-between text-lg font-extrabold">
              <span>Total</span>
              <span>{pesos(ticket.total)}</span>
            </p>
            {ticket.notas && <p className="mt-2 text-xs">Notas: {ticket.notas}</p>}
            <p className="mt-2 text-xs">Registró: {ticket.registradoPor}</p>
            <p className="mt-1 text-[10px]">No es factura ni comprobante de pago.</p>
            <button
              type="button"
              onClick={() => setTicket(null)}
              className="mt-4 w-full rounded-full bg-black py-3 font-sans font-bold text-white"
            >
              Nuevo pedido
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
