/**
 * Festivos de Colombia (Ley 51 de 1983, "Ley Emiliani") y cálculo de días hábiles.
 */

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function utc(y: number, m: number, d: number): Date {
  return new Date(Date.UTC(y, m - 1, d));
}

function sumarDias(d: Date, n: number): Date {
  const r = new Date(d);
  r.setUTCDate(r.getUTCDate() + n);
  return r;
}

/** Traslada al lunes siguiente si no cae lunes */
function aLunes(d: Date): Date {
  const dia = d.getUTCDay();
  if (dia === 1) return d;
  return sumarDias(d, (8 - dia) % 7);
}

/** Domingo de Pascua (algoritmo anónimo gregoriano) */
function pascua(y: number): Date {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return utc(y, mes, dia);
}

const cache = new Map<number, Set<string>>();

export function festivosColombia(y: number): Set<string> {
  const c = cache.get(y);
  if (c) return c;
  const p = pascua(y);
  const lista: Date[] = [
    // Fijos
    utc(y, 1, 1),
    utc(y, 5, 1),
    utc(y, 7, 20),
    utc(y, 8, 7),
    utc(y, 12, 8),
    utc(y, 12, 25),
    // Trasladables a lunes
    aLunes(utc(y, 1, 6)),
    aLunes(utc(y, 3, 19)),
    aLunes(utc(y, 6, 29)),
    aLunes(utc(y, 8, 15)),
    aLunes(utc(y, 10, 12)),
    aLunes(utc(y, 11, 1)),
    aLunes(utc(y, 11, 11)),
    // Dependientes de Pascua
    sumarDias(p, -3), // Jueves Santo
    sumarDias(p, -2), // Viernes Santo
    aLunes(sumarDias(p, 39)), // Ascensión
    aLunes(sumarDias(p, 60)), // Corpus Christi
    aLunes(sumarDias(p, 68)), // Sagrado Corazón
  ];
  const s = new Set(lista.map(iso));
  cache.set(y, s);
  return s;
}

export function esHabil(d: Date): boolean {
  const dia = d.getUTCDay();
  if (dia === 0 || dia === 6) return false;
  return !festivosColombia(d.getUTCFullYear()).has(iso(d));
}

/** Fecha (YYYY-MM-DD) que está `n` días hábiles antes de `fechaISO`. */
export function restarDiasHabiles(fechaISO: string, n: number): string {
  let d = new Date(fechaISO.slice(0, 10) + "T00:00:00Z");
  let contados = 0;
  while (contados < n) {
    d = sumarDias(d, -1);
    if (esHabil(d)) contados++;
  }
  return iso(d);
}

export function restarDias(fechaISO: string, n: number): string {
  return iso(sumarDias(new Date(fechaISO.slice(0, 10) + "T00:00:00Z"), -n));
}
