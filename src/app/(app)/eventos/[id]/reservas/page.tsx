import Link from "next/link";
import { headers } from "next/headers";
import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requerirAlguno } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { obtenerEvento } from "@/lib/evento";
import { fechaHora, pesos } from "@/lib/formato";
import { Archivo, Chip, Kpi, Seccion, Vacio } from "@/components/ui";
import { FormAccion, Enviar } from "@/components/form-accion";
import { CANAL_RESERVA, ESTADO_RESERVA, linkWhatsapp, type EstadoReserva } from "@/app/reservar/estados";
import { qrDataUrl } from "@/app/reservar/servidor";
import { CopiarLink } from "./copiar-link";
import {
  cambiarEstadoReserva,
  cambiarMesa,
  cambiarReservasAbiertas,
  crearReservaManual,
  eliminarTipoMesa,
  guardarConfigReservas,
  guardarNotasReserva,
  guardarTipoMesa,
  marcarIngreso,
  subirComprobanteInterno,
} from "./acciones";

export const metadata = { title: "Mesas y reservas" };

const FILTROS: { valor: string; label: string }[] = [
  { valor: "", label: "Todas" },
  { valor: "pendientes", label: "Por verificar" },
  { valor: "confirmada", label: "Confirmadas" },
  { valor: "cancelada", label: "Canceladas" },
];

