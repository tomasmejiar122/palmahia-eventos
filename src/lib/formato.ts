const cop = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

export function pesos(n: number | null | undefined): string {
  return cop.format(n ?? 0);
}

/** Convierte "1.250.000", "$ 1250000" o "1250000" en número entero. */
export function aNumero(v: FormDataEntryValue | null | undefined): number {
  if (v == null) return 0;
  const limpio = String(v).replace(/[^\d-]/g, "");
  const n = Number(limpio);
  return Number.isFinite(n) ? n : 0;
}

export function texto(v: FormDataEntryValue | null | undefined): string {
  return v == null ? "" : String(v).trim();
}

export function textoOpcional(v: FormDataEntryValue | null | undefined): string | null {
  const t = texto(v);
  return t === "" ? null : t;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** "2026-12-05" → "sáb 5 dic 2026" */
export function fechaLarga(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const f = new Date(Date.UTC(y, m - 1, d));
  return `${DIAS[f.getUTCDay()]} ${d} ${MESES[m - 1]} ${y}`;
}

export function fechaCorta(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MESES[m - 1]}`;
}

const ZONA = "America/Bogota";

export function fechaHora(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: ZONA,
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(d));
}

export function hora(d: Date | string): string {
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: ZONA,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(d));
}

/** Fecha de hoy en Bogotá, formato YYYY-MM-DD */
export function hoyISO(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date());
}

/** Hora actual en Bogotá "HH:MM" (24h) */
export function horaActualBogota(d = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONA,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
}

export function diasEntre(desdeISO: string, hastaISO: string): number {
  const a = Date.parse(desdeISO.slice(0, 10) + "T00:00:00Z");
  const b = Date.parse(hastaISO.slice(0, 10) + "T00:00:00Z");
  return Math.round((b - a) / 86400000);
}
