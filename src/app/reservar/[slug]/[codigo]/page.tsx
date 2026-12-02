import { notFound } from "next/navigation";
import { connection } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { pesos } from "@/lib/formato";
import { Archivo } from "@/components/ui";
import { FormAccion, Enviar } from "@/components/form-accion";
import { CabeceraEvento } from "../../cabecera-evento";
import { ESTADO_RESERVA, linkWhatsapp } from "../../estados";
import { qrDataUrl } from "../../servidor";
import { subirComprobantePublico } from "../../acciones";

export const metadata = { title: "Tu reserva" };

export default async function ReservaConfirmacionPage({
  params,
}: {
  params: Promise<{ slug: string; codigo: string }>;
}) {
  await connection();
  const { slug, codigo: codigoParam } = await params;
  const codigo = decodeURIComponent(codigoParam).toUpperCase();
  if (!/^[A-Z0-9]{4,12}$/.test(codigo)) notFound();

  const db = await getDb();
  const [ev] = await db.select().from(schema.eventos).where(eq(schema.eventos.slugReserva, slug));
  if (!ev) notFound();
  const [fila] = await db
    .select({
      r: schema.reservas,
      mesa: schema.mesas.etiqueta,
      tipo: schema.tiposMesa.nombre,
    })
    .from(schema.reservas)
    .leftJoin(schema.mesas, eq(schema.mesas.id, schema.reservas.mesaId))
    .leftJoin(schema.tiposMesa, eq(schema.tiposMesa.id, schema.mesas.tipoMesaId))
    .where(and(eq(schema.reservas.codigo, codigo), eq(schema.reservas.eventoId, ev.id)));
  if (!fila) notFound();

  const { r } = fila;
  const est = ESTADO_RESERVA[r.estado];
  const qr = await qrDataUrl(r.codigo);
  const faltaComprobante = !r.comprobanteUrl && r.estado === "pendiente_pago";
  const wa = linkWhatsapp(
    ev.whatsappReservas,
    `Hola, envío el comprobante de pago de mi reserva ${r.codigo} para ${ev.nombre} a nombre de ${r.nombre}.`,
  );

  const mensajeEstado: Record<typeof r.estado, string> = {
    pendiente_pago: "Tu mesa está apartada. Envíanos el comprobante de pago para confirmarla.",
    comprobante_recibido: "Recibimos tu comprobante. Te confirmaremos la reserva cuando verifiquemos el pago.",
    confirmada: "¡Tu reserva está confirmada! Presenta este código o el QR al llegar.",
    cancelada: "Esta reserva fue cancelada. Si crees que es un error, escríbenos por WhatsApp.",
  };

  return (
    <>
      <CabeceraEvento ev={ev} compacta />

      <div className="tarjeta bg-negro/70 text-center backdrop-blur">
        <p className="etiqueta">Código de reserva</p>
        <p className="titulo degradado-texto text-5xl tracking-widest">{r.codigo}</p>
        <div className="mt-4">
          <span className={`chip ${est.clase}`}>{est.label}</span>
        </div>
        <p className="mx-auto mt-3 max-w-sm text-sm text-neutral-300">{mensajeEstado[r.estado]}</p>

        {r.estado !== "cancelada" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={qr}
            alt={`Código QR de la reserva ${r.codigo}`}
            className="mx-auto mt-6 h-56 w-56 rounded-2xl bg-white p-2"
          />
        )}

        <dl className="mt-6 grid grid-cols-2 gap-3 text-left text-sm">
          <div className="rounded-xl bg-grafito/60 p-3">
            <dt className="etiqueta">Nombre</dt>
            <dd className="font-semibold">{r.nombre}</dd>
          </div>
          <div className="rounded-xl bg-grafito/60 p-3">
            <dt className="etiqueta">Mesa</dt>
            <dd className="font-semibold">{fila.mesa ?? fila.tipo ?? "Por asignar"}</dd>
          </div>
          <div className="rounded-xl bg-grafito/60 p-3">
            <dt className="etiqueta">Personas</dt>
            <dd className="font-semibold">{r.personas}</dd>
          </div>
          <div className="rounded-xl bg-grafito/60 p-3">
            <dt className="etiqueta">Valor</dt>
            <dd className="font-semibold">{pesos(r.valor)}</dd>
          </div>
          {r.consumible > 0 && (
            <div className="col-span-2 rounded-xl bg-grafito/60 p-3">
              <dt className="etiqueta">Consumible incluido</dt>
              <dd className="font-semibold">{pesos(r.consumible)}</dd>
            </div>
          )}
        </dl>
        <p className="mt-4 text-xs text-tenue">Guarda este enlace para consultar el estado de tu reserva.</p>
      </div>

      {faltaComprobante && (
        <div className="tarjeta mt-6 space-y-5 bg-negro/70 backdrop-blur">
          <h2 className="titulo text-sm">Envía tu comprobante</h2>
          {ev.instruccionesPago && (
            <div className="rounded-xl border border-naranja/40 p-4">
              <p className="etiqueta">Datos para el pago</p>
              <p className="text-sm whitespace-pre-line text-neutral-200">{ev.instruccionesPago}</p>
            </div>
          )}
          <FormAccion action={subirComprobantePublico.bind(null, slug, r.codigo)} className="space-y-3">
            <div>
              <label className="etiqueta" htmlFor="comprobante">Comprobante (imagen o PDF)</label>
              <input
                id="comprobante"
                name="comprobante"
                type="file"
                accept="image/*,application/pdf"
                className="campo"
                required
              />
            </div>
            <Enviar className="boton w-full" pendiente="Subiendo…">Subir comprobante</Enviar>
          </FormAccion>
          {wa && (
            <>
              <div className="flex items-center gap-3 text-xs text-tenue">
                <span className="h-px flex-1 bg-linea" /> o <span className="h-px flex-1 bg-linea" />
              </div>
              <a href={wa} target="_blank" rel="noreferrer" className="boton-sec w-full">
                Enviar por WhatsApp
              </a>
            </>
          )}
        </div>
      )}

      {r.comprobanteUrl && r.estado === "comprobante_recibido" && (
        <div className="tarjeta mt-6 flex items-center justify-between gap-4 bg-negro/70 backdrop-blur">
          <div>
            <p className="etiqueta">Comprobante enviado</p>
            <p className="text-sm text-neutral-300">Lo estamos revisando.</p>
          </div>
          <Archivo url={r.comprobanteUrl} label="Ver comprobante" />
        </div>
      )}
    </>
  );
}
