import { notFound } from "next/navigation";
import { connection } from "next/server";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { pesos } from "@/lib/formato";
import { CabeceraEvento } from "../cabecera-evento";
import { libresPorTipo } from "../servidor";
import { crearReservaPublica } from "../acciones";
import { FormReserva } from "./form-reserva";

async function buscarEvento(slug: string) {
  const db = await getDb();
  const [ev] = await db.select().from(schema.eventos).where(eq(schema.eventos.slugReserva, slug));
  return ev ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ev = await buscarEvento(slug);
  return { title: ev ? `Reservar · ${ev.nombre}` : "Reservas" };
}

export default async function ReservarPage({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const ev = await buscarEvento(slug);
  if (!ev) notFound();

  const cerradoPorEstado = ev.estado === "cancelado" || ev.estado === "cerrado";
  if (!ev.reservasAbiertas || cerradoPorEstado) {
    return (
      <>
        <CabeceraEvento ev={ev} />
        <div className="tarjeta bg-negro/70 text-center backdrop-blur">
          <h2 className="titulo text-xl">Reservas cerradas</h2>
          <p className="mt-3 text-sm text-neutral-300">
            En este momento no estamos recibiendo reservas para este evento.
            {ev.whatsappReservas ? " Escríbenos por WhatsApp para más información." : ""}
          </p>
        </div>
      </>
    );
  }

  const db = await getDb();
  const tipos = await db
    .select()
    .from(schema.tiposMesa)
    .where(eq(schema.tiposMesa.eventoId, ev.id))
    .orderBy(asc(schema.tiposMesa.valor), asc(schema.tiposMesa.id));
  const libres = await libresPorTipo(ev.id);
  const datos = tipos
    .filter((t) => t.cantidad > 0)
    .map((t) => ({
      id: t.id,
      nombre: t.nombre,
      valor: pesos(t.valor),
      consumible: t.consumible > 0 ? pesos(t.consumible) : null,
      personas: t.personas,
      libres: libres.get(t.id) ?? 0,
    }));
  const agotado = datos.every((t) => t.libres <= 0);

  return (
    <>
      <CabeceraEvento ev={ev} />
      {datos.length === 0 || agotado ? (
        <div className="tarjeta bg-negro/70 text-center backdrop-blur">
          <h2 className="titulo text-xl">Mesas agotadas</h2>
          <p className="mt-3 text-sm text-neutral-300">Ya no quedan mesas disponibles para este evento.</p>
        </div>
      ) : (
        <>
          {ev.instruccionesPago && (
            <div className="tarjeta mb-6 border-naranja/40 bg-negro/70 backdrop-blur">
              <h2 className="titulo mb-3 text-sm">Cómo pagar</h2>
              <p className="text-sm whitespace-pre-line text-neutral-200">{ev.instruccionesPago}</p>
              <p className="mt-3 text-xs text-tenue">
                Tu mesa queda apartada al reservar y se confirma cuando verifiquemos el pago.
              </p>
            </div>
          )}
          <FormReserva action={crearReservaPublica.bind(null, slug)} tipos={datos} />
        </>
      )}
    </>
  );
}
