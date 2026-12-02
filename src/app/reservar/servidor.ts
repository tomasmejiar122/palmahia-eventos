import "server-only";
import { randomInt } from "node:crypto";
import { and, asc, eq, ne, lt } from "drizzle-orm";
import QRCode from "qrcode";
import { getDb, schema } from "@/db";
import { guardarArchivo } from "@/lib/archivos";

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin 0/O ni 1/I

/** Código corto único (6 caracteres alfanuméricos en mayúscula). */
export async function generarCodigo(): Promise<string> {
  const db = await getDb();
  for (let intento = 0; intento < 20; intento++) {
    let c = "";
    for (let i = 0; i < 6; i++) c += ALFABETO[randomInt(ALFABETO.length)];
    const [existe] = await db
      .select({ id: schema.reservas.id })
      .from(schema.reservas)
      .where(eq(schema.reservas.codigo, c));
    if (!existe) return c;
  }
  throw new Error("No se pudo generar el código de reserva. Intenta de nuevo.");
}

export async function qrDataUrl(codigo: string): Promise<string> {
  return QRCode.toDataURL(codigo, {
    margin: 1,
    width: 360,
    errorCorrectionLevel: "M",
    color: { dark: "#000000", light: "#ffffff" },
  });
}

/** Valida que sea imagen o PDF y lo guarda. Devuelve la URL o null si no se envió archivo. */
export async function guardarComprobante(archivo: FormDataEntryValue | null): Promise<string | null> {
  if (!archivo || typeof archivo === "string" || archivo.size === 0) return null;
  const tipo = (archivo.type || "").toLowerCase();
  const ext = archivo.name.toLowerCase().split(".").pop() ?? "";
  const esImagen = tipo.startsWith("image/") || ["png", "jpg", "jpeg", "webp", "gif", "heic", "heif", "avif"].includes(ext);
  const esPdf = tipo === "application/pdf" || ext === "pdf";
  if (!esImagen && !esPdf) throw new Error("El comprobante debe ser una imagen o un PDF.");
  return guardarArchivo(archivo, "comprobantes");
}

/** IDs de mesas del evento que tienen una reserva no cancelada. */
export async function mesasOcupadas(eventoId: number, excluirReservaId?: number): Promise<Set<number>> {
  const db = await getDb();
  const filas = await db
    .select({ mesaId: schema.reservas.mesaId })
    .from(schema.reservas)
    .where(
      and(
        eq(schema.reservas.eventoId, eventoId),
        ne(schema.reservas.estado, "cancelada"),
        excluirReservaId ? ne(schema.reservas.id, excluirReservaId) : undefined,
      ),
    );
  return new Set(filas.map((f) => f.mesaId).filter((x): x is number => x != null));
}

export async function mesaLibre(eventoId: number, mesaId: number, excluirReservaId?: number): Promise<boolean> {
  const ocupadas = await mesasOcupadas(eventoId, excluirReservaId);
  return !ocupadas.has(mesaId);
}

type NuevaReserva = typeof schema.reservas.$inferInsert;

/**
 * Inserta la reserva en la mesa indicada verificando justo antes que esté libre.
 * Después de insertar comprueba que ninguna reserva anterior haya tomado la misma mesa
 * (carrera entre dos solicitudes); si pasó, deshace la suya y devuelve null.
 */
export async function insertarEnMesa(valores: Omit<NuevaReserva, "mesaId">, mesaId: number) {
  const db = await getDb();
  if (!(await mesaLibre(valores.eventoId, mesaId))) return null;
  const [r] = await db
    .insert(schema.reservas)
    .values({ ...valores, mesaId })
    .returning();
  const [previa] = await db
    .select({ id: schema.reservas.id })
    .from(schema.reservas)
    .where(
      and(
        eq(schema.reservas.mesaId, mesaId),
        ne(schema.reservas.estado, "cancelada"),
        lt(schema.reservas.id, r.id),
      ),
    );
  if (previa) {
    await db.delete(schema.reservas).where(eq(schema.reservas.id, r.id));
    return null;
  }
  return r;
}

/** Asigna automáticamente la primera mesa libre del tipo. Devuelve la reserva o null si está agotado. */
export async function reservarPrimeraLibre(valores: Omit<NuevaReserva, "mesaId">, tipoMesaId: number) {
  const db = await getDb();
  for (let intento = 0; intento < 5; intento++) {
    const mesas = await db
      .select({ id: schema.mesas.id })
      .from(schema.mesas)
      .where(and(eq(schema.mesas.tipoMesaId, tipoMesaId), eq(schema.mesas.eventoId, valores.eventoId)))
      .orderBy(asc(schema.mesas.id));
    const ocupadas = await mesasOcupadas(valores.eventoId);
    const libres = mesas.filter((m) => !ocupadas.has(m.id));
    if (libres.length === 0) return null;
    const r = await insertarEnMesa(valores, libres[0].id);
    if (r) return r;
  }
  return null;
}

/** Cuántas mesas libres tiene cada tipo del evento. */
export async function libresPorTipo(eventoId: number): Promise<Map<number, number>> {
  const db = await getDb();
  const mesas = await db
    .select({ id: schema.mesas.id, tipoMesaId: schema.mesas.tipoMesaId })
    .from(schema.mesas)
    .where(eq(schema.mesas.eventoId, eventoId));
  const ocupadas = await mesasOcupadas(eventoId);
  const m = new Map<number, number>();
  for (const x of mesas) if (!ocupadas.has(x.id)) m.set(x.tipoMesaId, (m.get(x.tipoMesaId) ?? 0) + 1);
  return m;
}

