/** Configuración compartida de piezas de contenido (pestaña Contenido y Parrilla). */

export type EstadoPieza = "pendiente" | "en_diseno" | "revision" | "aprobada" | "publicada";

export const ESTADO_PIEZA: Record<EstadoPieza, { label: string; clase: string; punto: string }> = {
  pendiente: { label: "Pendiente", clase: "bg-grafito text-neutral-200", punto: "bg-neutral-400" },
  en_diseno: { label: "En diseño", clase: "bg-sky-500/20 text-sky-300", punto: "bg-sky-400" },
  revision: { label: "En revisión", clase: "bg-alerta/20 text-alerta", punto: "bg-alerta" },
  aprobada: { label: "Aprobada", clase: "bg-naranja/20 text-naranja", punto: "bg-naranja" },
  publicada: { label: "Publicada", clase: "bg-exito/20 text-exito", punto: "bg-exito" },
};

export const ESTADOS_PIEZA = Object.keys(ESTADO_PIEZA) as EstadoPieza[];

export const REDES = ["Instagram feed", "Instagram historias", "TikTok", "WhatsApp", "Facebook", "Otro"];

const ZONA = "America/Bogota";

/** Date → "YYYY-MM-DDTHH:MM" en hora de Bogotá (para inputs datetime-local). */
export function aInputBogota(d: Date | null | undefined): string {
  if (!d) return "";
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(d));
  const v = (t: string) => partes.find((p) => p.type === t)?.value ?? "00";
  return `${v("year")}-${v("month")}-${v("day")}T${v("hour")}:${v("minute")}`;
}

/** Valor de datetime-local interpretado como hora de Bogotá (UTC-5, sin horario de verano). */
export function deInputBogota(valor: string | null | undefined): Date | null {
  const v = (valor ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  const d = new Date(v + ":00-05:00");
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Date → "YYYY-MM-DD" del día en Bogotá. */
export function diaBogota(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(d);
}
