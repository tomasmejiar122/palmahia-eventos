import { pesos, fechaHora } from "@/lib/formato";
import { Archivo, Chip } from "./ui";
import { FormAccion } from "./form-accion";
import { resolverSolicitud } from "@/app/(app)/eventos/[id]/gastos/acciones";

export type SolicitudVista = {
  id: number;
  descripcion: string;
  proveedor: string | null;
  justificacion: string;
  valor: number;
  facturaUrl: string | null;
  estado: "pendiente" | "aprobada" | "rechazada";
  comentario: string | null;
  createdAt: Date;
  rubro: string;
  solicitante: string | null;
  evento?: string;
};

const ESTADO = {
  pendiente: "bg-alerta/20 text-alerta",
  aprobada: "bg-exito/20 text-exito",
  rechazada: "bg-carmesi/30 text-red-300",
};

export function TarjetaSolicitud({ s, puedeResolver }: { s: SolicitudVista; puedeResolver: boolean }) {
  return (
    <div className="rounded-xl border border-linea bg-negro/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {s.evento && <p className="text-xs font-semibold text-naranja">{s.evento}</p>}
          <p className="font-semibold">{s.descripcion}</p>
          <p className="text-xs text-tenue">
            {s.rubro}
            {s.proveedor ? ` · ${s.proveedor}` : ""} · {s.solicitante ?? "—"} · {fechaHora(s.createdAt)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-lg font-extrabold">{pesos(s.valor)}</p>
          <Chip clase={ESTADO[s.estado]}>{s.estado}</Chip>
        </div>
      </div>
      <p className="mt-3 rounded-lg bg-grafito/60 p-3 text-sm text-neutral-200">
        <span className="etiqueta">Justificación</span>
        {s.justificacion}
      </p>
      <div className="mt-3 flex items-center gap-3">
        <Archivo url={s.facturaUrl} label="Ver soporte" />
        {s.comentario && <p className="text-xs text-tenue">Comentario: {s.comentario}</p>}
      </div>
      {puedeResolver && s.estado === "pendiente" && (
        <FormAccion action={resolverSolicitud.bind(null, s.id)} className="mt-3 flex flex-wrap items-end gap-2">
          <input name="comentario" className="campo min-w-48 flex-1" placeholder="Comentario (opcional)" />
          <button name="decision" value="aprobar" className="boton">Aprobar</button>
          <button name="decision" value="rechazar" className="boton-peligro">Rechazar</button>
        </FormAccion>
      )}
    </div>
  );
}
