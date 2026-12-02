/**
 * Cálculo de precios por bloque horario (funciones puras, sirven en cliente y servidor).
 *
 * Un bloque rige desde su `horaInicio` hasta el inicio del siguiente bloque. Como los eventos
 * cruzan la medianoche, las horas se ordenan tomando como referencia la hora de inicio del
 * evento: una hora menor que el inicio del evento se considera del día siguiente
 * (evento 20:00 → bloque 20:00 va antes que el bloque 01:00).
 */

export type ModoBloque = "base" | "lista" | "porcentaje";

export type BloquePrecio = {
  id: number;
  nombre: string;
  horaInicio: string;
  modo: ModoBloque;
  porcentaje: number;
  categoria: string | null;
};

export type ProductoPrecio = {
  id: number;
  nombre: string;
  categoria: string;
  precioBase: number;
};

export type PrecioLista = { bloqueId: number; productoId: number; precio: number };

const DIA = 24 * 60;
/** Las horas que caen en las 8 h previas al inicio del evento se tratan como "antes del evento". */
const VENTANA_PREVIA = 16 * 60;

/** "HH:MM" → minutos desde medianoche (0..1439). Valores inválidos → 0. */
export function aMinutos(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm.trim());
  if (!m) return 0;
  const h = Math.min(23, Number(m[1]));
  const mi = Math.min(59, Number(m[2]));
  return h * 60 + mi;
}

/** Minutos transcurridos desde el inicio del evento (0..1439), cruzando medianoche. */
export function minutosDesdeInicio(hhmm: string, horaInicioEvento: string): number {
  return (aMinutos(hhmm) - aMinutos(horaInicioEvento) + DIA) % DIA;
}

/** Bloques ordenados cronológicamente dentro de la noche del evento. */
export function ordenarBloques<B extends { horaInicio: string; id?: number }>(bloques: B[], horaInicioEvento: string): B[] {
  return [...bloques].sort(
    (a, b) =>
      minutosDesdeInicio(a.horaInicio, horaInicioEvento) - minutosDesdeInicio(b.horaInicio, horaInicioEvento) ||
      (a.id ?? 0) - (b.id ?? 0),
  );
}

/**
 * Bloque vigente a una hora "HH:MM". Si la hora es anterior al primer bloque (o está en las
 * horas previas al inicio del evento), devuelve el primero. Sin bloques → null.
 */
export function bloqueVigente<B extends BloquePrecio>(bloques: B[], hora: string, horaInicioEvento: string): B | null {
  const orden = ordenarBloques(bloques, horaInicioEvento);
  if (orden.length === 0) return null;
  const ahora = minutosDesdeInicio(hora, horaInicioEvento);
  const previa = ahora >= VENTANA_PREVIA;
  let vigente: B | null = null;
  for (const b of orden) {
    const rel = minutosDesdeInicio(b.horaInicio, horaInicioEvento);
    // En la ventana previa al evento solo cuentan bloques que también empiezan en esa ventana.
    if (rel <= ahora && (!previa || rel >= VENTANA_PREVIA)) vigente = b;
  }
  return vigente ?? orden[0];
}

function mismaCategoria(a: string | null | undefined, b: string | null | undefined): boolean {
  return (a ?? "").trim().toLocaleLowerCase("es") === (b ?? "").trim().toLocaleLowerCase("es");
}

/** Índice "bloqueId-productoId" → precio de lista. */
export function indiceLista(precios: PrecioLista[]): Map<string, number> {
  return new Map(precios.map((p) => [`${p.bloqueId}-${p.productoId}`, p.precio]));
}

/** Precio efectivo de un producto en un bloque (sin bloque → precio base). Pesos enteros. */
export function precioEnBloque(
  producto: ProductoPrecio,
  bloque: BloquePrecio | null,
  lista: Map<string, number>,
): number {
  if (!bloque) return producto.precioBase;
  switch (bloque.modo) {
    case "lista":
      return lista.get(`${bloque.id}-${producto.id}`) ?? producto.precioBase;
    case "porcentaje": {
      if (bloque.categoria && !mismaCategoria(bloque.categoria, producto.categoria)) return producto.precioBase;
      return Math.max(0, Math.round(producto.precioBase * (1 + (bloque.porcentaje || 0) / 100)));
    }
    default:
      return producto.precioBase;
  }
}

/** Bloque vigente a la hora dada y precio efectivo de cada producto. */
export function preciosALaHora<P extends ProductoPrecio, B extends BloquePrecio>(opts: {
  bloques: B[];
  preciosBloque: PrecioLista[];
  productos: P[];
  hora: string;
  horaInicioEvento: string;
}): { bloque: B | null; productos: (P & { precio: number })[]; precios: Map<number, number> } {
  const bloque = bloqueVigente(opts.bloques, opts.hora, opts.horaInicioEvento);
  const lista = indiceLista(opts.preciosBloque);
  const productos = opts.productos.map((p) => ({ ...p, precio: precioEnBloque(p, bloque, lista) }));
  return { bloque, productos, precios: new Map(productos.map((p) => [p.id, p.precio])) };
}

/** Matriz productos × bloques (bloques ya ordenados) con el precio efectivo de cada celda. */
export function matrizPrecios<P extends ProductoPrecio, B extends BloquePrecio>(opts: {
  bloques: B[];
  preciosBloque: PrecioLista[];
  productos: P[];
  horaInicioEvento: string;
}): { bloques: B[]; filas: { producto: P; precios: { bloque: B; precio: number; deLista: boolean }[] }[] } {
  const bloques = ordenarBloques(opts.bloques, opts.horaInicioEvento);
  const lista = indiceLista(opts.preciosBloque);
  const filas = opts.productos.map((producto) => ({
    producto,
    precios: bloques.map((bloque) => ({
      bloque,
      precio: precioEnBloque(producto, bloque, lista),
      deLista: bloque.modo === "lista" && lista.has(`${bloque.id}-${producto.id}`),
    })),
  }));
  return { bloques, filas };
}

/** Hora en que termina un bloque (inicio del siguiente) o null si es el último. */
export function finDeBloque<B extends { horaInicio: string }>(ordenados: B[], i: number): string | null {
  return ordenados[i + 1]?.horaInicio ?? null;
}