async function urlBase() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto =
    h.get("x-forwarded-proto")?.split(",")[0] ??
    (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

export default async function ReservasPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ reserva?: string; estado?: string }>;
}) {
  const u = await requerirAlguno("ver_todo", "gestionar_reservas");
  const { id } = await params;
  const sp = await searchParams;
  const ev = await obtenerEvento(id);
  const editable = puede(u.rol, "gestionar_reservas");
  const db = await getDb();
  const base = `/eventos/${ev.id}/reservas`;

  const tipos = await db
    .select()
    .from(schema.tiposMesa)
    .where(eq(schema.tiposMesa.eventoId, ev.id))
    .orderBy(asc(schema.tiposMesa.id));
  const mesas = await db
    .select()
    .from(schema.mesas)
    .where(eq(schema.mesas.eventoId, ev.id))
    .orderBy(asc(schema.mesas.id));
  const reservas = await db
    .select()
    .from(schema.reservas)
    .where(eq(schema.reservas.eventoId, ev.id))
    .orderBy(desc(schema.reservas.createdAt));

  const mesaPorId = new Map(mesas.map((m) => [m.id, m]));
  const tipoPorId = new Map(tipos.map((t) => [t.id, t]));
  const activas = reservas.filter((r) => r.estado !== "cancelada");
  const reservaDeMesa = new Map<number, (typeof reservas)[number]>();
  for (const r of activas) if (r.mesaId) reservaDeMesa.set(r.mesaId, r);

  // ── Aforo ──
  const capacidad = tipos.reduce((a, t) => a + t.cantidad * t.personas, 0);
  const personasConfirmadas = activas.filter((r) => r.estado === "confirmada").reduce((a, r) => a + r.personas, 0);
  const personasPendientes = activas.filter((r) => r.estado !== "confirmada").reduce((a, r) => a + r.personas, 0);
  const mesasOcupadas = mesas.filter((m) => reservaDeMesa.has(m.id)).length;
  const mesasLibres = mesas.length - mesasOcupadas;
  const ingresaron = activas.filter((r) => r.ingreso).reduce((a, r) => a + r.personas, 0);
  const porVerificar = activas.filter((r) => r.estado !== "confirmada").length;

  const url = await urlBase();
  const linkPublico = `${url}/reservar/${ev.slugReserva}`;

  const filtro = sp.estado ?? "";
  const listado = reservas.filter((r) =>
    filtro === "pendientes"
      ? r.estado === "pendiente_pago" || r.estado === "comprobante_recibido"
      : filtro
        ? r.estado === filtro
        : true,
  );

  const mesasLibresLista = mesas.filter((m) => !reservaDeMesa.has(m.id));
  const detalleId = Number(sp.reserva);
  const detalle = Number.isInteger(detalleId) ? reservas.find((r) => r.id === detalleId) : undefined;

  const etiquetaMesa = (mesaId: number | null) => (mesaId ? (mesaPorId.get(mesaId)?.etiqueta ?? "—") : "Sin mesa");

  return (
    <div className="space-y-8">
      {/* ── Control de aforo ── */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Aforo proyectado" valor={ev.aforoProyectado} />
        <Kpi
          label="Capacidad en mesas"
          valor={capacidad}
          nota={`${mesas.length} mesas · ${ev.aforoProyectado > 0 ? Math.round((capacidad / ev.aforoProyectado) * 100) : 0}% del aforo`}
        />
        <Kpi label="Personas confirmadas" valor={personasConfirmadas} tono="bien" nota={`${ingresaron} ya ingresaron`} />
        <Kpi label="Personas pendientes" valor={personasPendientes} tono={personasPendientes ? "acento" : "normal"} nota={`${porVerificar} reservas por verificar`} />
        <Kpi label="Mesas libres" valor={mesasLibres} nota={`de ${mesas.length}`} />
        <Kpi label="Mesas ocupadas" valor={mesasOcupadas} tono={mesasOcupadas ? "acento" : "normal"} />
      </div>

      {/* ── Mapa de mesas ── */}
      <Seccion
        titulo="Mapa de mesas"
        accion={
          <div className="flex flex-wrap gap-3 text-xs text-tenue">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-grafito ring-1 ring-linea" /> Libre</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-alerta" /> Pendiente</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-exito" /> Confirmada</span>
          </div>
        }
      >
        {tipos.length === 0 ? (
          <Vacio>Aún no hay tipos de mesa. {editable ? "Crea el primero más abajo." : ""}</Vacio>
        ) : (
          <div className="space-y-5">
            {tipos.map((t) => {
              const suyas = mesas.filter((m) => m.tipoMesaId === t.id);
              return (
                <div key={t.id}>
                  <p className="etiqueta">
                    {t.nombre} · {suyas.filter((m) => !reservaDeMesa.has(m.id)).length} libres de {suyas.length}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {suyas.map((m) => {
                      const r = reservaDeMesa.get(m.id);
                      const clase = !r
                        ? "border-linea bg-grafito text-neutral-300"
                        : r.estado === "confirmada"
                          ? "border-exito/50 bg-exito/20 text-exito"
                          : "border-alerta/50 bg-alerta/20 text-alerta";
                      const chip = (
                        <span
                          className={`inline-flex min-w-[4.5rem] flex-col items-center rounded-xl border px-3 py-1.5 text-xs font-bold ${clase}`}
                        >
                          {m.etiqueta}
                          {r && <span className="mt-0.5 max-w-[7rem] truncate text-[10px] font-medium opacity-80">{r.nombre}</span>}
                        </span>
                      );
                      return r ? (
                        <Link key={m.id} href={`${base}?reserva=${r.id}`} scroll={false} className="transition hover:scale-105">
                          {chip}
                        </Link>
                      ) : (
                        <span key={m.id}>{chip}</span>
                      );
                    })}
                    {suyas.length === 0 && <span className="text-xs text-tenue">Sin mesas</span>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Seccion>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* ── Link público ── */}
        <Seccion
          titulo="Link de reservas"
          accion={
            <Chip clase={ev.reservasAbiertas ? "bg-exito/20 text-exito" : "bg-neutral-700 text-neutral-300"}>
              {ev.reservasAbiertas ? "Abiertas" : "Cerradas"}
            </Chip>
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg border border-linea bg-negro px-3 py-2 text-xs text-neutral-200">
              {linkPublico}
            </code>
            <CopiarLink url={linkPublico} />
            <a href={linkPublico} target="_blank" rel="noreferrer" className="boton-mini">
              Abrir
            </a>
          </div>
          {editable && (
            <div className="mt-4">
              <FormAccion
                action={cambiarReservasAbiertas.bind(null, ev.id, !ev.reservasAbiertas)}
                confirmar={ev.reservasAbiertas ? "¿Cerrar las reservas? El link dejará de recibir reservas." : undefined}
              >
                <Enviar className={ev.reservasAbiertas ? "boton-peligro" : "boton"}>
                  {ev.reservasAbiertas ? "Cerrar reservas" : "Abrir reservas"}
                </Enviar>
              </FormAccion>
            </div>
          )}

          {editable ? (
            <FormAccion action={guardarConfigReservas.bind(null, ev.id)} className="mt-6 space-y-4 border-t border-linea pt-5">
              <div>
                <label className="etiqueta" htmlFor="instruccionesPago">Instrucciones de pago</label>
                <textarea
                  id="instruccionesPago"
                  name="instruccionesPago"
                  rows={4}
                  defaultValue={ev.instruccionesPago ?? ""}
                  placeholder={"Bancolombia ahorros 000-000000-00\nA nombre de Palmahía S.A.S. · NIT 900.000.000\nNequi 300 000 0000"}
                  className="campo"
                />
              </div>
              <div>
                <label className="etiqueta" htmlFor="whatsappReservas">WhatsApp para comprobantes</label>
                <input
                  id="whatsappReservas"
                  name="whatsappReservas"
                  type="tel"
                  defaultValue={ev.whatsappReservas ?? ""}
                  placeholder="300 123 4567"
                  className="campo"
                />
              </div>
              <Enviar className="boton-sec">Guardar configuración</Enviar>
            </FormAccion>
          ) : (
            <dl className="mt-5 space-y-3 text-sm">
              <div>
                <dt className="etiqueta">Instrucciones de pago</dt>
                <dd className="whitespace-pre-line text-neutral-300">{ev.instruccionesPago || "—"}</dd>
              </div>
              <div>
                <dt className="etiqueta">WhatsApp para comprobantes</dt>
                <dd className="text-neutral-300">{ev.whatsappReservas || "—"}</dd>
              </div>
            </dl>
          )}
        </Seccion>

        {/* ── Tipos de mesa ── */}
        <Seccion titulo="Tipos de mesa">
          <div className="space-y-4">
            {tipos.length === 0 && <Vacio>Sin tipos de mesa.</Vacio>}
            {tipos.map((t) =>
              editable ? (
                <div key={t.id} className="rounded-xl border border-linea p-4">
                  <FormAccion action={guardarTipoMesa.bind(null, ev.id, t.id)}>
                    <CamposTipo t={t} />
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Enviar className="boton-sec">Guardar</Enviar>
                    </div>
                  </FormAccion>
                  <FormAccion
                    action={eliminarTipoMesa.bind(null, ev.id, t.id)}
                    confirmar={`¿Eliminar el tipo ${t.nombre} y sus mesas?`}
                    className="mt-2"
                  >
                    <Enviar className="text-xs font-semibold text-red-300 hover:underline" pendiente="Eliminando…">
                      Eliminar tipo
                    </Enviar>
                  </FormAccion>
                </div>
              ) : (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-linea p-4 text-sm">
                  <p className="font-bold">{t.nombre}</p>
                  <p className="text-tenue">
                    {t.cantidad} mesas · {t.personas} pers. · {pesos(t.valor)} · consumible {pesos(t.consumible)}
                  </p>
                </div>
              ),
            )}
            {editable && (
              <details className="rounded-xl border border-dashed border-linea p-4" open={tipos.length === 0}>
                <summary className="cursor-pointer text-sm font-semibold text-naranja">+ Nuevo tipo de mesa</summary>
                <FormAccion action={guardarTipoMesa.bind(null, ev.id, null)} className="mt-4">
                  <CamposTipo />
                  <div className="mt-3">
                    <Enviar>Crear tipo y mesas</Enviar>
                  </div>
                </FormAccion>
              </details>
            )}
          </div>
        </Seccion>
      </div>

      {/* ── Reserva manual ── */}
      {editable && (
        <Seccion titulo="Reserva manual (WhatsApp)">
          {mesasLibresLista.length === 0 ? (
            <Vacio>No hay mesas libres.</Vacio>
          ) : (
            <FormAccion action={crearReservaManual.bind(null, ev.id)} className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="etiqueta">Nombre</label>
                <input name="nombre" className="campo" required />
              </div>
              <div>
                <label className="etiqueta">Teléfono</label>
                <input name="telefono" type="tel" className="campo" required />
              </div>
              <div>
                <label className="etiqueta">Correo (opcional)</label>
                <input name="email" type="email" className="campo" />
              </div>
              <div>
                <label className="etiqueta">Mesa</label>
                <SelectMesas tipos={tipos} mesas={mesasLibresLista} />
              </div>
              <div>
                <label className="etiqueta">Personas</label>
                <input name="personas" type="number" min={1} className="campo" required />
              </div>
              <div>
                <label className="etiqueta">Comprobante (opcional)</label>
                <input name="comprobante" type="file" accept="image/*,application/pdf" className="campo" />
              </div>
              <div className="md:col-span-2">
                <label className="etiqueta">Notas</label>
                <input name="notas" className="campo" placeholder="Cumpleaños, solicitud especial…" />
              </div>
              <div className="flex flex-col justify-end gap-3">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="confirmar" value="si" className="accent-naranja" /> Pago ya verificado
                </label>
                <Enviar>Crear reserva</Enviar>
              </div>
            </FormAccion>
          )}
          <p className="mt-3 text-xs text-tenue">El valor y el consumible se toman del tipo de mesa elegido.</p>
        </Seccion>
      )}

      {/* ── Listado ── */}
      <Seccion
        titulo={`Reservas (${reservas.length})`}
        accion={
          <div className="flex flex-wrap gap-1">
            {FILTROS.map((f) => (
              <Link
                key={f.valor}
                href={f.valor ? `${base}?estado=${f.valor}` : base}
                scroll={false}
                className={`chip ${filtro === f.valor ? "bg-naranja text-white" : "bg-grafito text-neutral-300 hover:text-white"}`}
              >
                {f.label}
              </Link>
            ))}
          </div>
        }
      >
        {listado.length === 0 ? (
          <Vacio>No hay reservas {filtro ? "con este filtro" : "todavía"}.</Vacio>
        ) : (
          <div className="-mx-5 overflow-x-auto px-5">
            <table className="tabla min-w-[900px]">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Cliente</th>
                  <th>Mesa</th>
                  <th>Pers.</th>
                  <th>Valor / consumible</th>
                  <th>Estado</th>
                  <th>Comprobante</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {listado.map((r) => {
                  const est = ESTADO_RESERVA[r.estado];
                  return (
                    <tr key={r.id} className={r.estado === "cancelada" ? "opacity-60" : ""}>
                      <td>
                        <Link href={`${base}?reserva=${r.id}${filtro ? `&estado=${filtro}` : ""}`} scroll={false} className="font-mono font-bold text-naranja hover:underline">
                          {r.codigo}
                        </Link>
                        <p className="text-[11px] text-tenue">{CANAL_RESERVA[r.canal]} · {fechaHora(r.createdAt)}</p>
                      </td>
                      <td>
                        <p className="font-semibold">{r.nombre}</p>
                        <p className="text-xs text-tenue">{r.telefono}</p>
                      </td>
                      <td className="whitespace-nowrap">{etiquetaMesa(r.mesaId)}</td>
                      <td>{r.personas}</td>
                      <td className="whitespace-nowrap">
                        {pesos(r.valor)}
                        <p className="text-xs text-tenue">{pesos(r.consumible)} consumible</p>
                      </td>
                      <td>
                        <Chip clase={est.clase}>{est.label}</Chip>
                        {r.ingreso && <Chip clase="ml-1 bg-white/10 text-white">Ingresó</Chip>}
                      </td>
                      <td><Archivo url={r.comprobanteUrl} label="Ver" /></td>
                      <td>
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {editable && <AccionesRapidas eventoId={ev.id} r={r} />}
                          <Link href={`${base}?reserva=${r.id}${filtro ? `&estado=${filtro}` : ""}`} scroll={false} className="boton-mini">
                            Detalle
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Seccion>

      {detalle && (
        <DetalleReserva
          r={detalle}
          cerrarHref={filtro ? `${base}?estado=${filtro}` : base}
          eventoId={ev.id}
          eventoNombre={ev.nombre}
          linkConsulta={`${url}/reservar/${ev.slugReserva}/${detalle.codigo}`}
          mesaEtiqueta={etiquetaMesa(detalle.mesaId)}
          tipoNombre={detalle.mesaId ? tipoPorId.get(mesaPorId.get(detalle.mesaId)?.tipoMesaId ?? 0)?.nombre : undefined}
          editable={editable}
          tipos={tipos}
          mesasLibres={mesasLibresLista}
        />
      )}
    </div>
  );
}

type Tipo = typeof schema.tiposMesa.$inferSelect;
type Mesa = typeof schema.mesas.$inferSelect;
type Reserva = typeof schema.reservas.$inferSelect;

function CamposTipo({ t }: { t?: Tipo }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
      <div className="col-span-2 sm:col-span-1">
        <label className="etiqueta">Nombre</label>
        <input name="nombre" defaultValue={t?.nombre} placeholder="VIP" className="campo" required />
      </div>
      <div>
        <label className="etiqueta">Cantidad</label>
        <input name="cantidad" type="number" min={0} max={500} defaultValue={t?.cantidad ?? 10} className="campo" required />
      </div>
      <div>
        <label className="etiqueta">Personas</label>
        <input name="personas" type="number" min={1} defaultValue={t?.personas ?? 6} className="campo" required />
      </div>
      <div>
        <label className="etiqueta">Valor mesa</label>
        <input name="valor" inputMode="numeric" defaultValue={t?.valor ?? ""} placeholder="300.000" className="campo" required />
      </div>
      <div>
        <label className="etiqueta">Consumible</label>
        <input name="consumible" inputMode="numeric" defaultValue={t?.consumible ?? ""} placeholder="300.000" className="campo" />
      </div>
    </div>
  );
}

function SelectMesas({ tipos, mesas, actual }: { tipos: Tipo[]; mesas: Mesa[]; actual?: Mesa | null }) {
  return (
    <select name="mesaId" className="campo" required defaultValue={actual?.id ?? ""}>
      <option value="" disabled>
        Elige una mesa…
      </option>
      {actual && <option value={actual.id}>{actual.etiqueta} (actual)</option>}
      {tipos.map((t) => {
        const suyas = mesas.filter((m) => m.tipoMesaId === t.id && m.id !== actual?.id);
        if (suyas.length === 0) return null;
        return (
          <optgroup key={t.id} label={`${t.nombre} · ${t.personas} pers. · ${pesos(t.valor)}`}>
            {suyas.map((m) => (
              <option key={m.id} value={m.id}>
                {m.etiqueta}
              </option>
            ))}
          </optgroup>
        );
      })}
    </select>
  );
}

function AccionesRapidas({ eventoId, r }: { eventoId: number; r: Reserva }) {
  if (r.estado === "cancelada") return null;
  return (
    <>
      {r.estado !== "confirmada" && (
        <FormAccion action={cambiarEstadoReserva.bind(null, eventoId, r.id, "confirmada")} mostrarOk={false}>
          <Enviar className="boton-mini border-exito/60 text-exito" pendiente="…">Confirmar</Enviar>
        </FormAccion>
      )}
      <FormAccion action={marcarIngreso.bind(null, eventoId, r.id)} mostrarOk={false}>
        <Enviar className={`boton-mini ${r.ingreso ? "bg-white/10" : ""}`} pendiente="…">
          {r.ingreso ? "✓ Ingresó" : "Ingresó"}
        </Enviar>
      </FormAccion>
    </>
  );
}

async function DetalleReserva({
  r,
  cerrarHref,
  eventoId,
  eventoNombre,
  linkConsulta,
  mesaEtiqueta,
  tipoNombre,
  editable,
  tipos,
  mesasLibres,
}: {
  r: Reserva;
  cerrarHref: string;
  eventoId: number;
  eventoNombre: string;
  linkConsulta: string;
  mesaEtiqueta: string;
  tipoNombre?: string;
  editable: boolean;
  tipos: Tipo[];
  mesasLibres: Mesa[];
}) {
  const qr = await qrDataUrl(r.codigo);
  const est = ESTADO_RESERVA[r.estado];
  const waCliente = linkWhatsapp(
    r.telefono,
    `Hola ${r.nombre}, tu reserva para ${eventoNombre} tiene el código ${r.codigo} (mesa ${mesaEtiqueta}). ` +
      `Estado: ${est.label}. Consulta tu reserva y el QR aquí: ${linkConsulta}`,
  );
  const db = await getDb();
  const actual = r.mesaId ? ((await db.select().from(schema.mesas).where(eq(schema.mesas.id, r.mesaId)))[0] ?? null) : null;
  const otrosEstados: { estado: EstadoReserva; label: string; clase: string; confirmar?: string }[] = [];
  if (r.estado !== "confirmada" && r.estado !== "cancelada")
    otrosEstados.push({ estado: "confirmada", label: "Confirmar pago", clase: "boton" });
  if (r.estado !== "cancelada")
    otrosEstados.push({
      estado: "cancelada",
      label: "Cancelar reserva",
      clase: "boton-peligro",
      confirmar: `¿Cancelar la reserva ${r.codigo}? La mesa quedará libre.`,
    });
  if (r.estado === "cancelada" || r.estado === "confirmada")
    otrosEstados.push({
      estado: "pendiente_pago",
      label: r.estado === "cancelada" ? "Reactivar" : "Volver a pendiente",
      clase: "boton-sec",
    });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-6">
      <Link href={cerrarHref} scroll={false} aria-label="Cerrar" className="absolute inset-0" />
      <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-linea bg-carbon p-6 sm:rounded-3xl">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="etiqueta">Reserva · {CANAL_RESERVA[r.canal]}</p>
            <p className="titulo degradado-texto text-4xl tracking-widest">{r.codigo}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              <Chip clase={est.clase}>{est.label}</Chip>
              {r.ingreso && <Chip clase="bg-white/10 text-white">Ingresó</Chip>}
            </div>
          </div>
          <Link href={cerrarHref} scroll={false} className="boton-mini">
            Cerrar ✕
          </Link>
        </div>

        <div className="grid gap-6 sm:grid-cols-[auto_1fr]">
          <div className="text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt={`QR ${r.codigo}`} className="mx-auto h-44 w-44 rounded-2xl bg-white p-2" />
            <a href={qr} download={`reserva-${r.codigo}.png`} className="boton-mini mt-2">
              Descargar QR
            </a>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="etiqueta">Cliente</dt>
              <dd className="font-semibold">{r.nombre}</dd>
            </div>
            <div>
              <dt className="etiqueta">Teléfono</dt>
              <dd>{r.telefono}</dd>
            </div>
            <div>
              <dt className="etiqueta">Mesa</dt>
              <dd className="font-semibold">
                {mesaEtiqueta}
                {tipoNombre && <span className="text-tenue"> · {tipoNombre}</span>}
              </dd>
            </div>
            <div>
              <dt className="etiqueta">Personas</dt>
              <dd>{r.personas}</dd>
            </div>
            <div>
              <dt className="etiqueta">Valor</dt>
              <dd>{pesos(r.valor)}</dd>
            </div>
            <div>
              <dt className="etiqueta">Consumible</dt>
              <dd>{pesos(r.consumible)}</dd>
            </div>
            {r.email && (
              <div className="col-span-2">
                <dt className="etiqueta">Correo</dt>
                <dd>{r.email}</dd>
              </div>
            )}
            <div>
              <dt className="etiqueta">Comprobante</dt>
              <dd><Archivo url={r.comprobanteUrl} label="Ver comprobante" /></dd>
            </div>
            <div>
              <dt className="etiqueta">Creada</dt>
              <dd className="text-tenue">{fechaHora(r.createdAt)}</dd>
            </div>
            {r.notas && !editable && (
              <div className="col-span-2">
                <dt className="etiqueta">Notas</dt>
                <dd className="text-neutral-300">{r.notas}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {waCliente && (
            <a href={waCliente} target="_blank" rel="noreferrer" className="boton-sec">
              Enviar código por WhatsApp
            </a>
          )}
          <CopiarLink url={linkConsulta} label="Copiar link de la reserva" />
        </div>

        {editable && (
          <div className="mt-6 space-y-5 border-t border-linea pt-5">
            <div className="flex flex-wrap gap-2">
              {otrosEstados.map((o) => (
                <FormAccion
                  key={o.estado}
                  action={cambiarEstadoReserva.bind(null, eventoId, r.id, o.estado as "confirmada" | "cancelada" | "pendiente_pago")}
                  confirmar={o.confirmar}
                >
                  <Enviar className={o.clase}>{o.label}</Enviar>
                </FormAccion>
              ))}
              {r.estado !== "cancelada" && (
                <FormAccion action={marcarIngreso.bind(null, eventoId, r.id)}>
                  <Enviar className="boton-sec">{r.ingreso ? "Desmarcar ingreso" : "Marcar ingresó"}</Enviar>
                </FormAccion>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormAccion action={cambiarMesa.bind(null, eventoId, r.id)} className="space-y-2">
                <label className="etiqueta">Cambiar mesa</label>
                <SelectMesas tipos={tipos} mesas={mesasLibres} actual={actual} />
                <Enviar className="boton-sec">Mover</Enviar>
              </FormAccion>
              <FormAccion action={subirComprobanteInterno.bind(null, eventoId, r.id)} className="space-y-2">
                <label className="etiqueta">{r.comprobanteUrl ? "Reemplazar comprobante" : "Subir comprobante"}</label>
                <input name="comprobante" type="file" accept="image/*,application/pdf" className="campo" required />
                <Enviar className="boton-sec" pendiente="Subiendo…">Subir</Enviar>
              </FormAccion>
            </div>

            <FormAccion action={guardarNotasReserva.bind(null, eventoId, r.id)} className="grid gap-3 sm:grid-cols-[6rem_1fr_auto] sm:items-end">
              <div>
                <label className="etiqueta">Personas</label>
                <input name="personas" type="number" min={1} defaultValue={r.personas} className="campo" required />
              </div>
              <div>
                <label className="etiqueta">Notas</label>
                <input name="notas" defaultValue={r.notas ?? ""} className="campo" />
              </div>
              <Enviar className="boton-sec">Guardar</Enviar>
            </FormAccion>
          </div>
        )}
      </div>
    </div>
  );
}
