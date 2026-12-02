export type DatosPedido = {
  items: { productoId: number; cantidad: number }[];
  reservaId?: number | null;
  mesa?: string | null;
  notas?: string | null;
};

export type Ticket = {
  numero: number;
  destino: string;
  bloque: string | null;
  hora: string;
  registradoPor: string;
  total: number;
  notas: string | null;
  items: { nombre: string; cantidad: number; precioUnitario: number }[];
};

export type ResultadoPedido = { ok: string; ticket: Ticket } | { error: string };
