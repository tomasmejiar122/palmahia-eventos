"use client";

import { useActionState, useEffect, useRef, useState } from "react";

type Resultado = { ok?: string; error?: string; t?: number } | null;
type Accion = (prev: Resultado, fd: FormData) => Promise<Resultado>;

/** Subida de fotos: al elegir archivos (cámara o galería) se envían de inmediato. */
export function SubirFotos({ action }: { action: Accion }) {
  const [estado, formAction, pendiente] = useActionState(action, null);
  const [ocultoT, setOcultoT] = useState<number | undefined>(undefined);
  const visible = !!estado && estado.t !== ocultoT;
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!estado) return;
    const id = setTimeout(() => setOcultoT(estado.t), estado.error ? 8000 : 2500);
    return () => clearTimeout(id);
  }, [estado]);

  const enviar = () => ref.current?.requestSubmit();

  return (
    <form ref={ref} action={formAction} className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <label className={`boton cursor-pointer ${pendiente ? "pointer-events-none opacity-60" : ""}`}>
          {pendiente ? "Subiendo…" : "Tomar foto"}
          <input
            type="file"
            name="fotos"
            accept="image/*"
            capture="environment"
            multiple
            className="sr-only"
            onChange={enviar}
            disabled={pendiente}
          />
        </label>
        <label className={`boton-sec cursor-pointer ${pendiente ? "pointer-events-none opacity-60" : ""}`}>
          Elegir de la galería
          <input
            type="file"
            name="fotos"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={enviar}
            disabled={pendiente}
          />
        </label>
      </div>
      {visible && estado?.error && (
        <p className="rounded-lg border border-carmesi/60 bg-carmesi/20 px-3 py-2 text-sm text-red-200">{estado.error}</p>
      )}
      {visible && estado?.ok && <p className="text-sm font-semibold text-exito">{estado.ok}</p>}
    </form>
  );
}
