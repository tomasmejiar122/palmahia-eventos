import { asc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { obtenerEvento } from "@/lib/evento";
import { esImagen } from "@/lib/archivos-cliente";
import { fechaHora, pesos } from "@/lib/formato";
import { Archivo, Chip, Kpi, Seccion, Vacio } from "@/components/ui";
import { Enviar, FormAccion } from "@/components/form-accion";
import type { Resultado } from "@/lib/accion";
import {
  aprobarPatrocinio,
  crearPatrocinador,
  crearPropuesta,
  editarPatrocinador,
  eliminarPatrocinador,
  eliminarPropuesta,
  marcarEnviada,
  rechazarPatrocinio,
  subirFlyer,
} from "./acciones";

type EstadoPatrocinio = (typeof schema.estadoPatrocinioEnum.enumValues)[number];
type Formato = (typeof schema.formatoPropuestaEnum.enumValues)[number];

const ESTADO: Record<EstadoPatrocinio, { label: string; clase: string }> = {
  por_enviar: { label: "Por enviar", clase: "bg-grafito text-neutral-200" },
  enviada: { label: "Enviada", clase: "bg-sky-500/20 text-sky-300" },
  negociacion: { label: "En negociación", clase: "bg-alerta/20 text-alerta" },
  aprobado: { label: "Aprobado", clase: "bg-exito/20 text-exito" },
  rechazado: { label: "Rechazado", clase: "bg-carmesi/30 text-red-300" },
};

const FORMATO: Record<Formato, string> = {
  impresion: "Documento de impresión",
  excel: "Excel",
  formulario: "Formulario del patrocinador",
};

export const metadata = { title: "Patrocinios" };

export default async function PatrociniosPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requerirUsuario();
  const { id } = await params;
  const ev = await obtenerEvento(id);
  const db = await getDb();

  const patrocinadores = await db
    .select()
    .from(schema.patrocinadores)
    .where(eq(schema.patrocinadores.eventoId, ev.id))
    .orderBy(asc(schema.patrocinadores.id));
  const ids = patrocinadores.map((p) => p.id);
  const propuestas = ids.length
    ? await db
        .select()
        .from(schema.propuestas)
        .where(inArray(schema.propuestas.patrocinadorId, ids))
        .orderBy(asc(schema.propuestas.version))
    : [];

  const gestiona = puede(u.rol, "gestionar_patrocinios");
  const disena = puede(u.rol, "disenar");

  const porPatrocinador = new Map<number, typeof propuestas>();
  for (const pr of propuestas) {
    const l = porPatrocinador.get(pr.patrocinadorId) ?? [];
    l.push(pr);
    porPatrocinador.set(pr.patrocinadorId, l);
  }

  const solicitado = patrocinadores
    .filter((p) => p.estado !== "rechazado")
    .reduce((a, p) => {
      const l = porPatrocinador.get(p.id);
      return a + (l?.length ? l[l.length - 1].valorSolicitado : 0);
    }, 0);
  const aprobados = patrocinadores.filter((p) => p.estado === "aprobado");
  const aprobadoDinero = aprobados.reduce((a, p) => a + p.aprobadoDinero, 0);
  const aprobadoProducto = aprobados.reduce((a, p) => a + p.aprobadoProducto, 0);
  const aprobado = aprobadoDinero + aprobadoProducto;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Solicitado" valor={pesos(solicitado)} nota="Última versión por patrocinador (sin rechazados)" />
        <Kpi
          label="Aprobado"
          valor={pesos(aprobado)}
          tono={aprobado > 0 ? "bien" : "normal"}
          nota={`${aprobados.length} de ${patrocinadores.length} patrocinadores`}
        />
        <Kpi label="Aprobado en dinero" valor={pesos(aprobadoDinero)} />
        <Kpi label="Aprobado en producto" valor={pesos(aprobadoProducto)} nota="Valor en pesos del producto donado" />
      </div>

      <Seccion titulo="Flyer del evento">
        <div className="grid gap-4 md:grid-cols-2">
          <Flyer
            titulo="Flyer inicial"
            url={ev.flyerUrl}
            nota="Con este flyer se arma la propuesta de patrocinio para impresión."
            accion={disena ? subirFlyer.bind(null, ev.id, "inicial") : null}
          />
          <Flyer
            titulo="Flyer final"
            url={ev.flyerFinalUrl}
            nota="Con los logos de los patrocinadores aprobados."
            accion={disena ? subirFlyer.bind(null, ev.id, "final") : null}
          />
        </div>
      </Seccion>

      <Seccion
        titulo="Patrocinadores"
        accion={<span className="text-xs text-tenue">{patrocinadores.length} en total</span>}
      >
        {patrocinadores.length === 0 ? (
          <Vacio>Aún no hay patrocinadores para este evento.</Vacio>
        ) : (
          <div className="space-y-4">
            {patrocinadores.map((p) => {
              const lista = porPatrocinador.get(p.id) ?? [];
              const ultima = lista[lista.length - 1];
              const est = ESTADO[p.estado];
              return (
                <article key={p.id} className="rounded-xl border border-linea bg-negro/60 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold">{p.nombre}</h3>
                        <Chip clase={est.clase}>{est.label}</Chip>
                        <Chip>{FORMATO[p.formato]}</Chip>
                      </div>
                      {p.contacto && <p className="mt-1 text-sm text-tenue">Contacto: {p.contacto}</p>}
                      {p.notas && <p className="mt-1 text-sm whitespace-pre-line text-neutral-300">{p.notas}</p>}
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-right text-sm">
                      <div>
                        <p className="etiqueta">Solicitado</p>
                        <p className="font-bold">{ultima ? pesos(ultima.valorSolicitado) : "—"}</p>
                        {ultima && <p className="text-xs text-tenue">v{ultima.version}</p>}
                      </div>
                      <div>
                        <p className="etiqueta">Aprobado</p>
                        {p.estado === "aprobado" ? (
                          <>
                            <p className="font-bold text-exito">{pesos(p.aprobadoDinero + p.aprobadoProducto)}</p>
                            {p.aprobadoDinero > 0 && (
                              <p className="text-xs text-tenue">Dinero {pesos(p.aprobadoDinero)}</p>
                            )}
                            {p.aprobadoProducto > 0 && (
                              <p className="text-xs text-tenue">
                                Producto {pesos(p.aprobadoProducto)}
                                {p.descripcionProducto ? ` · ${p.descripcionProducto}` : ""}
                              </p>
                            )}
                          </>
                        ) : (
                          <p className="font-bold text-tenue">—</p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 overflow-x-auto">
                    {lista.length === 0 ? (
                      <p className="text-sm text-tenue">Sin propuestas todavía.</p>
                    ) : (
                      <table className="tabla">
                        <thead>
                          <tr>
                            <th>Versión</th>
                            <th>Valor solicitado</th>
                            <th>Archivo</th>
                            <th>Notas</th>
                            <th>Enviada</th>
                            <th></th>
                          </tr>
                        </thead>
                        <tbody>
                          {lista.map((pr) => (
                            <tr key={pr.id}>
                              <td className="font-semibold">v{pr.version}</td>
                              <td className="whitespace-nowrap">{pesos(pr.valorSolicitado)}</td>
                              <td>
                                <Archivo url={pr.archivoUrl} />
                              </td>
                              <td className="max-w-xs text-xs whitespace-pre-line text-neutral-300">
                                {pr.notas ?? "—"}
                              </td>
                              <td className="whitespace-nowrap text-xs">
                                {pr.enviadaEn ? (
                                  <span className="text-exito">{fechaHora(pr.enviadaEn)}</span>
                                ) : (
                                  <span className="text-tenue">No</span>
                                )}
                              </td>
                              <td>
                                <div className="flex flex-wrap justify-end gap-2">
                                  {p.formato === "impresion" && (
                                    <a
                                      href={`/imprimir/propuesta/${pr.id}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="boton-mini"
                                    >
                                      Ver propuesta para imprimir
                                    </a>
                                  )}
                                  {gestiona && !pr.enviadaEn && (
                                    <FormAccion action={marcarEnviada.bind(null, ev.id, pr.id)} mostrarOk={false}>
                                      <Enviar className="boton-mini" pendiente="…">
                                        Marcar enviada
                                      </Enviar>
                                    </FormAccion>
                                  )}
                                  {gestiona && (
                                    <FormAccion
                                      action={eliminarPropuesta.bind(null, ev.id, pr.id)}
                                      confirmar={`¿Eliminar la propuesta v${pr.version}?`}
                                      mostrarOk={false}
                                    >
                                      <Enviar className="boton-mini text-red-300" pendiente="…">
                                        Eliminar
                                      </Enviar>
                                    </FormAccion>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  {gestiona && (
                    <div className="mt-4 flex flex-col gap-2">
                      <Desplegable titulo="Nueva propuesta (versión)">
                        <FormAccion
                          action={crearPropuesta.bind(null, ev.id, p.id)}
                          className="grid gap-3 md:grid-cols-3"
                        >
                          <label>
                            <span className="etiqueta">Valor solicitado</span>
                            <input
                              name="valorSolicitado"
                              inputMode="numeric"
                              className="campo"
                              placeholder="30.000.000"
                              defaultValue={ultima ? String(ultima.valorSolicitado) : ""}
                              required
                            />
                          </label>
                          <label>
                            <span className="etiqueta">
                              Archivo {p.formato === "impresion" ? "(opcional)" : "(Excel / formulario)"}
                            </span>
                            <input type="file" name="archivo" className="campo" />
                          </label>
                          <label className="md:col-span-3">
                            <span className="etiqueta">Notas</span>
                            <textarea name="notas" rows={2} className="campo" />
                          </label>
                          <div className="md:col-span-3">
                            <Enviar>Crear propuesta</Enviar>
                          </div>
                        </FormAccion>
                      </Desplegable>

                      {p.estado !== "aprobado" && (
                        <Desplegable titulo="Aprobar patrocinio">
                          <FormAccion
                            action={aprobarPatrocinio.bind(null, ev.id, p.id)}
                            className="grid gap-3 md:grid-cols-3"
                          >
                            <label>
                              <span className="etiqueta">Dinero aprobado</span>
                              <input name="aprobadoDinero" inputMode="numeric" className="campo" placeholder="0" />
                            </label>
                            <label>
                              <span className="etiqueta">Producto (valor en pesos)</span>
                              <input name="aprobadoProducto" inputMode="numeric" className="campo" placeholder="0" />
                            </label>
                            <label>
                              <span className="etiqueta">Descripción del producto</span>
                              <input
                                name="descripcionProducto"
                                className="campo"
                                placeholder="4 cajas de cerveza"
                              />
                            </label>
                            <p className="text-xs text-tenue md:col-span-3">
                              Lo aprobado puede ser distinto de lo solicitado
                              {ultima ? ` (${pesos(ultima.valorSolicitado)})` : ""}. Al aprobar se crea la tarea del
                              flyer final para Diseño.
                            </p>
                            <div className="md:col-span-3">
                              <Enviar>Aprobar</Enviar>
                            </div>
                          </FormAccion>
                        </Desplegable>
                      )}

                      <Desplegable titulo="Editar patrocinador">
                        <FormAccion
                          action={editarPatrocinador.bind(null, ev.id, p.id)}
                          className="grid gap-3 md:grid-cols-2"
                        >
                          <CamposPatrocinador
                            nombre={p.nombre}
                            contacto={p.contacto}
                            formato={p.formato}
                            notas={p.notas}
                          />
                          <label>
                            <span className="etiqueta">Estado</span>
                            <select name="estado" defaultValue={p.estado} className="campo">
                              {(Object.keys(ESTADO) as EstadoPatrocinio[])
                                .filter((e) => e !== "aprobado" || p.estado === "aprobado")
                                .map((e) => (
                                  <option key={e} value={e}>
                                    {ESTADO[e].label}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <div className="flex flex-wrap gap-2 md:col-span-2">
                            <Enviar>Guardar cambios</Enviar>
                          </div>
                        </FormAccion>
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-linea pt-3">
                          {p.estado !== "rechazado" && (
                            <FormAccion
                              action={rechazarPatrocinio.bind(null, ev.id, p.id)}
                              confirmar={`¿Marcar el patrocinio de ${p.nombre} como rechazado?`}
                            >
                              <Enviar className="boton-sec">Marcar rechazado</Enviar>
                            </FormAccion>
                          )}
                          <FormAccion
                            action={eliminarPatrocinador.bind(null, ev.id, p.id)}
                            confirmar={`¿Eliminar a ${p.nombre} y todas sus propuestas? No se puede deshacer.`}
                          >
                            <Enviar className="boton-peligro">Eliminar patrocinador</Enviar>
                          </FormAccion>
                        </div>
                      </Desplegable>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {gestiona && (
          <div className="mt-6 border-t border-linea pt-5">
            <h3 className="titulo mb-3 text-xs">Agregar patrocinador</h3>
            <FormAccion action={crearPatrocinador.bind(null, ev.id)} className="grid gap-3 md:grid-cols-2">
              <CamposPatrocinador />
              <div className="md:col-span-2">
                <Enviar>Agregar</Enviar>
              </div>
            </FormAccion>
          </div>
        )}
      </Seccion>
    </div>
  );
}

function CamposPatrocinador({
  nombre,
  contacto,
  formato = "impresion",
  notas,
}: {
  nombre?: string;
  contacto?: string | null;
  formato?: Formato;
  notas?: string | null;
}) {
  return (
    <>
      <label>
        <span className="etiqueta">Nombre</span>
        <input name="nombre" className="campo" defaultValue={nombre} placeholder="Marca o empresa" required />
      </label>
      <label>
        <span className="etiqueta">Contacto</span>
        <input
          name="contacto"
          className="campo"
          defaultValue={contacto ?? ""}
          placeholder="Nombre, teléfono o correo"
        />
      </label>
      <label>
        <span className="etiqueta">Formato de la propuesta</span>
        <select name="formato" defaultValue={formato} className="campo">
          {(Object.keys(FORMATO) as Formato[]).map((f) => (
            <option key={f} value={f}>
              {FORMATO[f]}
            </option>
          ))}
        </select>
      </label>
      <label className="md:col-span-2">
        <span className="etiqueta">Notas</span>
        <textarea name="notas" rows={2} className="campo" defaultValue={notas ?? ""} />
      </label>
    </>
  );
}

function Desplegable({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-xl border border-linea bg-carbon/60">
      <summary className="cursor-pointer list-none px-4 py-2.5 text-sm font-semibold text-neutral-200 select-none hover:text-white">
        <span className="mr-2 inline-block text-naranja transition group-open:rotate-90">›</span>
        {titulo}
      </summary>
      <div className="border-t border-linea p-4">{children}</div>
    </details>
  );
}

function Flyer({
  titulo,
  url,
  nota,
  accion,
}: {
  titulo: string;
  url: string | null;
  nota: string;
  accion: ((prev: Resultado, fd: FormData) => Promise<Resultado>) | null;
}) {
  return (
    <div className="rounded-xl border border-linea bg-negro/60 p-4">
      <p className="etiqueta">{titulo}</p>
      <div className="mt-2 flex min-h-48 items-center justify-center overflow-hidden rounded-lg border border-dashed border-linea bg-carbon">
        {url ? (
          esImagen(url) ? (
            <a href={url} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={titulo} className="max-h-96 w-auto object-contain" />
            </a>
          ) : (
            <Archivo url={url} label={`Abrir ${titulo.toLowerCase()}`} />
          )
        ) : (
          <p className="p-6 text-center text-sm text-tenue">Aún no se ha cargado.</p>
        )}
      </div>
      <p className="mt-2 text-xs text-tenue">{nota}</p>
      {accion && (
        <FormAccion
          action={accion}
          className="mt-3 flex flex-wrap items-end gap-2"
        >
          <input type="file" name="archivo" accept="image/*,application/pdf" className="campo flex-1" required />
          <Enviar pendiente="Subiendo…">{url ? "Reemplazar" : "Subir"}</Enviar>
        </FormAccion>
      )}
    </div>
  );
}
