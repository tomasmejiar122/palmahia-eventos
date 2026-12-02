import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { obtenerEvento, resumenFinanciero } from "@/lib/evento";
import { fechaHora, fechaLarga, pesos } from "@/lib/formato";
import { Barra, Chip, Seccion } from "@/components/ui";
import { FormAccion, Enviar } from "@/components/form-accion";
import { BotonImprimir } from "./imprimir";
import { guardarCierre, marcarCerrado } from "./acciones";

export const metadata = { title: "Cierre" };

const RUBRO_MERCANCIA = "Costo de mercancía vendida";
const RUBRO_CORTESIAS = "Cortesías";

/** Diferencia con signo y color: positivo es bueno salvo que se indique lo contrario */
function Dif({ valor, invertir = false }: { valor: number; invertir?: boolean }) {
  const bueno = invertir ? valor <= 0 : valor >= 0;
  return (
    <span className={`font-semibold tabular-nums ${valor === 0 ? "text-tenue" : bueno ? "text-exito" : "text-red-400"}`}>
      {valor > 0 ? "+" : valor < 0 ? "−" : ""}
      {pesos(Math.abs(valor))}
    </span>
  );
}

function Campo({ name, label, valor }: { name: string; label: string; valor: number | undefined }) {
  return (
    <label>
      <span className="etiqueta">{label}</span>
      <input name={name} inputMode="numeric" defaultValue={valor ? String(valor) : ""} placeholder="$ 0" className="campo" />
    </label>
  );
}

