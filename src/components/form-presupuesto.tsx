"use client";

import { useState } from "react";
import { FormAccion, Enviar } from "./form-accion";

type Rubro = { id: number; nombre: string; tipo: "fijo" | "variable" };
type LineaGasto = { rubroId: number; descripcion: string; valor: number };
type LineaIngreso = { tipo: "mercancia" | "boleteria" | "otro"; descripcion: string; valor: number };
type Resultado = { ok?: string; error?: string; t?: number } | null;

export type DefaultsPresupuesto = {
  nombre?: string;
  fecha?: string;
  lugar?: string;
  horaInicio?: string;
  horaEntradaPersonal?: string;
  aforoProyectado?: number;
  requierePermiso?: boolean;
  gastos?: LineaGasto[];
  ingresos?: LineaIngreso[];
};

const cop = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
const num = (s: string) => Number(s.replace(/\D/g, "")) || 0;
const miles = (n: number) => (n ? n.toLocaleString("es-CO") : "");

const TIPO_INGRESO = { mercancia: "Ventas de mercancía", boleteria: "Boletería", otro: "Otro" };

let llave = 0;
const k = () => ++llave;

function CampoPesos({ name, valor, onChange }: { name: string; valor: number; onChange: (n: number) => void }) {
  return (
    <input
      name={name}
      inputMode="numeric"
      className="campo text-right"
      placeholder="$ 0"
      value={miles(valor)}
      onChange={(e) => onChange(num(e.target.value))}
    />
  );
}

