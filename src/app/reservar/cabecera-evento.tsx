import { fechaLarga } from "@/lib/formato";

type EventoPublico = {
  nombre: string;
  fecha: string;
  lugar: string;
  horaInicio: string;
  flyerUrl: string | null;
  flyerFinalUrl: string | null;
};

/** Nombre, fecha, lugar, hora y flyer del evento para las páginas públicas. */
export function CabeceraEvento({ ev, compacta = false }: { ev: EventoPublico; compacta?: boolean }) {
  const flyer = ev.flyerFinalUrl ?? ev.flyerUrl;
  const esImg = !!flyer && !/\.pdf(\?|$)/i.test(flyer);
  return (
    <div className="mb-6">
      {flyer && esImg && !compacta && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={flyer}
          alt={`Flyer de ${ev.nombre}`}
          className="mb-6 w-full rounded-2xl border border-linea object-cover shadow-2xl shadow-carmesi/20"
        />
      )}
      <h1 className={`titulo text-center ${compacta ? "text-2xl" : "text-3xl md:text-4xl"}`}>{ev.nombre}</h1>
      <p className="mt-3 text-center text-sm text-neutral-300">
        <span className="font-semibold text-naranja">{fechaLarga(ev.fecha)}</span> · {ev.horaInicio} · {ev.lugar}
      </p>
    </div>
  );
}