export default async function CierrePage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requerirUsuario();
  const { id } = await params;
  const ev = await obtenerEvento(id);
  if (!puede(u.rol, "ver_todo")) throw new Error("No tienes permiso para ver esta página.");
  const puedeLlenar = puede(u.rol, "llenar_cierre");
  const esAdmin = u.rol === "admin";

  const r = await resumenFinanciero(ev.id);
  const c = r.cierre;

  let actualizadoPor: string | null = null;
  if (c?.actualizadoPor) {
    const db = await getDb();
    const [usr] = await db
      .select({ nombre: schema.usuarios.nombre })
      .from(schema.usuarios)
      .where(eq(schema.usuarios.id, c.actualizadoPor));
    actualizadoPor = usr?.nombre ?? null;
  }

  const proyectadoPorTipo = (tipo: "mercancia" | "boleteria" | "otro") =>
    r.ingresos.filter((i) => i.tipo === tipo).reduce((a, i) => a + i.valor, 0);
  const filasIngreso = [
    { label: "Ventas de mercancía", proyectado: proyectadoPorTipo("mercancia"), real: r.ventasReales },
    { label: "Boletería", proyectado: proyectadoPorTipo("boleteria"), real: r.boleteriaReal },
    { label: "Patrocinio aprobado", proyectado: 0, real: r.patrocinioAprobado },
    { label: "Otros ingresos", proyectado: proyectadoPorTipo("otro"), real: 0 },
  ];

  const rubroMercancia = r.rubros.find((x) => x.rubro === RUBRO_MERCANCIA);
  const rubroCortesias = r.rubros.find((x) => x.rubro === RUBRO_CORTESIAS);
  const diferenciaCuadre = r.ventasReales - r.posTotal;

  const mediosPago = [
    { label: "Efectivo", valor: c?.ventasEfectivo ?? 0 },
    { label: "Tarjeta", valor: c?.ventasTarjeta ?? 0 },
    { label: "Transferencia", valor: c?.ventasTransferencia ?? 0 },
    { label: "Otros", valor: c?.ventasOtros ?? 0 },
  ];

  return (
    <div className="space-y-6">
      {puedeLlenar && (
        <Seccion titulo="Ejecución real" className="no-imprimir">
          <p className="mb-4 text-sm text-tenue">
            Ventas del sistema oficial por medio de pago, boletería y costo real de la mercancía vendida. Los gastos
            reales se registran en la pestaña Gastos.
          </p>
          <FormAccion action={guardarCierre.bind(null, ev.id)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Campo name="ventasEfectivo" label="Ventas en efectivo" valor={c?.ventasEfectivo} />
              <Campo name="ventasTarjeta" label="Ventas con tarjeta" valor={c?.ventasTarjeta} />
              <Campo name="ventasTransferencia" label="Ventas por transferencia" valor={c?.ventasTransferencia} />
              <Campo name="ventasOtros" label="Otros medios" valor={c?.ventasOtros} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo name="boleteriaReal" label="Boletería real" valor={c?.boleteriaReal} />
              <Campo name="costoMercanciaReal" label="Costo real de la mercancía vendida" valor={c?.costoMercanciaReal} />
            </div>
            <label className="block">
              <span className="etiqueta">Observaciones y lecciones aprendidas</span>
              <textarea
                name="observaciones"
                rows={4}
                defaultValue={c?.observaciones ?? ""}
                className="campo"
                placeholder="Qué funcionó, qué no, qué hacer distinto la próxima vez…"
              />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <Enviar>Guardar ejecución real</Enviar>
              {c?.actualizadoEn && (
                <span className="text-xs text-tenue">
                  Última actualización: {fechaHora(c.actualizadoEn)}
                  {actualizadoPor ? ` por ${actualizadoPor}` : ""}
                </span>
              )}
            </div>
          </FormAccion>
        </Seccion>
      )}

      <div className="space-y-6 print:**:border-neutral-300! print:**:bg-transparent! print:**:bg-none! print:**:text-black!">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="titulo text-xl md:text-2xl">Informe proyectado vs. real</h2>
            <p className="mt-1 text-sm text-tenue">
              {ev.nombre} · {fechaLarga(ev.fecha)} · {ev.lugar}
            </p>
          </div>
          <div className="no-imprimir flex flex-wrap items-center gap-2">
            <BotonImprimir />
            {esAdmin &&
              (ev.estado === "cerrado" ? (
                <Chip clase="bg-exito/20 text-exito">Evento cerrado</Chip>
              ) : (
                <FormAccion
                  action={marcarCerrado.bind(null, ev.id)}
                  confirmar="¿Marcar el evento como cerrado?"
                >
                  <Enviar pendiente="Cerrando…">Marcar evento como cerrado</Enviar>
                </FormAccion>
              ))}
          </div>
        </div>

        {!c && (
          <p className="rounded-xl border border-alerta/40 bg-alerta/10 p-4 text-sm text-alerta">
            Aún no se ha registrado la ejecución real (ventas y boletería). Las cifras reales están incompletas.
          </p>
        )}

        {/* Utilidad */}
        <div className="degradado rounded-2xl p-6 text-white md:p-8 print:border print:p-4">
          <p className="text-xs font-semibold tracking-wider uppercase opacity-80">Utilidad</p>
          <div className="mt-3 grid gap-6 sm:grid-cols-3">
            <div>
              <p className="text-sm opacity-80">Proyectada</p>
              <p className="titulo text-3xl md:text-4xl">{pesos(r.utilidadProyectada)}</p>
            </div>
            <div>
              <p className="text-sm opacity-80">Real</p>
              <p className="titulo text-4xl md:text-5xl">{pesos(r.utilidadReal)}</p>
            </div>
            <div>
              <p className="text-sm opacity-80">Diferencia</p>
              <p className="titulo text-2xl md:text-3xl">
                {r.utilidadReal - r.utilidadProyectada >= 0 ? "+" : "−"}
                {pesos(Math.abs(r.utilidadReal - r.utilidadProyectada))}
              </p>
            </div>
          </div>
          <p className="mt-4 text-xs opacity-80">
            Real = ventas del sistema oficial + boletería real + patrocinio aprobado − gastos registrados.
          </p>
        </div>

        {/* Ingresos */}
        <Seccion titulo="Ingresos">
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Concepto</th>
                  <th className="text-right">Proyectado</th>
                  <th className="text-right">Real</th>
                  <th className="text-right">Diferencia</th>
                </tr>
              </thead>
              <tbody>
                {filasIngreso.map((f) => (
                  <tr key={f.label}>
                    <td>{f.label}</td>
                    <td className="text-right tabular-nums">{pesos(f.proyectado)}</td>
                    <td className="text-right tabular-nums">{pesos(f.real)}</td>
                    <td className="text-right">
                      <Dif valor={f.real - f.proyectado} />
                    </td>
                  </tr>
                ))}
                <tr className="font-bold">
                  <td>Total ingresos</td>
                  <td className="text-right tabular-nums">{pesos(r.ingresoProyectado)}</td>
                  <td className="text-right tabular-nums">{pesos(r.ingresoReal)}</td>
                  <td className="text-right">
                    <Dif valor={r.ingresoReal - r.ingresoProyectado} />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          {r.patrocinios.length > 0 && (
            <p className="mt-3 text-xs text-tenue">
              Patrocinios aprobados:{" "}
              {r.patrocinios
                .map((p) => `${p.nombre} (${pesos(p.aprobadoDinero + p.aprobadoProducto)})`)
                .join(" · ")}
            </p>
          )}
        </Seccion>

        {/* Gastos por rubro */}
        <Seccion titulo="Gastos por rubro">
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Rubro</th>
                  <th className="text-right">Presupuestado</th>
                  <th className="text-right">Ejecutado</th>
                  <th className="text-right">Diferencia</th>
                  <th className="w-32 print:hidden">Uso</th>
                </tr>
              </thead>
              <tbody>
                {r.rubros.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-center text-tenue">
                      Sin rubros presupuestados ni gastos registrados.
                    </td>
                  </tr>
                )}
                {r.rubros.map((x) => {
                  const pasado = x.ejecutado > x.presupuestado;
                  return (
                    <tr key={x.rubroId} className={pasado ? "bg-carmesi/10" : ""}>
                      <td>
                        {x.rubro}
                        <span className="ml-2 text-xs text-tenue">{x.tipo === "fijo" ? "fijo" : "variable"}</span>
                      </td>
                      <td className="text-right tabular-nums">{pesos(x.presupuestado)}</td>
                      <td className={`text-right tabular-nums ${pasado ? "font-bold text-red-400" : ""}`}>
                        {pesos(x.ejecutado)}
                      </td>
                      <td className="text-right">
                        <Dif valor={x.presupuestado - x.ejecutado} />
                      </td>
                      <td className="align-middle print:hidden">
                        <Barra valor={x.ejecutado} max={x.presupuestado} />
                      </td>
                    </tr>
                  );
                })}
                <tr className="font-bold">
                  <td>Total gastos</td>
                  <td className="text-right tabular-nums">{pesos(r.gastoPresupuestado)}</td>
                  <td className={`text-right tabular-nums ${r.gastoEjecutado > r.gastoPresupuestado ? "text-red-400" : ""}`}>
                    {pesos(r.gastoEjecutado)}
                  </td>
                  <td className="text-right">
                    <Dif valor={r.gastoPresupuestado - r.gastoEjecutado} />
                  </td>
                  <td className="print:hidden" />
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-tenue">
            Diferencia = presupuestado − ejecutado. En rojo, los rubros que se pasaron del presupuesto.
          </p>

          <div className="mt-5 rounded-xl bg-grafito p-4">
            <p className="etiqueta">Costo real de la mercancía vendida (informativo)</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              <div>
                <p className="text-xs text-tenue">Presupuestado en el rubro</p>
                <p className="text-lg font-bold tabular-nums">{pesos(rubroMercancia?.presupuestado ?? 0)}</p>
              </div>
              <div>
                <p className="text-xs text-tenue">Reportado en el cierre</p>
                <p className="text-lg font-bold tabular-nums">{pesos(c?.costoMercanciaReal ?? 0)}</p>
              </div>
              <div>
                <p className="text-xs text-tenue">Diferencia</p>
                <p className="text-lg">
                  <Dif valor={(rubroMercancia?.presupuestado ?? 0) - (c?.costoMercanciaReal ?? 0)} />
                </p>
              </div>
            </div>
            <p className="mt-2 text-xs text-tenue">
              Este valor no se suma a los gastos ejecutados: los gastos reales se registran en la pestaña Gastos.
            </p>
          </div>
        </Seccion>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Cuadre */}
          <Seccion titulo="Cuadre de ventas">
            <table className="tabla">
              <tbody>
                {mediosPago.map((m) => (
                  <tr key={m.label}>
                    <td className="text-tenue">{m.label}</td>
                    <td className="text-right tabular-nums">{pesos(m.valor)}</td>
                  </tr>
                ))}
                <tr className="font-bold">
                  <td>Ventas sistema oficial</td>
                  <td className="text-right tabular-nums">{pesos(r.ventasReales)}</td>
                </tr>
                <tr>
                  <td>
                    PoS paralelo <span className="text-xs text-tenue">({r.posPedidos} pedidos)</span>
                  </td>
                  <td className="text-right tabular-nums">{pesos(r.posTotal)}</td>
                </tr>
                <tr className="font-bold">
                  <td>Diferencia (oficial − PoS)</td>
                  <td className="text-right">
                    <span
                      className={`tabular-nums ${diferenciaCuadre === 0 ? "text-exito" : "text-alerta"}`}
                    >
                      {diferenciaCuadre > 0 ? "+" : diferenciaCuadre < 0 ? "−" : ""}
                      {pesos(Math.abs(diferenciaCuadre))}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="mt-3 text-xs text-tenue">
              El PoS paralelo no cobra ni factura: sirve para verificar que lo vendido cuadre con el sistema oficial.
            </p>
          </Seccion>

          {/* Aforo y cortesías */}
          <Seccion titulo="Aforo y cortesías">
            <table className="tabla">
              <tbody>
                <tr>
                  <td className="text-tenue">Aforo proyectado</td>
                  <td className="text-right font-semibold tabular-nums">{ev.aforoProyectado}</td>
                </tr>
                <tr>
                  <td className="text-tenue">Ingresos por manillas</td>
                  <td className="text-right font-semibold tabular-nums">
                    {r.aforoReal}
                    {ev.aforoProyectado > 0 && (
                      <span className="ml-2 text-xs text-tenue">
                        ({Math.round((r.aforoReal / ev.aforoProyectado) * 100)}%)
                      </span>
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="text-tenue">Personas en reservas confirmadas</td>
                  <td className="text-right font-semibold tabular-nums">{r.reservasPersonas}</td>
                </tr>
                <tr>
                  <td className="text-tenue">Valor de reservas confirmadas</td>
                  <td className="text-right font-semibold tabular-nums">{pesos(r.reservasTotal)}</td>
                </tr>
                <tr>
                  <td className="text-tenue">Costo de cortesías</td>
                  <td className="text-right font-semibold tabular-nums">{pesos(r.cortesias)}</td>
                </tr>
                <tr>
                  <td className="text-tenue">Presupuestado en rubro Cortesías</td>
                  <td className="text-right font-semibold tabular-nums">{pesos(rubroCortesias?.presupuestado ?? 0)}</td>
                </tr>
              </tbody>
            </table>
            <div className="mt-4 print:hidden">
              <p className="etiqueta">Manillas vs. aforo proyectado</p>
              <Barra valor={r.aforoReal} max={ev.aforoProyectado} />
            </div>
          </Seccion>
        </div>

        <Seccion titulo="Observaciones y lecciones">
          {c?.observaciones ? (
            <p className="text-sm whitespace-pre-line">{c.observaciones}</p>
          ) : (
            <p className="text-sm text-tenue">Sin observaciones registradas.</p>
          )}
          {c?.actualizadoEn && (
            <p className="mt-3 text-xs text-tenue">
              Ejecución real actualizada {fechaHora(c.actualizadoEn)}
              {actualizadoPor ? ` por ${actualizadoPor}` : ""}.
            </p>
          )}
        </Seccion>
      </div>
    </div>
  );
}
