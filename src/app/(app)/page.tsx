import Link from "next/link";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/db";
import { requerirUsuario } from "@/lib/sesion";
import { filtroMisTareas } from "@/lib/tareas";
import { ESTADO_EVENTO } from "@/lib/evento";
import { diasEntre, fechaCorta, fechaLarga, hoyISO } from "@/lib/formato";
import { Chip, Encabezado, Vacio } from "@/components/ui";
import { FormAccion, Enviar } from "@/components/form-accion";
import { completarTarea } from "./eventos/acciones";

export default async function InicioPage() {
  const u = await requerirUsuario();
  if (u.rol === "mesero") redirect("/pos");
  const db = await getDb();
  const hoy = hoyISO();

  const tareas = await db
    .select({ t: schema.tareas, evento: schema.eventos.nombre })
    .from(schema.tareas)
    .leftJoin(schema.eventos, eq(schema.eventos.id, schema.tareas.eventoId))
    .where(and(eq(schema.tareas.estado, "pendiente"), filtroMisTareas(u)))
    .orderBy(asc(schema.tareas.fechaLimite), asc(schema.tareas.createdAt));

  const proximos = await db
    .select()
    .from(schema.eventos)
    .where(and(gte(schema.eventos.fecha, hoy), inArray(schema.eventos.estado, ["presupuesto_aprobado", "presupuesto_pendiente"])))
    .orderBy(asc(schema.eventos.fecha))
    .limit(6);

  return (
    <>
      <Encabezado titulo={`Hola, ${u.nombre.split(" ")[0]}`} sub={fechaLarga(hoy)} />

      <div className="grid gap-8 xl:grid-cols-[1.4fr_1fr]">
        <section>
          <h2 className="etiqueta mb-3">Mis tareas ({tareas.length})</h2>
          {tareas.length === 0 ? (
            <Vacio>No tienes tareas pendientes.</Vacio>
          ) : (
            <ul className="space-y-2">
              {tareas.map(({ t, evento }) => {
                const dias = t.fechaLimite ? diasEntre(hoy, t.fechaLimite) : null;
                const vencida = dias !== null && dias < 0;
                const pronto = dias !== null && dias >= 0 && dias <= 3;
                return (
                  <li
                    key={t.id}
                    className={`tarjeta flex items-start justify-between gap-4 p-4 ${vencida ? "border-red-500/60" : pronto ? "border-alerta/60" : ""}`}
                  >
                    <div className="min-w-0">
                      {evento && <p className="text-xs font-semibold text-naranja">{evento}</p>}
                      {t.link ? (
                        <Link href={t.link} className="font-semibold hover:underline">
                          {t.titulo}
                        </Link>
                      ) : (
                        <p className="font-semibold">{t.titulo}</p>
                      )}
                      {t.descripcion && <p className="mt-1 text-sm text-tenue">{t.descripcion}</p>}
                      {t.fechaLimite && (
                        <p className="mt-2">
                          <Chip
                            clase={
                              vencida ? "bg-red-500/20 text-red-300" : pronto ? "bg-alerta/20 text-alerta" : "bg-grafito text-neutral-300"
                            }
                          >
                            {vencida ? `Vencida hace ${-dias!} días` : dias === 0 ? "Vence hoy" : `Vence ${fechaCorta(t.fechaLimite)} · ${dias} días`}
                          </Chip>
                        </p>
                      )}
                    </div>
                    <FormAccion action={completarTarea.bind(null, t.id)} mostrarOk={false}>
                      <Enviar className="boton-mini" pendiente="…">Hecha</Enviar>
                    </FormAccion>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <h2 className="etiqueta mb-3">Próximos eventos</h2>
          {proximos.length === 0 ? (
            <Vacio>No hay eventos próximos.</Vacio>
          ) : (
            <ul className="space-y-2">
              {proximos.map((e) => (
                <li key={e.id}>
                  <Link href={`/eventos/${e.id}`} className="tarjeta flex items-center justify-between gap-3 p-4 hover:border-naranja">
                    <div>
                      <p className="titulo text-sm">{e.nombre}</p>
                      <p className="mt-1 text-xs text-tenue">
                        {fechaLarga(e.fecha)} · {e.lugar}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="titulo degradado-texto text-xl">{diasEntre(hoy, e.fecha)}</p>
                      <p className="text-[10px] uppercase text-tenue">días</p>
                    </div>
                  </Link>
                  {e.estado === "presupuesto_pendiente" && (
                    <p className="mt-1 px-2">
                      <Chip clase={ESTADO_EVENTO[e.estado].clase}>{ESTADO_EVENTO[e.estado].label}</Chip>
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
