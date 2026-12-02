import Link from "next/link";
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requerirPermiso } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { obtenerEvento, resumenFinanciero } from "@/lib/evento";
import { diasEntre, fechaCorta, hoyISO, pesos } from "@/lib/formato";
import { Barra, Chip, Kpi, Seccion, Vacio } from "@/components/ui";
import { FormAccion, Enviar } from "@/components/form-accion";
import { cambiarEstadoEvento } from "../acciones";

const ROL_CORTO: Record<string, string> = {
  admin: "Valentina",
  produccion: "Vanessa",
  diseno: "Valeria",
  promociones: "Jeny",
  ejecucion: "Andrés",
  mercadeo: "Jessica",
  mesero: "Meseros",
};

export default async function ResumenEventoPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requerirPermiso("ver_todo");
  const { id } = await params;
  const ev = await obtenerEvento(id);
  const fin = await resumenFinanciero(ev.id);
  const db = await getDb();
  const hoy = hoyISO();
  const s = schema;

  const tareas = await db
    .select()
    .from(s.tareas)
    .where(and(eq(s.tareas.eventoId, ev.id), eq(s.tareas.estado, "pendiente")))
    .orderBy(asc(s.tareas.fechaLimite));

  const contar = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;
  const [patTotal, piezasTotal, piezasPub, legalItems, legalOk, solicitudesPend] = await Promise.all([
    contar(db.select({ n: sql<number>`count(*)::int` }).from(s.patrocinadores).where(eq(s.patrocinadores.eventoId, ev.id))),
    contar(db.select({ n: sql<number>`count(*)::int` }).from(s.piezasContenido).where(eq(s.piezasContenido.eventoId, ev.id))),
    contar(
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(s.piezasContenido)
        .where(and(eq(s.piezasContenido.eventoId, ev.id), eq(s.piezasContenido.estado, "publicada"))),
    ),
    contar(db.select({ n: sql<number>`count(*)::int` }).from(s.legalizacionItems).where(eq(s.legalizacionItems.eventoId, ev.id))),
    contar(
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(s.legalizacionItems)
        .where(
          and(
            eq(s.legalizacionItems.eventoId, ev.id),
            sql`(select count(*) from ${s.legalizacionFotos} f where f.item_id = ${s.legalizacionItems.id}) >= ${s.legalizacionItems.fotosRequeridas}`,
          ),
        ),
    ),
    contar(
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(s.solicitudes)
        .where(and(eq(s.solicitudes.eventoId, ev.id), eq(s.solicitudes.estado, "pendiente"))),
    ),
  ]);

  const dias = diasEntre(hoy, ev.fecha);
  const pasos = [
    { label: "Presupuesto aprobado", ok: ev.estado !== "presupuesto_pendiente" && ev.estado !== "presupuesto_rechazado", href: "presupuesto" },
    { label: "Flyer inicial", ok: !!ev.flyerUrl, href: "patrocinios" },
    { label: `Patrocinios aprobados (${fin.patrocinios.length}/${patTotal})`, ok: fin.patrocinios.length > 0, href: "patrocinios" },
    { label: "Flyer final", ok: !!ev.flyerFinalUrl, href: "patrocinios" },
    { label: `Publicaciones (${piezasPub}/${piezasTotal})`, ok: piezasTotal > 0 && piezasPub === piezasTotal, href: "contenido" },
    { label: "Link de reservas abierto", ok: ev.reservasAbiertas, href: "reservas" },
    { label: `Legalización (${legalOk}/${legalItems})`, ok: legalItems > 0 && legalOk === legalItems, href: "legalizacion" },
    { label: "Cierre registrado", ok: !!fin.cierre, href: "cierre" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label={dias >= 0 ? "Faltan" : "Fue hace"}
          valor={`${Math.abs(dias)} días`}
          tono="acento"
          nota={ev.estado === "cerrado" ? "Evento cerrado" : undefined}
        />
        <Kpi
          label="Utilidad proyectada"
          valor={pesos(fin.utilidadProyectada + fin.patrocinioAprobado)}
          tono={fin.utilidadProyectada + fin.patrocinioAprobado >= 0 ? "bien" : "mal"}
          nota={`Incluye patrocinio aprobado ${pesos(fin.patrocinioAprobado)}`}
        />
        <Kpi
          label="Gasto ejecutado"
          valor={pesos(fin.gastoEjecutado)}
          nota={
            <>
              <Barra valor={fin.gastoEjecutado} max={fin.gastoPresupuestado} />
              <span className="mt-1 block">de {pesos(fin.gastoPresupuestado)} presupuestado</span>
            </>
          }
        />
        <Kpi
          label="Aforo"
          valor={`${fin.aforoReal} / ${ev.aforoProyectado}`}
          nota={`${fin.reservasPersonas} personas en reservas confirmadas`}
        />
      </div>

      {solicitudesPend > 0 && (
        <Link
          href={`/eventos/${ev.id}/gastos`}
          className="block rounded-2xl border border-alerta/60 bg-alerta/10 p-4 text-sm font-semibold text-alerta"
        >
          {solicitudesPend} solicitud(es) por fuera del presupuesto esperando aprobación →
        </Link>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Seccion titulo="Avance del evento">
          <ol className="space-y-2">
            {pasos.map((p) => (
              <li key={p.label}>
                <Link href={`/eventos/${ev.id}/${p.href}`} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-grafito">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      p.ok ? "degradado" : "border border-linea text-tenue"
                    }`}
                  >
                    {p.ok ? "✓" : ""}
                  </span>
                  <span className={`text-sm ${p.ok ? "text-white" : "text-neutral-400"}`}>{p.label}</span>
                </Link>
              </li>
            ))}
          </ol>
        </Seccion>

        <Seccion titulo={`Tareas pendientes (${tareas.length})`}>
          {tareas.length === 0 ? (
            <Vacio>No hay tareas pendientes para este evento.</Vacio>
          ) : (
            <ul className="divide-y divide-linea/60">
              {tareas.map((t) => {
                const d = t.fechaLimite ? diasEntre(hoy, t.fechaLimite) : null;
                return (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div>
                      {t.link ? (
                        <Link href={t.link} className="font-semibold hover:underline">
                          {t.titulo}
                        </Link>
                      ) : (
                        <span className="font-semibold">{t.titulo}</span>
                      )}
                      <p className="text-xs text-tenue">{t.rol ? ROL_CORTO[t.rol] : ""}</p>
                    </div>
                    {t.fechaLimite && (
                      <Chip clase={d! < 0 ? "bg-red-500/20 text-red-300" : d! <= 3 ? "bg-alerta/20 text-alerta" : "bg-grafito text-neutral-300"}>
                        {fechaCorta(t.fechaLimite)}
                      </Chip>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Seccion>
      </div>

      {puede(u.rol, "aprobar_presupuesto") && ev.estado !== "presupuesto_pendiente" && (
        <Seccion titulo="Estado del evento">
          <FormAccion action={cambiarEstadoEvento.bind(null, ev.id)} className="flex flex-wrap gap-2">
            {ev.estado !== "cerrado" && (
              <button name="estado" value="cerrado" className="boton-sec">Marcar como cerrado</button>
            )}
            {ev.estado !== "cancelado" && (
              <button name="estado" value="cancelado" className="boton-peligro">Cancelar evento</button>
            )}
            {(ev.estado === "cerrado" || ev.estado === "cancelado") && (
              <Enviar className="boton-sec">Reabrir</Enviar>
            )}
            <input type="hidden" name="estado" value="presupuesto_aprobado" />
          </FormAccion>
        </Seccion>
      )}
    </div>
  );
}
