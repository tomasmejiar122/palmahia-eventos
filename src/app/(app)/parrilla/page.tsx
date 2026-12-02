import Link from "next/link";
import { redirect } from "next/navigation";
import { and, asc, eq, gte, isNull, lt, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { fechaCorta, hora, hoyISO } from "@/lib/formato";
import { Chip, Encabezado, Seccion, Vacio } from "@/components/ui";
import { ESTADO_PIEZA, ESTADOS_PIEZA, diaBogota } from "../eventos/[id]/contenido/config";

export const metadata = { title: "Parrilla de contenido" };

const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];
const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function mesValido(v: string | string[] | undefined): string {
  const s = Array.isArray(v) ? v[0] : v;
  if (s && /^\d{4}-(0[1-9]|1[0-2])$/.test(s)) return s;
  return hoyISO().slice(0, 7);
}

function moverMes(mes: string, delta: number): string {
  const [y, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function ParrillaPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string | string[] }>;
}) {
  const u = await requerirUsuario();
  if (!puede(u.rol, "ver_todo")) redirect("/");
  const sp = await searchParams;
  const mes = mesValido(sp.mes);
  const [y, m] = mes.split("-").map(Number);
  const siguiente = moverMes(mes, 1);
  const anterior = moverMes(mes, -1);
  // Límites del mes en hora de Bogotá (UTC-5 fijo)
  const desde = new Date(`${mes}-01T00:00:00-05:00`);
  const hasta = new Date(`${siguiente}-01T00:00:00-05:00`);

  const db = await getDb();
  const s = schema;
  const columnas = {
    id: s.piezasContenido.id,
    tipo: s.piezasContenido.tipo,
    red: s.piezasContenido.red,
    estado: s.piezasContenido.estado,
    fechaPublicacion: s.piezasContenido.fechaPublicacion,
    eventoId: s.eventos.id,
    evento: s.eventos.nombre,
    fechaEvento: s.eventos.fecha,
  };

  const piezas = await db
    .select(columnas)
    .from(s.piezasContenido)
    .innerJoin(s.eventos, eq(s.eventos.id, s.piezasContenido.eventoId))
    .where(and(gte(s.piezasContenido.fechaPublicacion, desde), lt(s.piezasContenido.fechaPublicacion, hasta)))
    .orderBy(asc(s.piezasContenido.fechaPublicacion));

  const sinFecha = await db
    .select(columnas)
    .from(s.piezasContenido)
    .innerJoin(s.eventos, eq(s.eventos.id, s.piezasContenido.eventoId))
    .where(
      and(
        isNull(s.piezasContenido.fechaPublicacion),
        ne(s.eventos.estado, "cancelado"),
        ne(s.eventos.estado, "cerrado"),
      ),
    )
    .orderBy(asc(s.eventos.fecha), asc(s.piezasContenido.id));

  const eventosMes = await db
    .select({ id: s.eventos.id, nombre: s.eventos.nombre, fecha: s.eventos.fecha })
    .from(s.eventos)
    .where(
      and(
        gte(s.eventos.fecha, `${mes}-01`),
        lt(s.eventos.fecha, `${siguiente}-01`),
        ne(s.eventos.estado, "cancelado"),
      ),
    );

  const porDia = new Map<string, typeof piezas>();
  for (const p of piezas) {
    if (!p.fechaPublicacion) continue;
    const k = diaBogota(p.fechaPublicacion);
    const l = porDia.get(k) ?? [];
    l.push(p);
    porDia.set(k, l);
  }
  const eventosPorDia = new Map<string, typeof eventosMes>();
  for (const e of eventosMes) {
    const k = e.fecha.slice(0, 10);
    eventosPorDia.set(k, [...(eventosPorDia.get(k) ?? []), e]);
  }

  const diasMes = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const celdas: (string | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: diasMes }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (celdas.length % 7 !== 0) celdas.push(null);
  const hoy = hoyISO();
  const diasConAlgo = [...new Set([...porDia.keys(), ...eventosPorDia.keys()])].sort();

  return (
    <div className="space-y-6">
      <Encabezado titulo="Parrilla de contenido" sub="Todas las publicaciones de todos los eventos (hora de Bogotá).">
        <Link href={`/parrilla?mes=${anterior}`} className="boton-sec">
          ← {MESES[Number(anterior.slice(5)) - 1]}
        </Link>
        <Link href="/parrilla" className="boton-sec">
          Hoy
        </Link>
        <Link href={`/parrilla?mes=${siguiente}`} className="boton-sec">
          {MESES[Number(siguiente.slice(5)) - 1]} →
        </Link>
      </Encabezado>

      <section className="tarjeta">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="titulo text-xl">
            {MESES[m - 1]} <span className="text-naranja">{y}</span>
          </h2>
          <div className="flex flex-wrap gap-2">
            {ESTADOS_PIEZA.map((e) => (
              <Chip key={e} clase={ESTADO_PIEZA[e].clase}>
                {ESTADO_PIEZA[e].label}
              </Chip>
            ))}
          </div>
        </div>

        {/* Calendario (tablet y escritorio) */}
        <div className="hidden md:block">
          <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-linea bg-linea">
            {DIAS.map((d) => (
              <div key={d} className="bg-humo px-2 py-2 text-center text-xs font-semibold tracking-wider text-tenue uppercase">
                {d}
              </div>
            ))}
            {celdas.map((dia, i) => {
              if (!dia) return <div key={`v${i}`} className="min-h-28 bg-carbon/40" />;
              const lista = porDia.get(dia) ?? [];
              const evs = eventosPorDia.get(dia) ?? [];
              const esHoy = dia === hoy;
              return (
                <div key={dia} className="min-h-28 bg-carbon p-1.5">
                  <p
                    className={`mb-1 inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-bold ${
                      esHoy ? "degradado text-white" : "text-tenue"
                    }`}
                  >
                    {Number(dia.slice(8))}
                  </p>
                  <div className="space-y-1">
                    {evs.map((e) => (
                      <Link
                        key={`e${e.id}`}
                        href={`/eventos/${e.id}`}
                        className="block truncate rounded-md border border-naranja/60 px-1.5 py-0.5 text-[11px] font-bold text-naranja hover:bg-naranja/10"
                        title={`Evento: ${e.nombre}`}
                      >
                        ★ {e.nombre}
                      </Link>
                    ))}
                    {lista.map((p) => (
                      <Link
                        key={p.id}
                        href={`/eventos/${p.eventoId}/contenido`}
                        className={`block rounded-md px-1.5 py-1 text-[11px] leading-tight hover:brightness-125 ${ESTADO_PIEZA[p.estado].clase}`}
                        title={`${p.tipo} · ${p.evento} · ${ESTADO_PIEZA[p.estado].label}`}
                      >
                        <span className="font-bold">{p.fechaPublicacion ? hora(p.fechaPublicacion) : ""}</span>{" "}
                        {p.tipo}
                        <span className="block truncate opacity-75">
                          {p.evento}
                          {p.red ? ` · ${p.red}` : ""}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Agenda (celular) */}
        <div className="md:hidden">
          {diasConAlgo.length === 0 ? (
            <Vacio>No hay publicaciones programadas este mes.</Vacio>
          ) : (
            <ul className="space-y-4">
              {diasConAlgo.map((dia) => (
                <li key={dia}>
                  <p className={`etiqueta ${dia === hoy ? "text-naranja" : ""}`}>{fechaCorta(dia)}</p>
                  <div className="space-y-1.5">
                    {(eventosPorDia.get(dia) ?? []).map((e) => (
                      <Link
                        key={`e${e.id}`}
                        href={`/eventos/${e.id}`}
                        className="block rounded-lg border border-naranja/60 px-3 py-2 text-sm font-bold text-naranja"
                      >
                        ★ Evento: {e.nombre}
                      </Link>
                    ))}
                    {(porDia.get(dia) ?? []).map((p) => (
                      <PiezaFila key={p.id} p={p} />
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        {piezas.length === 0 && (
          <p className="mt-4 hidden text-center text-sm text-tenue md:block">
            No hay publicaciones programadas este mes.
          </p>
        )}
      </section>

      <Seccion titulo="Piezas sin fecha" accion={<span className="text-xs text-tenue">{sinFecha.length}</span>}>
        {sinFecha.length === 0 ? (
          <Vacio>Todas las piezas de los eventos activos tienen fecha.</Vacio>
        ) : (
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {sinFecha.map((p) => (
              <PiezaFila key={p.id} p={p} />
            ))}
          </div>
        )}
      </Seccion>
    </div>
  );
}

function PiezaFila({
  p,
}: {
  p: {
    id: number;
    tipo: string;
    red: string | null;
    estado: keyof typeof ESTADO_PIEZA;
    fechaPublicacion: Date | null;
    eventoId: number;
    evento: string;
    fechaEvento: string;
  };
}) {
  const est = ESTADO_PIEZA[p.estado];
  return (
    <Link
      href={`/eventos/${p.eventoId}/contenido`}
      className="flex items-center gap-3 rounded-lg border border-linea bg-negro/60 px-3 py-2 transition hover:border-naranja"
    >
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${est.punto}`} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">
          {p.fechaPublicacion ? `${hora(p.fechaPublicacion)} · ` : ""}
          {p.tipo}
        </span>
        <span className="block truncate text-xs text-tenue">
          {p.evento} ({fechaCorta(p.fechaEvento)}){p.red ? ` · ${p.red}` : ""}
        </span>
      </span>
      <Chip clase={est.clase}>{est.label}</Chip>
    </Link>
  );
}
