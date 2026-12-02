import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requerirPermiso } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { obtenerEvento, resumenFinanciero } from "@/lib/evento";
import { fechaHora, pesos } from "@/lib/formato";
import { restarDiasHabiles } from "@/lib/festivos";
import { FormPresupuesto } from "@/components/form-presupuesto";
import { FormAccion, Enviar } from "@/components/form-accion";
import { Kpi, Seccion } from "@/components/ui";
import { actualizarPresupuesto, aprobarPresupuesto } from "../../acciones";

export default async function PresupuestoPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requerirPermiso("ver_todo");
  const { id } = await params;
  const ev = await obtenerEvento(id);
  const db = await getDb();
  const rubros = await db
    .select({ id: schema.rubros.id, nombre: schema.rubros.nombre, tipo: schema.rubros.tipo })
    .from(schema.rubros)
    .where(eq(schema.rubros.activo, true))
    .orderBy(asc(schema.rubros.orden));
  const gastos = await db.select().from(schema.presupuestoGastos).where(eq(schema.presupuestoGastos.eventoId, ev.id));
  const ingresos = await db.select().from(schema.presupuestoIngresos).where(eq(schema.presupuestoIngresos.eventoId, ev.id));
  const fin = await resumenFinanciero(ev.id);
  const puedeEditar = puede(u.rol, "editar_presupuesto") && ev.estado !== "cerrado";

  let aprobador: string | null = null;
  if (ev.aprobadoPor) {
    const [a] = await db.select({ n: schema.usuarios.nombre }).from(schema.usuarios).where(eq(schema.usuarios.id, ev.aprobadoPor));
    aprobador = a?.n ?? null;
  }

  return (
    <div className="space-y-6">
      {ev.estado === "presupuesto_pendiente" && puede(u.rol, "aprobar_presupuesto") && (
        <section className="rounded-2xl border border-alerta/60 bg-alerta/10 p-5">
          <h2 className="titulo mb-1 text-sm text-alerta">Presupuesto por aprobar</h2>
          <p className="mb-4 text-sm text-neutral-300">
            Utilidad proyectada {pesos(fin.utilidadProyectada)} · Gastos {pesos(fin.gastoPresupuestado)} · Ingresos{" "}
            {pesos(fin.ingresoProyectado)}
          </p>
          <FormAccion action={aprobarPresupuesto.bind(null, ev.id)} className="flex flex-wrap items-end gap-3">
            <div className="min-w-64 flex-1">
              <label className="etiqueta">Comentario (si rechazas)</label>
              <input name="motivo" className="campo" placeholder="¿Qué hay que corregir?" />
            </div>
            <button name="decision" value="aprobar" className="boton">Aprobar</button>
            <button name="decision" value="rechazar" className="boton-peligro">Rechazar</button>
          </FormAccion>
        </section>
      )}
      {ev.estado === "presupuesto_rechazado" && (
        <section className="rounded-2xl border border-carmesi bg-carmesi/20 p-5 text-sm">
          <p className="titulo mb-1 text-sm">Presupuesto rechazado</p>
          {ev.motivoRechazo && <p className="text-neutral-200">{ev.motivoRechazo}</p>}
          <p className="mt-2 text-tenue">Corrígelo y guárdalo: vuelve a quedar pendiente de aprobación.</p>
        </section>
      )}
      {aprobador && ev.aprobadoEn && (
        <p className="text-xs text-tenue">
          Aprobado por {aprobador} · {fechaHora(ev.aprobadoEn)}
        </p>
      )}
      {ev.requierePermiso && (
        <Seccion titulo="Permiso de espacio público">
          <p className="text-sm text-neutral-300">
            Fecha límite para radicarlo: <strong className="text-naranja">{restarDiasHabiles(ev.fecha, 20)}</strong> (20 días
            hábiles antes, sin contar fines de semana ni festivos).
          </p>
        </Seccion>
      )}
      <div className="grid gap-3 md:grid-cols-3">
        <Kpi label="Patrocinio aprobado" valor={pesos(fin.patrocinioAprobado)} nota="Se suma solo cuando se aprueba" tono="acento" />
        <Kpi label="Gasto ejecutado" valor={pesos(fin.gastoEjecutado)} nota={`de ${pesos(fin.gastoPresupuestado)} presupuestado`} />
        <Kpi
          label="Utilidad proyectada + patrocinio"
          valor={pesos(fin.utilidadProyectada + fin.patrocinioAprobado)}
          tono={fin.utilidadProyectada + fin.patrocinioAprobado >= 0 ? "bien" : "mal"}
        />
      </div>
      <FormPresupuesto
        action={actualizarPresupuesto.bind(null, ev.id)}
        rubros={rubros}
        soloLectura={!puedeEditar}
        defaults={{
          nombre: ev.nombre,
          fecha: ev.fecha,
          lugar: ev.lugar,
          horaInicio: ev.horaInicio,
          horaEntradaPersonal: ev.horaEntradaPersonal,
          aforoProyectado: ev.aforoProyectado,
          requierePermiso: ev.requierePermiso,
          gastos: gastos.map((g) => ({ rubroId: g.rubroId, descripcion: g.descripcion ?? "", valor: g.valor })),
          ingresos: ingresos.map((g) => ({ tipo: g.tipo, descripcion: g.descripcion ?? "", valor: g.valor })),
        }}
      />
    </div>
  );
}
