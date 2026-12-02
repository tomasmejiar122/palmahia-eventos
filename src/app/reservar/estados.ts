/** Etiquetas y colores de estado de reserva (usable en servidor y cliente). */
export type EstadoReserva = "pendiente_pago" | "comprobante_recibido" | "confirmada" | "cancelada";

export const ESTADO_RESERVA: Record<EstadoReserva, { label: string; clase: string }> = {
  pendiente_pago: { label: "Pendiente de pago", clase: "bg-alerta/20 text-alerta" },
  comprobante_recibido: { label: "Comprobante recibido", clase: "bg-naranja/20 text-naranja" },
  confirmada: { label: "Confirmada", clase: "bg-exito/20 text-exito" },
  cancelada: { label: "Cancelada", clase: "bg-neutral-700 text-neutral-300" },
};

export const CANAL_RESERVA: Record<"link" | "whatsapp", string> = {
  link: "Link",
  whatsapp: "WhatsApp",
};

/** Deja solo dígitos; si es un celular colombiano de 10 dígitos le antepone 57. */
export function numeroWhatsapp(tel: string | null | undefined): string | null {
  if (!tel) return null;
  const d = tel.replace(/\D/g, "");
  if (!d) return null;
  if (d.length === 10 && d.startsWith("3")) return `57${d}`;
  return d;
}

export function linkWhatsapp(tel: string | null | undefined, mensaje: string): string | null {
  const n = numeroWhatsapp(tel);
  if (!n) return null;
  return `https://wa.me/${n}?text=${encodeURIComponent(mensaje)}`;
}
