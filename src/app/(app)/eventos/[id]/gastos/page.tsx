import { alias } from "drizzle-orm/pg-core";
import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requerirPermiso } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { obtenerEvento, resumenFinanciero } from "@/lib/evento";
import { fechaHora, pesos } from "@/lib/formato";
import { Archivo, Barra, Kpi, Seccion, Vacio } from "@/components/ui";
import { FormAccion, Enviar } from "@/components/form-accion";
import { TarjetaSolicitud } from "@/components/tarjeta-solicitud";
import { adjuntarFactura, eliminarGasto, registrarGasto } from "./acciones";

export default async function GastosPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requerirPermiso("ver_todo");
  const { id } = await params;
  const ev = await obtenerEvento(id);
  const fin = await resumenFinanciero(ev.id);
  const db = await getDb();
  const s = schema;

  const rubros = await db.select().from(s.rubros).where(eq(s.rubros.activo, true)).orderBy(asc(s.rubros.orden));
  const rubrosPermitidos = u.rol === "mercadeo" ? rubros.filter((r) => r.tipo === "variable") : rubros;

  const gastos = await db
    .select({ g: s.gastos, rubro: s.rubros.nombre, quien: s.usuarios.nombre })
    .from(s.gastos)
    .innerJoin(s.rubros, eq(s.rubros.id, s.gastos.rubroId))
    .leftJoin(s.usuarios, eq(s.usuarios.id, s.gastos.registradoPor))
    .where(eq(s.gastos.eventoId, ev.id))
    .orderBy(desc(s.gastos.createdAt));

  const solicitante = alias(s.usuarios, "solicitante");
  const solicitudes = await db
    .select({ sol: s.solicitudes, rubro: s.rubros.nombre, quien: solicitante.nombre })
    .from(s.solicitudes)
    .innerJoin(s.rubros, eq(s.rubros.id, s.solicitudes.rubroId))
    .leftJoin(solicitante, eq(solicitante.id, s.solicitudes.solicitadoPor))
    .where(eq(s.solicitudes.eventoId, ev.id))
    .orderBy(desc(s.solicitudes.createdAt));

  const puedeRegistrar =
    puede(u.rol, "registrar_gasto") && (ev.estado === "presupuesto_aprobado" || ev.estado === "cerrado");
  const disponibleTotal = fin.gastoPresupuestado - fin.gastoEjecutado;

  return (
    <div className="space-y-6">
      <div className="grid gap-3 md:grid-cols-3">
        <Kpi label="Presupuestado" valor={pesos(fin.gastoPresupuestado)} />
        <Kpi
          label="Ejecutado"
          valor={pesos(fin.gastoEjecutado)}
          nota={<Barra valor={fin.gastoEjecutado} max={fin.gastoPresupuestado} />}
        />
        <Kpi label="Disponible" valor={pesos(disponibleTotal)} tono={disponibleTotal >= 0 ? "bien" : "mal"} />
      </div>

      {puedeRegistrar ? (
        <Seccion titulo="Registrar gasto">
          <FormAccion action={registrarGasto.bind(null, ev.id)} className="grid gap-3 md:grid-cols-4">
            <div className="md:col-span-2">
              <label className="etiqueta">Rubro</label>
              <select name="rubroId" className="campo" required defaultValue="">
                <option value="" disabled>
                  Selecciona el rubro…
                </option>
                {(["fijo", "variable"] as const).map((tipo) => {
                  const lista = rubrosPermitidos.filter((r) => r.tipo === tipo);
                  if (!lista.length) return null;
                  return (
                    <optgroup key={tipo} label={tipo === "fijo" ? "Fijos" : "Variables (mercadeo y experiencia)"}>
                      {lista.map((r) => {
                        const linea = fin.rubros.find((x) => x.rubroId === r.id);
                        const disp = (linea?.presupuestado ?? 0) - (linea?.ejecutado ?? 0);
                        return (
                          <option key={r.id} value={r.id}>
                            {r.nombre} — disponible {pesos(disp)}
                          </option>
                        );
                      })}
                    </optgroup>
                  );
                })}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="etiqueta">Descripción</label>
              <input name="descripcion" className="campo" required placeholder="¿Qué se pagó?" />
            </div>
            <div>
              <label className="etiqueta">Proveedor</label>
              <input name="proveedor" className="campo" />
            </div>
            <div>
              <label className="etiqueta">Valor</label>
              <input name="valor" inputMode="numeric" className="campo text-right" required placeholder="$ 0" />
            </div>
            <div className="md:col-span-2">
              <label className="etiqueta">Factura</label>
              <input name="factura" type="file" accept="image/*,application/pdf" className="campo" />
            </div>
            <div className="md:col-span-4">
              <label className="etiqueta">Justificación (solo si supera el rubro o es por fuera del presupuesto)</label>
              <textarea name="justificacion" rows={2} className="campo" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-4">
              <label className="flex items-center gap-2 text-sm text-neutral-300">
                <input type="checkbox" name="fuera" className="accent-naranja" /> Es una solicitud por fuera del presupuesto
              </label>
              <Enviar>Registrar</Enviar>
            </div>
          </FormAccion>
          <p className="mt-3 text-xs text-tenue">
            Si el gasto cabe en el rubro se registra directo. Si lo supera, se envía como solicitud a Valentina con su justificación.
          </p>
        </Seccion>
      ) : (
        ev.estado !== "presupuesto_aprobado" && (
          <Vacio>Los gastos se registran cuando el presupuesto está aprobado.</Vacio>
        )
      )}

      <Seccion titulo="Presupuestado vs. ejecutado por rubro">
        {fin.rubros.length === 0 ? (
          <Vacio>Sin líneas de presupuesto.</Vacio>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Rubro</th>
                  <th>Tipo</th>
                  <th className="text-right">Presupuestado</th>
                  <th className="text-right">Ejecutado</th>
                  <th className="w-40">Avance</th>
                  <th className="text-right">Disponible</th>
                </tr>
              </thead>
              <tbody>
                {fin.rubros.map((r) => (
                  <tr key={r.rubroId}>
                    <td className="font-semibold">{r.rubro}</td>
                    <td className="text-tenue">{r.tipo}</td>
                    <td className="text-right">{pesos(r.presupuestado)}</td>
                    <td className="text-right">{pesos(r.ejecutado)}</td>
                    <td className="pt-3">
                      <Barra valor={r.ejecutado} max={r.presupuestado} />
                    </td>
                    <td className={`text-right font-semibold ${r.presupuestado - r.ejecutado < 0 ? "text-red-400" : ""}`}>
                      {pesos(r.presupuestado - r.ejecutado)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Seccion>

      <Seccion titulo={`Solicitudes por fuera del presupuesto (${solicitudes.length})`}>
        {solicitudes.length === 0 ? (
          <Vacio>No hay solicitudes.</Vacio>
        ) : (
          <div className="space-y-3">
            {solicitudes.map(({ sol, rubro, quien }) => (
              <TarjetaSolicitud
                key={sol.id}
                s={{ ...sol, rubro, solicitante: quien }}
                puedeResolver={puede(u.rol, "aprobar_solicitud")}
              />
            ))}
          </div>
        )}
      </Seccion>

      <Seccion titulo={`Gastos registrados (${gastos.length})`}>
        {gastos.length === 0 ? (
          <Vacio>Aún no hay gastos.</Vacio>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Descripción</th>
                  <th>Rubro</th>
                  <th className="text-right">Valor</th>
                  <th>Factura</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {gastos.map(({ g, rubro, quien }) => (
                  <tr key={g.id}>
                    <td className="whitespace-nowrap text-tenue">{fechaHora(g.createdAt)}</td>
                    <td>
                      <p className="font-semibold">{g.descripcion}</p>
                      <p className="text-xs text-tenue">
                        {g.proveedor ? `${g.proveedor} · ` : ""}
                        {quien ?? "—"}
                        {g.solicitudId ? " · aprobado por fuera del presupuesto" : ""}
                      </p>
                    </td>
                    <td className="text-tenue">{rubro}</td>
                    <td className="text-right font-semibold">{pesos(g.valor)}</td>
                    <td>
                      {g.facturaUrl ? (
                        <Archivo url={g.facturaUrl} label="Ver factura" />
                      ) : puede(u.rol, "registrar_gasto") ? (
                        <FormAccion action={adjuntarFactura.bind(null, g.id)} className="flex items-center gap-2" mostrarOk={false}>
                          <input name="factura" type="file" accept="image/*,application/pdf" className="campo max-w-52 text-xs" required />
                          <Enviar className="boton-mini" pendiente="…">Subir</Enviar>
                        </FormAccion>
                      ) : (
                        <span className="text-xs text-alerta">Falta factura</span>
                      )}
                    </td>
                    <td>
                      {(u.rol === "admin" || g.registradoPor === u.id) && (
                        <FormAccion action={eliminarGasto.bind(null, g.id)} confirmar="¿Eliminar este gasto?" mostrarOk={false}>
                          <Enviar className="boton-mini" pendiente="…">Eliminar</Enviar>
                        </FormAccion>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Seccion>
    </div>
  );
}
