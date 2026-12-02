import Link from "next/link";
import { desc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requerirPermiso } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { ESTADO_EVENTO } from "@/lib/evento";
import { fechaLarga, hoyISO } from "@/lib/formato";
import { Chip, Encabezado, LinkBoton, Vacio } from "@/components/ui";

export const metadata = { title: "Eventos" };

export default async function EventosPage() {
  const u = await requerirPermiso("ver_todo");
  const db = await getDb();
  const eventos = await db.select().from(schema.eventos).orderBy(desc(schema.eventos.fecha));
  const hoy = hoyISO();
  const proximos = eventos.filter((e) => e.fecha >= hoy).reverse();
  const pasados = eventos.filter((e) => e.fecha < hoy);

  const lista = (items: typeof eventos) => (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {items.map((e) => (
        <Link
          key={e.id}
          href={`/eventos/${e.id}`}
          className="tarjeta group block transition hover:border-naranja"
        >
          <div className="mb-3 flex items-start justify-between gap-2">
            <p className="text-sm font-semibold text-naranja">{fechaLarga(e.fecha)}</p>
            <Chip clase={ESTADO_EVENTO[e.estado].clase}>{ESTADO_EVENTO[e.estado].label}</Chip>
          </div>
          <h3 className="titulo text-lg group-hover:degradado-texto">{e.nombre}</h3>
          <p className="mt-2 text-sm text-tenue">
            {e.lugar} · {e.horaInicio} · {e.aforoProyectado} personas
          </p>
        </Link>
      ))}
    </div>
  );

  return (
    <>
      <Encabezado titulo="Eventos" sub="Todo lo de cada evento, desde el presupuesto hasta el cierre.">
        {puede(u.rol, "crear_presupuesto") && <LinkBoton href="/eventos/nuevo">+ Nuevo evento</LinkBoton>}
      </Encabezado>
      <h2 className="etiqueta mb-3">Próximos</h2>
      {proximos.length ? lista(proximos) : <Vacio>No hay eventos próximos.</Vacio>}
      {pasados.length > 0 && (
        <>
          <h2 className="etiqueta mt-10 mb-3">Anteriores</h2>
          {lista(pasados)}
        </>
      )}
    </>
  );
}