export function FormPresupuesto({
  action,
  rubros,
  defaults = {},
  conPatrocinadores = false,
  textoBoton = "Guardar presupuesto",
  soloLectura = false,
}: {
  action: (prev: Resultado, fd: FormData) => Promise<Resultado>;
  rubros: Rubro[];
  defaults?: DefaultsPresupuesto;
  conPatrocinadores?: boolean;
  textoBoton?: string;
  soloLectura?: boolean;
}) {
  const [gastos, setGastos] = useState(() =>
    (defaults.gastos?.length
      ? defaults.gastos
      : rubros.filter((r) => r.tipo === "fijo").slice(0, 2).map((r) => ({ rubroId: r.id, descripcion: "", valor: 0 }))
    ).map((g) => ({ ...g, k: k() })),
  );
  const [ingresos, setIngresos] = useState(() =>
    (defaults.ingresos?.length
      ? defaults.ingresos
      : [{ tipo: "mercancia" as const, descripcion: "", valor: 0 }]
    ).map((g) => ({ ...g, k: k() })),
  );
  const [patrocinadores, setPatrocinadores] = useState([{ nombre: "", k: k() }]);
  const [permiso, setPermiso] = useState(defaults.requierePermiso ?? false);

  const totalGastos = gastos.reduce((a, g) => a + g.valor, 0);
  const totalFijos = gastos.filter((g) => rubros.find((r) => r.id === g.rubroId)?.tipo === "fijo").reduce((a, g) => a + g.valor, 0);
  const totalIngresos = ingresos.reduce((a, g) => a + g.valor, 0);
  const utilidad = totalIngresos - totalGastos;

  const fijos = rubros.filter((r) => r.tipo === "fijo");
  const variables = rubros.filter((r) => r.tipo === "variable");

  return (
    <FormAccion action={action} className="space-y-6" limpiar={false}>
      <fieldset disabled={soloLectura} className="space-y-6">
        <section className="tarjeta grid gap-4 md:grid-cols-3">
          <h2 className="titulo text-sm md:col-span-3">Datos del evento</h2>
          <div className="md:col-span-2">
            <label className="etiqueta">Nombre del evento</label>
            <input name="nombre" className="campo" defaultValue={defaults.nombre} required />
          </div>
          <div>
            <label className="etiqueta">Fecha</label>
            <input name="fecha" type="date" className="campo" defaultValue={defaults.fecha} required />
          </div>
          <div className="md:col-span-2">
            <label className="etiqueta">Lugar</label>
            <input name="lugar" className="campo" defaultValue={defaults.lugar} required />
          </div>
          <div>
            <label className="etiqueta">Aforo proyectado (personas)</label>
            <input name="aforoProyectado" inputMode="numeric" className="campo" defaultValue={defaults.aforoProyectado || ""} />
          </div>
          <div>
            <label className="etiqueta">Hora de inicio</label>
            <input name="horaInicio" type="time" className="campo" defaultValue={defaults.horaInicio} required />
          </div>
          <div>
            <label className="etiqueta">Hora de entrada del personal</label>
            <input name="horaEntradaPersonal" type="time" className="campo" defaultValue={defaults.horaEntradaPersonal} required />
          </div>
          <div>
            <span className="etiqueta">¿Requiere permiso de espacio público?</span>
            <div className="flex gap-2">
              {[
                ["no", "No"],
                ["si", "Sí"],
              ].map(([v, l]) => (
                <label
                  key={v}
                  className={`flex-1 cursor-pointer rounded-lg border px-3 py-2 text-center text-sm font-semibold ${
                    (v === "si") === permiso ? "border-naranja bg-naranja/15" : "border-linea"
                  }`}
                >
                  <input
                    type="radio"
                    name="requierePermiso"
                    value={v}
                    checked={(v === "si") === permiso}
                    onChange={() => setPermiso(v === "si")}
                    className="sr-only"
                  />
                  {l}
                </label>
              ))}
            </div>
            {permiso && (
              <p className="mt-2 text-xs text-alerta">
                Se creará la tarea de enviar el permiso 20 días hábiles antes del evento.
              </p>
            )}
          </div>
        </section>

        {conPatrocinadores && (
          <section className="tarjeta space-y-3">
            <div>
              <h2 className="titulo text-sm">Patrocinadores a contactar</h2>
              <p className="mt-1 text-xs text-tenue">
                Siempre se envía la propuesta, pero el patrocinio se proyecta en $0 hasta que se apruebe.
              </p>
            </div>
            {patrocinadores.map((p, i) => (
              <div key={p.k} className="flex gap-2">
                <input
                  name="patrocinador"
                  className="campo"
                  placeholder="Nombre de la marca"
                  value={p.nombre}
                  onChange={(e) =>
                    setPatrocinadores((xs) => xs.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)))
                  }
                />
                <button type="button" className="boton-mini" onClick={() => setPatrocinadores((xs) => xs.filter((_, j) => j !== i))}>
                  Quitar
                </button>
              </div>
            ))}
            <button type="button" className="boton-mini" onClick={() => setPatrocinadores((xs) => [...xs, { nombre: "", k: k() }])}>
              + Patrocinador
            </button>
          </section>
        )}

        <section className="tarjeta space-y-3">
          <div className="flex items-end justify-between">
            <h2 className="titulo text-sm">Gastos</h2>
            <p className="text-xs text-tenue">
              Fijos {cop.format(totalFijos)} · Variables {cop.format(totalGastos - totalFijos)}
            </p>
          </div>
          {gastos.map((g, i) => (
            <div key={g.k} className="grid gap-2 md:grid-cols-[1.3fr_1.5fr_1fr_auto]">
              <select
                name="gasto_rubro"
                className="campo"
                value={g.rubroId}
                onChange={(e) => setGastos((xs) => xs.map((x, j) => (j === i ? { ...x, rubroId: Number(e.target.value) } : x)))}
              >
                <option value={0}>Rubro…</option>
                <optgroup label="Fijos">
                  {fijos.map((r) => (
                    <option key={r.id} value={r.id}>{r.nombre}</option>
                  ))}
                </optgroup>
                <optgroup label="Variables (mercadeo y experiencia)">
                  {variables.map((r) => (
                    <option key={r.id} value={r.id}>{r.nombre}</option>
                  ))}
                </optgroup>
              </select>
              <input
                name="gasto_desc"
                className="campo"
                placeholder="Detalle (opcional)"
                value={g.descripcion}
                onChange={(e) => setGastos((xs) => xs.map((x, j) => (j === i ? { ...x, descripcion: e.target.value } : x)))}
              />
              <CampoPesos
                name="gasto_valor"
                valor={g.valor}
                onChange={(n) => setGastos((xs) => xs.map((x, j) => (j === i ? { ...x, valor: n } : x)))}
              />
              <button type="button" className="boton-mini" onClick={() => setGastos((xs) => xs.filter((_, j) => j !== i))}>
                Quitar
              </button>
            </div>
          ))}
          <button
            type="button"
            className="boton-mini"
            onClick={() => setGastos((xs) => [...xs, { rubroId: 0, descripcion: "", valor: 0, k: k() }])}
          >
            + Línea de gasto
          </button>
        </section>

        <section className="tarjeta space-y-3">
          <h2 className="titulo text-sm">Ingresos proyectados</h2>
          <p className="text-xs text-tenue">Patrocinio: $0 (suma cuando se apruebe).</p>
          {ingresos.map((g, i) => (
            <div key={g.k} className="grid gap-2 md:grid-cols-[1.3fr_1.5fr_1fr_auto]">
              <select
                name="ingreso_tipo"
                className="campo"
                value={g.tipo}
                onChange={(e) =>
                  setIngresos((xs) => xs.map((x, j) => (j === i ? { ...x, tipo: e.target.value as LineaIngreso["tipo"] } : x)))
                }
              >
                {Object.entries(TIPO_INGRESO).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
              <input
                name="ingreso_desc"
                className="campo"
                placeholder="Detalle (opcional)"
                value={g.descripcion}
                onChange={(e) => setIngresos((xs) => xs.map((x, j) => (j === i ? { ...x, descripcion: e.target.value } : x)))}
              />
              <CampoPesos
                name="ingreso_valor"
                valor={g.valor}
                onChange={(n) => setIngresos((xs) => xs.map((x, j) => (j === i ? { ...x, valor: n } : x)))}
              />
              <button type="button" className="boton-mini" onClick={() => setIngresos((xs) => xs.filter((_, j) => j !== i))}>
                Quitar
              </button>
            </div>
          ))}
          <button
            type="button"
            className="boton-mini"
            onClick={() => setIngresos((xs) => [...xs, { tipo: "boleteria", descripcion: "", valor: 0, k: k() }])}
          >
            + Línea de ingreso
          </button>
        </section>
      </fieldset>

      <section className="degradado sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5 shadow-2xl">
        <div className="flex flex-wrap gap-6 text-sm">
          <div>
            <p className="text-xs uppercase tracking-wider text-white/70">Ingresos</p>
            <p className="font-bold">{cop.format(totalIngresos)}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wider text-white/70">Gastos</p>
            <p className="font-bold">{cop.format(totalGastos)}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wider text-white/70">Utilidad proyectada</p>
            <p className={`titulo text-lg ${utilidad < 0 ? "text-black" : ""}`}>{cop.format(utilidad)}</p>
          </div>
        </div>
        {!soloLectura && (
          <Enviar className="rounded-full bg-black px-6 py-2.5 text-sm font-bold text-white hover:bg-neutral-900">
            {textoBoton}
          </Enviar>
        )}
      </section>
    </FormAccion>
  );
}
