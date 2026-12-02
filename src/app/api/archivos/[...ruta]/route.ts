import path from "node:path";
import { readFile } from "node:fs/promises";
import { DIR_LOCAL } from "@/lib/archivos";

const TIPOS: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".mp4": "video/mp4",
};

/** Sirve archivos guardados localmente (solo cuando no hay Vercel Blob). */
export async function GET(_req: Request, ctx: { params: Promise<{ ruta: string[] }> }) {
  const { ruta } = await ctx.params;
  const destino = path.normalize(path.join(DIR_LOCAL, ...ruta));
  if (!destino.startsWith(DIR_LOCAL)) return new Response("No encontrado", { status: 404 });
  try {
    const data = await readFile(destino);
    const tipo = TIPOS[path.extname(destino).toLowerCase()] ?? "application/octet-stream";
    return new Response(data, { headers: { "Content-Type": tipo, "Cache-Control": "private, max-age=3600" } });
  } catch {
    return new Response("No encontrado", { status: 404 });
  }
}
