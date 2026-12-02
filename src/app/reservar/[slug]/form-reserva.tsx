"use client";

import { useState } from "react";
import { FormAccion, Enviar } from "@/components/form-accion";

type Resultado = { ok?: string; error?: string; t?: number } | null;

export type TipoPublico = {
  id: number;
  nombre: string;
  valor: string;
  consumible: string | null;
  personas: number;
  libres: number;
};

export function FormReserva({
  action,
  tipos,
}: {
  action: (prev: Resultado, fd: FormData) => Promise<Resultado>;
  tipos: TipoPublico[];
}) {
  const primero = tipos.find((t) => t.libres > 0);
  const [tipoId, setTipoId] = useState<number | null>(primero?.id ?? null);
  const tipo = tipos.find((t) => t.id === tipoId);

  return (
    <FormAccion action={action} className="space-y-6" mostrarOk={false}>
      <fieldset>
        <legend className="etiqueta mb-3">1. Elige tu mesa</legend>
        <div className="grid gap-3">
          {tipos.map((t) => {
            const agotado = t.libres <= 0;
            const activo = t.id === tipoId;
            return (
              <label
                key={t.id}
                className={`relative block cursor-pointer rounded-2xl border p-4 transition ${
                  agotado
                    ? "cursor-not-allowed border-linea bg-carbon/60 opacity-50"
                    : activo
                      ? "border-naranja bg-naranja/10 ring-1 ring-naranja"
                      : "border-linea bg-carbon/90 hover:border-naranja/60"
                }`}
              >
                <input
                  type="radio"
                  name="tipoMesaId"
                  value={t.id}
                  className="sr-only"
                  disabled={agotado}
                  checked={activo}
                  onChange={() => setTipoId(t.id)}
                  required
                />
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="titulo text-lg">{t.nombre}</p>
                    <p className="mt-1 text-sm text-neutral-300">Hasta {t.personas} personas</p>
                    {t.consumible && <p className="mt-1 text-sm text-neutral-300">Incluye {t.consumible} en consumibles</p>}
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-extrabold">{t.valor}</p>
                    <p className={`mt-1 text-xs font-semibold ${agotado ? "text-red-400" : "text-tenue"}`}>
                      {agotado ? "Agotado" : t.libres === 1 ? "Última mesa" : `${t.libres} disponibles`}
                    </p>
                  </div>
                </div>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="tarjeta space-y-4 bg-negro/70 backdrop-blur">
        <legend className="etiqueta float-left mb-1 w-full">2. Tus datos</legend>
        <div>
          <label className="etiqueta" htmlFor="nombre">Nombre completo</label>
          <input id="nombre" name="nombre" autoComplete="name" className="campo" required minLength={3} maxLength={120} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="telefono">WhatsApp</label>
          <input
            id="telefono"
            name="telefono"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="300 123 4567"
            className="campo"
            required
          />
        </div>
        <div>
          <label className="etiqueta" htmlFor="email">Correo (opcional)</label>
          <input id="email" name="email" type="email" autoComplete="email" className="campo" />
        </div>
        <div>
          <label className="etiqueta" htmlFor="personas">Número de personas</label>
          <input
            id="personas"
            name="personas"
            type="number"
            inputMode="numeric"
            min={1}
            max={tipo?.personas ?? undefined}
            defaultValue={tipo?.personas ?? 1}
            key={tipo?.id ?? 0}
            className="campo"
            required
          />
          {tipo && <p className="mt-1 text-xs text-tenue">Máximo {tipo.personas} personas en mesa {tipo.nombre}.</p>}
        </div>
        <div className="hidden" aria-hidden="true">
          <label htmlFor="sitio_web">Sitio web</label>
          <input id="sitio_web" name="sitio_web" tabIndex={-1} autoComplete="off" />
        </div>
        <div>
          <label className="etiqueta" htmlFor="comprobante">Comprobante de pago (opcional)</label>
          <input id="comprobante" name="comprobante" type="file" accept="image/*,application/pdf" className="campo" />
          <p className="mt-1 text-xs text-tenue">
            Imagen o PDF, máximo 15 MB. Si aún no has pagado, puedes enviarlo después.
          </p>
        </div>
      </fieldset>

      <Enviar className="boton w-full py-3 text-base" pendiente="Reservando…">
        Reservar mesa
      </Enviar>
    </FormAccion>
  );
}
