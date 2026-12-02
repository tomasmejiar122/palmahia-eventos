import Link from "next/link";
import { alias } from "drizzle-orm/pg-core";
import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requerirPermiso } from "@/lib/sesion";
import { resumenFinanciero } from "@/lib/evento";
import { fechaLarga, pesos } from "@/lib/formato";
import { Encabezado, Seccion, Vacio } from "@/components/ui";
import { TarjetaSolicitud } from "@/components/tarjeta-solicitud";

export const metadata = { title: "Aprobaciones" };

export default async function AprobacionesPage() {
  await requerirPermiso("aprobar_solicitud");
  const db = await getDb();
  const s = schema;

  const presupuestos = await db
    .select({ ev: s.eventos, quien: s.usuarios.nombre })
    .from(s.eventos)
    .leftJoin(s.usuarios, eq(s.usuarios.id, s.eventos.creadoPor))
    .where(eq(s.eventos.estado, "presupuesto_pendiente"))
    .orderBy(asc(s.eventos.fecha));
  const fins = await Promise.all(presupuestos.map((p) => resumenFinanciero(p.ev.id)));

  const solicitante = alias(s.usuarios, "solicitante");
  const solicitudes = await db
    .select({ sol: s.solicitudes, rubro: s.rubros.nombre, quien: solicitante.nombre, evento: s.eventos.nombre })
    .from(s.solicitudes)
    .innerJoin(s.rubros, eq(s.rubros.id, s.solicitudes.rubroId))
    .innerJoin(s.eventos, eq(s.eventos.id, s.solicitudes.eventoId))
    .leftJoin(solicitante, eq(solicitante.id, s.solicitudes.solicitadoPor))
    .where(eq(s.solicitudes.estado, "pendiente"))
    .orderBy(desc(s.solicitudes.createdAt));

  return (
    <>
      <Encabezado titulo="Aprobaciones" sub="Presupuestos y gastos por fuera del presupuesto que esperan tu decisión." />
      <div className="space-y-6">
        <Seccion titulo={`Presupuestos por aprobar (${presupuestos.length})`}>
          {presupuestos.length === 0 ? (
            <Vacio>No hay presupuestos pendientes.</Vacio>
          ) : (
            <ul className="space-y-2">
              {presupuestos.map(({ ev, quien }, i) => (
                <li key={ev.id}>
                  <Link
                    href={`/eventos/${ev.id}/presupuesto`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-linea p-4 hover:border-naranja"
                  >
                    <div>
                      <p className="titulo text-sm">{ev.nombre}</p>
                      <p className="mt-1 text-xs text-tenue">
                        {fechaLarga(ev.fecha)} · {ev.lugar} · creado por {quien ?? "—"}
                      </p>
                    </div>
                    <div className="text-right text-sm">
                      <p className="text-tenue">Utilidad proyectada</p>
                      <p className={`font-extrabold ${fins[i].utilidadProyectada >= 0 ? "text-exito" : "text-red-400"}`}>
                        {pesos(fins[i].utilidadProyectada)}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Seccion>

        <Seccion titulo={`Gastos por fuera del presupuesto (${solicitudes.length})`}>
          {solicitudes.length === 0 ? (
            <Vacio>No hay solicitudes pendientes.</Vacio>
          ) : (
            <div className="space-y-3">
              {solicitudes.map(({ sol, rubro, quien, evento }) => (
                <TarjetaSolicitud key={sol.id} s={{ ...sol, rubro, solicitante: quien, evento }} puedeResolver />
              ))}
            </div>
          )}
        </Seccion>
      </div>
    </>
  );
}
