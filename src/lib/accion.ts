import "server-only";
import { unstable_rethrow } from "next/navigation";

export type Resultado = { ok?: string; error?: string; t?: number } | null;

/** Envuelve una Server Action: devuelve {ok} o {error} con mensaje legible. */
export async function ejecutar(fn: () => Promise<string | void>): Promise<Resultado> {
  try {
    const ok = await fn();
    return { ok: ok ?? "Guardado.", t: Date.now() };
  } catch (e) {
    unstable_rethrow(e);
    const msg = e instanceof Error ? e.message : "Ocurrió un error.";
    return { error: msg, t: Date.now() };
  }
}
