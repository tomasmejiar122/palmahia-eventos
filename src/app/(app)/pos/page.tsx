import Link from "next/link";
import { redirect } from "next/navigation";
import { requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { fechaLarga, hoyISO } from "@/lib/formato";
import { Chip, Encabezado, Vacio } from "@/components/ui";
import { eventosActivos } from "./datos";

export const metadata = { title: "PoS" };

export default async function PosPage() {
  const u = await requerirUsuario();
  if (!puede(u.rol, "usar_pos")) redirect("/");
  const eventos = await eventosActivos();
  const hoy = hoyISO();

  return (
    <>
      <Encabezado
        titulo="PoS"
        sub="Registro paralelo de pedidos durante el evento. No cobra ni factura."
      />
      {eventos.length === 0 ? (
        <Vacio>No hay eventos activos (aprobados para ayer, hoy o mañana).</Vacio>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {eventos.map((e) => (
            <Link
              key={e.id}
              href={`/pos/${e.id}`}
              className="tarjeta block transition hover:border-naranja active:scale-[.99]"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-naranja">{fechaLarga(e.fecha)}</p>
                {e.fecha === hoy && <Chip clase="bg-naranja/20 text-naranja">Hoy</Chip>}
              </div>
              <h2 className="titulo text-xl">{e.nombre}</h2>
              <p className="mt-2 text-sm text-tenue">
                {e.lugar} · Inicio {e.horaInicio}
              </p>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
