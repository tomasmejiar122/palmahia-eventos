"use client";

import { startTransition, useOptimistic, useState } from "react";
import { useRouter } from "next/navigation";
import { Barra } from "@/components/ui";
import { registrarManilla } from "./acciones";

export function ContadorAforo({
  eventoId,
  total,
  aforoProyectado,
  reservasPersonas,
  puedeRegistrar,
}: {
  eventoId: number;
  total: number;
  aforoProyectado: number;
  reservasPersonas: number;
  puedeRegistrar: boolean;
}) {
  const router = useRouter();
  const [optimo, sumar] = useOptimistic(total, (actual: number, delta: number) => actual + delta);
  const [error, setError] = useState<string | null>(null);

  function tocar(delta: 1 | -1) {
    setError(null);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(delta === 1 ? 15 : [10, 40, 10]);
    startTransition(async () => {
      sumar(delta);
      const r = await registrarManilla(eventoId, delta);
      if (r?.error) setError(r.error);
      router.refresh();
    });
  }

  const pct = aforoProyectado > 0 ? Math.round((optimo / aforoProyectado) * 100) : 0;
  const pasado = aforoProyectado > 0 && optimo > aforoProyectado;

  return (
    <section className="tarjeta">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="titulo text-sm">Aforo · manillas</h2>
        <span className={`text-xs font-semibold ${pasado ? "text-red-400" : "text-tenue"}`}>
          {aforoProyectado > 0 ? `${pct}% del proyectado` : "Sin aforo proyectado"}
        </span>
      </div>

      <div className="text-center">
        <p className="etiqueta">Ingresados</p>
        <p className="degradado-texto text-7xl leading-none font-extrabold tabular-nums md:text-8xl">{optimo}</p>
        <p className="mt-2 text-sm text-tenue">
          de <span className="font-semibold text-white">{aforoProyectado}</span> proyectados
        </p>
      </div>

      <div className="my-5">
        <Barra valor={optimo} max={aforoProyectado} />
      </div>

      <div className="grid grid-cols-2 gap-3 text-center text-sm">
        <div className="rounded-xl bg-grafito p-3">
          <p className="etiqueta">Personas en reservas confirmadas</p>
          <p className="text-xl font-extrabold">{reservasPersonas}</p>
        </div>
        <div className="rounded-xl bg-grafito p-3">
          <p className="etiqueta">Cupo restante</p>
          <p className={`text-xl font-extrabold ${pasado ? "text-red-400" : ""}`}>
            {aforoProyectado > 0 ? aforoProyectado - optimo : "—"}
          </p>
        </div>
      </div>

      {puedeRegistrar ? (
        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={() => tocar(1)}
            className="degradado w-full touch-manipulation rounded-2xl py-10 text-4xl font-extrabold text-white shadow-lg transition select-none active:scale-[0.97]"
          >
            +1 manilla
          </button>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                if (optimo <= 0) return;
                tocar(-1);
              }}
              disabled={optimo <= 0}
              className="boton-mini touch-manipulation"
            >
              −1 corregir
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-6 text-center text-xs text-tenue">Solo mercadeo y administración registran manillas.</p>
      )}

      {error && (
        <p className="mt-3 rounded-lg border border-carmesi/60 bg-carmesi/20 px-3 py-2 text-sm text-red-200">{error}</p>
      )}
    </section>
  );
}
