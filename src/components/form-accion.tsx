"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState } from "react";

type Resultado = { ok?: string; error?: string; t?: number } | null;
type Accion = (prev: Resultado, fd: FormData) => Promise<Resultado>;

const Pendiente = createContext(false);

/**
 * Formulario conectado a una Server Action que devuelve {ok} o {error}.
 * Se envía de forma manual (no con la prop `action`) para que React NO limpie
 * los campos cuando hay error; solo se limpian cuando la acción sale bien.
 */
export function FormAccion({
  action,
  children,
  className = "",
  confirmar,
  mostrarOk = true,
  limpiar = true,
}: {
  action: Accion;
  children: React.ReactNode;
  className?: string;
  confirmar?: string;
  mostrarOk?: boolean;
  /** Limpiar los campos al guardar bien (false en formularios de edición con estado propio) */
  limpiar?: boolean;
}) {
  const [estado, formAction, pendiente] = useActionState(action, null);
  // Se oculta el mensaje pasado un tiempo, recordando qué resultado (por su marca t) ya se ocultó
  const [ocultoT, setOcultoT] = useState<number | undefined>(undefined);
  const visible = !!estado && estado.t !== ocultoT;
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!estado) return;
    if (estado.ok && limpiar) ref.current?.reset();
    const id = setTimeout(() => setOcultoT(estado.t), estado.error ? 8000 : 2500);
    return () => clearTimeout(id);
  }, [estado, limpiar]);

  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (pendiente) return;
        if (confirmar && !window.confirm(confirmar)) return;
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
        const fd = new FormData(e.currentTarget, submitter);
        startTransition(() => formAction(fd));
      }}
    >
      <Pendiente.Provider value={pendiente}>{children}</Pendiente.Provider>
      {visible && estado?.error && (
        <p className="mt-2 rounded-lg border border-carmesi/60 bg-carmesi/20 px-3 py-2 text-sm text-red-200">
          {estado.error}
        </p>
      )}
      {visible && mostrarOk && estado?.ok && <p className="mt-2 text-sm font-semibold text-exito">{estado.ok}</p>}
    </form>
  );
}

export function Enviar({
  children,
  className = "boton",
  pendiente = "Guardando…",
}: {
  children: React.ReactNode;
  className?: string;
  pendiente?: string;
}) {
  const enCurso = useContext(Pendiente);
  return (
    <button type="submit" className={className} disabled={enCurso}>
      {enCurso ? pendiente : children}
    </button>
  );
}
