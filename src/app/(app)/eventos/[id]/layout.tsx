import { requerirUsuario } from "@/lib/sesion";
import { ESTADO_EVENTO, obtenerEvento } from "@/lib/evento";
import { fechaLarga } from "@/lib/formato";
import { Chip } from "@/components/ui";
import { Pestanas } from "@/components/pestanas";
import { redirect } from "next/navigation";

const PESTANAS = [
  { slug: "", label: "Resumen" },
  { slug: "presupuesto", label: "Presupuesto" },
  { slug: "patrocinios", label: "Patrocinios" },
  { slug: "contenido", label: "Contenido" },
  { slug: "semana-previa", label: "Semana previa y carta" },
  { slug: "gastos", label: "Gastos" },
  { slug: "reservas", label: "Mesas y reservas" },
  { slug: "en-vivo", label: "En vivo" },
  { slug: "legalizacion", label: "Legalización" },
  { slug: "cierre", label: "Cierre" },
];

export default async function EventoLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const u = await requerirUsuario();
  const { id } = await params;
  if (u.rol === "mesero") redirect(`/pos`);
  const ev = await obtenerEvento(id);
  const est = ESTADO_EVENTO[ev.estado];

  return (
    <div>
      <div className="relative -mx-4 -mt-6 mb-6 overflow-hidden px-4 pt-8 pb-6 md:-mx-10 md:-mt-10 md:px-10 md:pt-12">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-carmesi/50 via-negro to-negro" />
        <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-naranja/30 blur-3xl" />
        <div className="relative">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Chip clase={est.clase}>{est.label}</Chip>
            {ev.requierePermiso && <Chip clase="bg-white/10 text-white">Permiso espacio público</Chip>}
          </div>
          <h1 className="titulo text-3xl md:text-5xl">{ev.nombre}</h1>
          <p className="mt-3 text-sm text-neutral-300">
            <span className="font-semibold text-naranja">{fechaLarga(ev.fecha)}</span> · {ev.lugar} · Inicio {ev.horaInicio} ·
            Personal {ev.horaEntradaPersonal} · Aforo {ev.aforoProyectado}
          </p>
        </div>
      </div>
      <Pestanas base={`/eventos/${ev.id}`} items={PESTANAS} />
      {children}
    </div>
  );
}
