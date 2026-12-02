import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb, schema } from "@/db";
import { requerirUsuario } from "@/lib/sesion";
import { BotonImprimir } from "./boton-imprimir";
import { DATOS_FACTURACION } from "./datos-facturacion";

const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

/** "2026-11-15" → "15 Noviembre" */
function fechaPropuesta(iso: string): string {
  const [, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MESES[m - 1]}`;
}

/** "22:00" → "10pm", "21:30" → "9:30pm" */
function horario(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm.trim());
  if (!m) return hhmm;
  const h = Number(m[1]);
  const min = m[2];
  const sufijo = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return min === "00" ? `${h12}${sufijo}` : `${h12}:${min}${sufijo}`;
}

/** 30000000 → "$30.000.000" */
function valor(n: number): string {
  return "$" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

async function cargar(propuestaIdParam: string) {
  const propuestaId = Number(propuestaIdParam);
  if (!Number.isInteger(propuestaId)) notFound();
  const db = await getDb();
  const [r] = await db
    .select({ propuesta: schema.propuestas, patrocinador: schema.patrocinadores, evento: schema.eventos })
    .from(schema.propuestas)
    .innerJoin(schema.patrocinadores, eq(schema.patrocinadores.id, schema.propuestas.patrocinadorId))
    .innerJoin(schema.eventos, eq(schema.eventos.id, schema.patrocinadores.eventoId))
    .where(eq(schema.propuestas.id, propuestaId));
  if (!r) notFound();
  return r;
}

export async function generateMetadata({ params }: { params: Promise<{ propuestaId: string }> }) {
  await requerirUsuario();
  const { propuestaId } = await params;
  const { patrocinador, evento, propuesta } = await cargar(propuestaId);
  return { title: { absolute: `Propuesta ${patrocinador.nombre} - ${evento.nombre} v${propuesta.version}` } };
}

export default async function PropuestaImprimible({ params }: { params: Promise<{ propuestaId: string }> }) {
  await requerirUsuario();
  const { propuestaId } = await params;
  const { propuesta, evento } = await cargar(propuestaId);
  const flyer = evento.flyerFinalUrl ?? evento.flyerUrl;

  return (
    <>
      <style>{`
        @page { size: letter; margin: 0; }
        html, body { background: #e9ebe9 !important; color: #111 !important; }
        body::before { display: none !important; }
        .hoja { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        @media print {
          html, body { background: #fff !important; }
          .marco { padding: 0 !important; }
          .hoja { box-shadow: none !important; margin: 0 !important; }
        }
      `}</style>

      <div className="marco flex min-h-screen flex-col items-center gap-4 px-4 py-6 font-sans">
        <div className="no-imprimir flex w-full max-w-[8.5in] flex-wrap items-center justify-between gap-3 text-sm text-neutral-700">
          <p>
            Hoja tamaño carta. En el diálogo de impresión elige <b>Guardar como PDF</b> para descargarla.
          </p>
          <BotonImprimir />
        </div>

        <main
          className="hoja flex h-[11in] w-[8.5in] shrink-0 flex-col overflow-hidden bg-white text-[#111] shadow-xl"
          style={{ fontFamily: "var(--font-montserrat), sans-serif" }}
        >
          {/* Flyer */}
          <div className="flex flex-1 items-center justify-center px-[0.6in] pt-[0.5in] pb-[0.3in]">
            {flyer ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={flyer} alt={`Flyer ${evento.nombre}`} className="max-h-[6.9in] max-w-full object-contain" />
            ) : (
              <div className="flex h-[6.4in] w-[4.8in] items-center justify-center border-2 border-dashed border-neutral-400 text-lg font-semibold text-neutral-500">
                Falta el flyer
              </div>
            )}
          </div>

          {/* Info + valor */}
          <div className="grid grid-cols-2 px-[0.6in] pb-[0.6in]">
            <div className="flex flex-col justify-center border-r-2 border-[#111] py-2 pr-8 pl-6">
              <p className="mb-3 text-xl font-extrabold tracking-wide">INFO GENERAL</p>
              <p className="text-[15px] leading-7">
                <b>Fecha:</b> {fechaPropuesta(evento.fecha)}
              </p>
              <p className="text-[15px] leading-7">
                <b>Aforo:</b> {evento.aforoProyectado.toLocaleString("es-CO")} personas
              </p>
              <p className="text-[15px] leading-7">
                <b>Horario:</b> {horario(evento.horaInicio)}
              </p>
              <p className="text-[15px] leading-7">
                <b>Lugar:</b> {evento.lugar}
              </p>
            </div>
            <div className="flex flex-col justify-center py-2 pl-8">
              <p className="text-[15px] font-semibold">Muchas gracias por su atención</p>
              <p className="mt-1 text-2xl font-extrabold">{valor(propuesta.valorSolicitado)} + IVA</p>
              <div className="mt-3 h-[60px] w-[290px] max-w-full bg-[#dfe3df]" />
              <div className="mt-3 text-[13px] leading-5">
                <p className="font-semibold">{DATOS_FACTURACION.razonSocial}</p>
                <p>{DATOS_FACTURACION.nit}</p>
                <p>{DATOS_FACTURACION.representante}</p>
              </div>
            </div>
          </div>
        </main>
      </div>
    </>
  );
}
