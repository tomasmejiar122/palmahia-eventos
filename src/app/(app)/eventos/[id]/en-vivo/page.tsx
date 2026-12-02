import Link from "next/link";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { obtenerEvento } from "@/lib/evento";
import { hora, pesos } from "@/lib/formato";
import { Barra, Seccion, Vacio } from "@/components/ui";
import { FormAccion, Enviar } from "@/components/form-accion";
import { ContadorAforo } from "./contador-aforo";
import { eliminarCortesia, registrarCortesia } from "./acciones";

export const metadata = { title: "En vivo" };

/** Hora de Bogotá (0–23) de una fecha */
function horaBogota(d: Date): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "America/Bogota", hour: "2-digit", hourCycle: "h23" }).format(d),
  );
}

function etiquetaHora(h: number): string {
  const sig = (h + 1) % 24;
  return `${String(h).padStart(2, "0")}:00 – ${String(sig).padStart(2, "0")}:00`;
}

export default async function EnVivoPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requerirUsuario();
  const { id } = await params;
  const ev = await obtenerEvento(id);
  if (!puede(u.rol, "ver_todo") && !puede(u.rol, "registrar_en_vivo")) throw new Error("No tienes permiso para ver esta página.");
  const puedeRegistrar = puede(u.rol, "registrar_en_vivo");
  const puedeBorrarCortesia = u.rol === "admin" || u.rol === "mercadeo";
  const s = schema;
  const db = await getDb();

  const [ingresos, reservasRow, cortesias, rubroCortesias, posRow] = await Promise.all([
    db
      .select({ cantidad: s.ingresosAforo.cantidad, createdAt: s.ingresosAforo.createdAt })
      .from(s.ingresosAforo)
      .where(eq(s.ingresosAforo.eventoId, ev.id))
      .orderBy(asc(s.ingresosAforo.createdAt)),
    db
      .select({ personas: sql<number>`coalesce(sum(${s.reservas.personas}),0)::int` })
      .from(s.reservas)
      .where(and(eq(s.reservas.eventoId, ev.id), eq(s.reservas.estado, "confirmada"))),
    db
      .select({
        id: s.cortesias.id,
        descripcion: s.cortesias.descripcion,
        beneficiario: s.cortesias.beneficiario,
        cantidad: s.cortesias.cantidad,
        costo: s.cortesias.costo,
        createdAt: s.cortesias.createdAt,
        registradoPor: s.usuarios.nombre,
      })
      .from(s.cortesias)
      .leftJoin(s.usuarios, eq(s.usuarios.id, s.cortesias.registradoPor))
      .where(eq(s.cortesias.eventoId, ev.id))
      .orderBy(desc(s.cortesias.createdAt)),
    db
      .select({ presupuestado: sql<number>`coalesce(sum(${s.presupuestoGastos.valor}),0)::bigint` })
      .from(s.presupuestoGastos)
      .innerJoin(s.rubros, eq(s.rubros.id, s.presupuestoGastos.rubroId))
      .where(and(eq(s.presupuestoGastos.eventoId, ev.id), eq(s.rubros.nombre, "Cortesías"))),
    db
      .select({ total: sql<number>`coalesce(sum(${s.pedidos.total}),0)::bigint`, n: sql<number>`count(*)::int` })
      .from(s.pedidos)
      .where(and(eq(s.pedidos.eventoId, ev.id), eq(s.pedidos.anulado, false))),
  ]);

  const totalAforo = ingresos.reduce((a, r) => a + r.cantidad, 0);
  const reservasPersonas = Number(reservasRow[0]?.personas ?? 0);

  // Ingresos netos por hora de Bogotá, en orden cronológico
  const porHora: { h: number; n: number }[] = [];
  for (const r of ingresos) {
    const h = horaBogota(new Date(r.createdAt));
    const existente = porHora.find((x) => x.h === h);
    if (existente) existente.n += r.cantidad;
    else porHora.push({ h, n: r.cantidad });
  }
  const maxHora = Math.max(1, ...porHora.map((x) => x.n));

  const costoCortesias = cortesias.reduce((a, c) => a + c.costo * c.cantidad, 0);
  const presupuestoCortesias = Number(rubroCortesias[0]?.presupuestado ?? 0);
  const posTotal = Number(posRow[0]?.total ?? 0);
  const posPedidos = Number(posRow[0]?.n ?? 0);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <ContadorAforo
        eventoId={ev.id}
        total={totalAforo}
        aforoProyectado={ev.aforoProyectado}
        reservasPersonas={reservasPersonas}
        puedeRegistrar={puedeRegistrar}
      />

      <Seccion titulo="Ingresos por hora">
        {porHora.length === 0 ? (
          <Vacio>Aún no se han registrado manillas.</Vacio>
        ) : (
          <ul className="space-y-2">
            {porHora.map((x) => (
              <li key={x.h} className="grid grid-cols-[7.5rem_1fr_3rem] items-center gap-3 text-sm">
                <span className="text-tenue tabular-nums">{etiquetaHora(x.h)}</span>
                <div className="h-3 overflow-hidden rounded-full bg-grafito">
                  <div
                    className="degradado h-full rounded-full"
                    style={{ width: `${Math.max(0, (x.n / maxHora) * 100)}%` }}
                  />
                </div>
                <span className="text-right font-bold tabular-nums">{x.n}</span>
              </li>
            ))}
          </ul>
        )}
      </Seccion>

      <Seccion
        titulo="PoS paralelo"
        accion={
          <Link href={`/pos/${ev.id}`} className="boton-sec">
            Abrir PoS
          </Link>
        }
      >
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-grafito p-4">
            <p className="etiqueta">Consumo registrado</p>
            <p className="text-2xl font-extrabold">{pesos(posTotal)}</p>
          </div>
          <div className="rounded-xl bg-grafito p-4">
            <p className="etiqueta">Pedidos</p>
            <p className="text-2xl font-extrabold">{posPedidos}</p>
          </div>
        </div>
        <p className="mt-3 text-xs text-tenue">Sin contar pedidos anulados. El PoS paralelo no cobra ni factura.</p>
      </Seccion>

      <Seccion titulo="Cortesías">
        <div className="mb-5 rounded-xl bg-grafito p-4">
          <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="etiqueta">Costo de cortesías</p>
              <p className={`text-2xl font-extrabold ${presupuestoCortesias > 0 && costoCortesias > presupuestoCortesias ? "text-red-400" : ""}`}>
                {pesos(costoCortesias)}
              </p>
            </div>
            <div className="text-right">
              <p className="etiqueta">Presupuestado (rubro Cortesías)</p>
              <p className="text-lg font-bold">{pesos(presupuestoCortesias)}</p>
            </div>
          </div>
          <Barra valor={costoCortesias} max={presupuestoCortesias} />
          <p className="mt-3 text-xs text-tenue">
            El costo de las cortesías (cantidad × costo unitario) se compara contra lo presupuestado en el rubro
            «Cortesías» del presupuesto del evento.
            {presupuestoCortesias > 0 && costoCortesias > presupuestoCortesias && (
              <span className="font-semibold text-red-400"> Ya se superó lo presupuestado.</span>
            )}
          </p>
        </div>

        {puedeRegistrar && (
          <FormAccion action={registrarCortesia.bind(null, ev.id)} className="mb-6 grid gap-3 sm:grid-cols-2">
            <label className="sm:col-span-2">
              <span className="etiqueta">Qué se entregó</span>
              <input name="descripcion" required className="campo" placeholder="Ej.: botella de aguardiente" />
            </label>
            <label className="sm:col-span-2">
              <span className="etiqueta">A quién</span>
              <input name="beneficiario" className="campo" placeholder="Ej.: artista, influenciador, mesa 12" />
            </label>
            <label>
              <span className="etiqueta">Cantidad</span>
              <input name="cantidad" type="number" min={1} defaultValue={1} inputMode="numeric" className="campo" />
            </label>
            <label>
              <span className="etiqueta">Costo unitario</span>
              <input name="costo" inputMode="numeric" className="campo" placeholder="$ 0" />
            </label>
            <div className="sm:col-span-2">
              <Enviar>Registrar cortesía</Enviar>
            </div>
          </FormAccion>
        )}

        {cortesias.length === 0 ? (
          <Vacio>No se han registrado cortesías.</Vacio>
        ) : (
          <ul className="divide-y divide-linea">
            {cortesias.map((c) => (
              <li key={c.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {c.cantidad} × {c.descripcion}
                  </p>
                  <p className="text-xs text-tenue">
                    {c.beneficiario ? `Para ${c.beneficiario} · ` : ""}
                    {pesos(c.costo)} c/u · {hora(c.createdAt)}
                    {c.registradoPor ? ` · ${c.registradoPor}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="font-bold tabular-nums">{pesos(c.costo * c.cantidad)}</span>
                  {puedeBorrarCortesia && (
                    <FormAccion
                      action={eliminarCortesia.bind(null, ev.id, c.id)}
                      confirmar="¿Eliminar esta cortesía?"
                      mostrarOk={false}
                    >
                      <Enviar className="boton-mini" pendiente="…">
                        Eliminar
                      </Enviar>
                    </FormAccion>
                  )}
                </div>
              </li>
            ))}
            <li className="flex justify-between py-3 font-bold">
              <span>Total</span>
              <span>{pesos(costoCortesias)}</span>
            </li>
          </ul>
        )}
      </Seccion>
    </div>
  );
}
