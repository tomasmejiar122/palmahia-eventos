import "server-only";
import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";

const MAX_BYTES = 15 * 1024 * 1024;
export const DIR_LOCAL = path.join(process.cwd(), ".uploads");

function nombreSeguro(nombre: string): string {
  const ext = path.extname(nombre).toLowerCase().replace(/[^.a-z0-9]/g, "").slice(0, 8);
  return `${randomUUID()}${ext}`;
}

/**
 * Guarda un archivo y devuelve su URL.
 * Con BLOB_READ_WRITE_TOKEN usa Vercel Blob; si no, guarda en .uploads/ (solo desarrollo).
 */
export async function guardarArchivo(
  archivo: FormDataEntryValue | null,
  carpeta: string,
): Promise<string | null> {
  if (!archivo || typeof archivo === "string" || archivo.size === 0) return null;
  if (archivo.size > MAX_BYTES) throw new Error("El archivo supera 15 MB.");
  const nombre = `${carpeta}/${nombreSeguro(archivo.name)}`;

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const { put } = await import("@vercel/blob");
    const blob = await put(nombre, archivo, { access: "public", contentType: archivo.type || undefined });
    return blob.url;
  }

  const destino = path.join(DIR_LOCAL, nombre);
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, Buffer.from(await archivo.arrayBuffer()));
  return `/api/archivos/${nombre}`;
}

export async function guardarVarios(archivos: FormDataEntryValue[], carpeta: string): Promise<string[]> {
  const urls: string[] = [];
  for (const a of archivos) {
    const u = await guardarArchivo(a, carpeta);
    if (u) urls.push(u);
  }
  return urls;
}

export { esImagen } from "./archivos-cliente";
