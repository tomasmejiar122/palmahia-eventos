import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { obtenerEvento } from "@/lib/evento";
import { fechaHora } from "@/lib/formato";
import { Archivo, Barra, Chip, Seccion, Vacio } from "@/components/ui";
import { Enviar, FormAccion } from "@/components/form-accion";
import { cambiarEstadoPieza, crearPieza, editarPieza, eliminarPieza } from "./acciones";
import { ESTADO_PIEZA, ESTADOS_PIEZA, REDES, aInputBogota, type EstadoPieza } from "./config";

export const metadata = { title: "Contenido" };

export default async function ContenidoPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requerirUsuario();
  const { id } = await params;
  const ev = await obtenerEvento(id);
  const db = await getDb();

  const piezas = (
    await db.select().from(schema.piezasContenido).where(eq(schema.piezasContenido.eventoId, ev.id))
  ).sort((a, b) => {
    const fa = a.fechaPublicacion?.getTime() ?? Infinity;
    const fb = b.fechaPublicacion?.getTime() ?? Infinity;
    return fa === fb ? a.id - b.id : fa - fb;
  });

  const gestiona = puede(u.rol, "gestionar_contenido");
  const aprueba = puede(u.rol, "aprobar_contenido");
  const publicadas = piezas.filter((p) => p.estado === "publicada").length;
  const conteo = Object.fromEntries(ESTADOS_PIEZA.map((e) => [e, piezas.filter((p) => p.estado === e).length]));

  return (
    <div className="space-y-6">
      <section className="tarjeta">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="etiqueta">Progreso de publicaciones</p>
            <p className="text-3xl font-extrabold">
              {publicadas} <span className="text-base font-semibold text-tenue">de {piezas.length} publicadas</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {ESTADOS_PIEZA.map((e) => (
              <Chip key={e} clase={ESTADO_PIEZA[e].clase}>
                {ESTADO_PIEZA[e].label}: {conteo[e]}
              </Chip>
            ))}
          </div>
        </div>
        <div className="mt-4">
          <Barra valor={publicadas} max={piezas.length} alerta={false} />
        </div>
      </section>

      <Seccion
        titulo="Checklist de publicaciones"
        accion={
          <a href="/parrilla" className="text-xs font-semibold text-naranja hover:underline">
            Ver parrilla general →
          </a>
        }
      >
        {piezas.length === 0 ? (
          <Vacio>
            No hay piezas todavía. Las piezas base se crean al aprobar el presupuesto
            {gestiona ? "; también puedes agregarlas abajo." : "."}
          </Vacio>
        ) : (
          <ul className="space-y-3">
            {piezas.map((p) => {
              const est = ESTADO_PIEZA[p.estado];
              return (
                <li key={p.id} className="rounded-xl border border-linea bg-negro/60 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                          p.estado === "publicada" ? "border-exito bg-exito text-black" : "border-linea"
                        } text-xs font-bold`}
                        aria-hidden
                      >
                        {p.estado === "publicada" ? "✓" : ""}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold">{p.tipo}</h3>
                          <Chip clase={est.clase}>{est.label}</Chip>
                          {p.red && <Chip>{p.red}</Chip>}
                        </div>
                        <p className="mt-1 text-sm text-tenue">
                          {p.fechaPublicacion ? `Publicación: ${fechaHora(p.fechaPublicacion)}` : "Sin fecha de publicación"}
                        </p>
                        {p.notas && <p className="mt-1 text-sm whitespace-pre-line text-neutral-300">{p.notas}</p>}
                        {p.linkPublicacion && (
                          <a
                            href={p.linkPublicacion}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 inline-block text-xs font-semibold break-all text-naranja hover:underline"
                          >
                            Ver publicación
                          </a>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Archivo url={p.archivoUrl} />
                      <BotonesEstado
                        eventoId={ev.id}
                        piezaId={p.id}
                        estado={p.estado}
                        gestiona={gestiona}
                        aprueba={aprueba}
                      />
                    </div>
                  </div>

                  {gestiona && (
                    <details className="group mt-3 rounded-xl border border-linea bg-carbon/60">
                      <summary className="cursor-pointer list-none px-4 py-2 text-sm font-semibold text-neutral-200 select-none hover:text-white">
                        <span className="mr-2 inline-block text-naranja transition group-open:rotate-90">›</span>
                        Editar pieza
                      </summary>
                      <div className="border-t border-linea p-4">
                        <FormAccion
                          action={editarPieza.bind(null, ev.id, p.id)}
                          className="grid gap-3 md:grid-cols-3"
                        >
                          <CamposPieza
                            tipo={p.tipo}
                            red={p.red}
                            fecha={aInputBogota(p.fechaPublicacion)}
                            notas={p.notas}
                          />
                          <label>
                            <span className="etiqueta">Estado</span>
                            <select name="estado" defaultValue={p.estado} className="campo">
                              {ESTADOS_PIEZA.filter(
                                (e) =>
                                  aprueba ||
                                  e === p.estado ||
                                  !(e === "aprobada" || e === "publicada") ||
                                  p.estado === "aprobada" ||
                                  p.estado === "publicada",
                              ).map((e) => (
                                <option key={e} value={e}>
                                  {ESTADO_PIEZA[e].label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            <span className="etiqueta">Archivo {p.archivoUrl ? "(reemplazar)" : ""}</span>
                            <input type="file" name="archivo" className="campo" />
                          </label>
                          <label>
                            <span className="etiqueta">Link de la publicación</span>
                            <input
                              name="linkPublicacion"
                              type="url"
                              className="campo"
                              defaultValue={p.linkPublicacion ?? ""}
                              placeholder="https://instagram.com/p/…"
                            />
                          </label>
                          <div className="flex flex-wrap gap-2 md:col-span-3">
                            <Enviar>Guardar</Enviar>
                          </div>
                        </FormAccion>
                        <FormAccion
                          action={eliminarPieza.bind(null, ev.id, p.id)}
                          confirmar={`¿Eliminar la pieza “${p.tipo}”?`}
                          className="mt-3 border-t border-linea pt-3"
                        >
                          <Enviar className="boton-peligro">Eliminar pieza</Enviar>
                        </FormAccion>
                      </div>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {gestiona && (
          <div className="mt-6 border-t border-linea pt-5">
            <h3 className="titulo mb-3 text-xs">Agregar pieza adicional</h3>
            <FormAccion action={crearPieza.bind(null, ev.id)} className="grid gap-3 md:grid-cols-3">
              <CamposPieza />
              <div className="md:col-span-3">
                <Enviar>Agregar pieza</Enviar>
              </div>
            </FormAccion>
          </div>
        )}
      </Seccion>
    </div>
  );
}

function CamposPieza({
  tipo,
  red,
  fecha,
  notas,
}: {
  tipo?: string;
  red?: string | null;
  fecha?: string;
  notas?: string | null;
}) {
  const redes = red && !REDES.includes(red) ? [...REDES, red] : REDES;
  return (
    <>
      <label>
        <span className="etiqueta">Tipo de pieza</span>
        <input name="tipo" className="campo" defaultValue={tipo} placeholder="Ej. Reel del artista" required />
      </label>
      <label>
        <span className="etiqueta">Red</span>
        <select name="red" defaultValue={red ?? ""} className="campo">
          <option value="">Sin definir</option>
          {redes.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="etiqueta">Fecha y hora de publicación</span>
        <input type="datetime-local" name="fechaPublicacion" className="campo" defaultValue={fecha ?? ""} />
      </label>
      <label className="md:col-span-3">
        <span className="etiqueta">Notas</span>
        <textarea name="notas" rows={2} className="campo" defaultValue={notas ?? ""} />
      </label>
    </>
  );
}

function BotonesEstado({
  eventoId,
  piezaId,
  estado,
  gestiona,
  aprueba,
}: {
  eventoId: number;
  piezaId: number;
  estado: EstadoPieza;
  gestiona: boolean;
  aprueba: boolean;
}) {
  const botones: { a: EstadoPieza; label: string; clase?: string }[] = [];
  if (gestiona && estado === "pendiente") botones.push({ a: "en_diseno", label: "Empezar diseño" });
  if (gestiona && (estado === "pendiente" || estado === "en_diseno"))
    botones.push({ a: "revision", label: "Enviar a revisión" });
  if (aprueba && estado === "revision") {
    botones.push({ a: "aprobada", label: "Aprobar", clase: "boton-mini border-exito text-exito" });
    botones.push({ a: "en_diseno", label: "Devolver a diseño" });
  }
  if (gestiona && estado === "aprobada") botones.push({ a: "publicada", label: "Marcar publicada" });
  return (
    <>
      {botones.map((b) => (
        <FormAccion key={b.a} action={cambiarEstadoPieza.bind(null, eventoId, piezaId, b.a)} mostrarOk={false}>
          <Enviar className={b.clase ?? "boton-mini"} pendiente="…">
            {b.label}
          </Enviar>
        </FormAccion>
      ))}
    </>
  );
}
