import {
  pgTable,
  serial,
  text,
  integer,
  bigint,
  boolean,
  timestamp,
  date,
  pgEnum,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const money = (name: string) => bigint(name, { mode: "number" });

export const rolEnum = pgEnum("rol", [
  "admin",
  "produccion",
  "diseno",
  "promociones",
  "ejecucion",
  "mercadeo",
  "mesero",
]);

export const usuarios = pgTable("usuarios", {
  id: serial("id").primaryKey(),
  nombre: text("nombre").notNull(),
  cedula: text("cedula").notNull().unique(),
  pinHash: text("pin_hash").notNull(),
  rol: rolEnum("rol").notNull(),
  activo: boolean("activo").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const estadoEventoEnum = pgEnum("estado_evento", [
  "presupuesto_pendiente",
  "presupuesto_aprobado",
  "presupuesto_rechazado",
  "cerrado",
  "cancelado",
]);

export const eventos = pgTable("eventos", {
  id: serial("id").primaryKey(),
  nombre: text("nombre").notNull(),
  fecha: date("fecha").notNull(),
  lugar: text("lugar").notNull(),
  horaInicio: text("hora_inicio").notNull(),
  horaEntradaPersonal: text("hora_entrada_personal").notNull(),
  aforoProyectado: integer("aforo_proyectado").notNull().default(0),
  estado: estadoEventoEnum("estado").notNull().default("presupuesto_pendiente"),
  requierePermiso: boolean("requiere_permiso").notNull().default(false),
  compraMinimaAplica: boolean("compra_minima_aplica").notNull().default(false),
  compraMinima: money("compra_minima"),
  flyerUrl: text("flyer_url"),
  flyerFinalUrl: text("flyer_final_url"),
  slugReserva: text("slug_reserva").notNull().unique(),
  reservasAbiertas: boolean("reservas_abiertas").notNull().default(false),
  instruccionesPago: text("instrucciones_pago"),
  whatsappReservas: text("whatsapp_reservas"),
  motivoRechazo: text("motivo_rechazo"),
  creadoPor: integer("creado_por").references(() => usuarios.id),
  aprobadoPor: integer("aprobado_por").references(() => usuarios.id),
  aprobadoEn: timestamp("aprobado_en", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tipoRubroEnum = pgEnum("tipo_rubro", ["fijo", "variable"]);

export const rubros = pgTable("rubros", {
  id: serial("id").primaryKey(),
  nombre: text("nombre").notNull(),
  tipo: tipoRubroEnum("tipo").notNull(),
  activo: boolean("activo").notNull().default(true),
  orden: integer("orden").notNull().default(0),
});

/** Líneas de gasto presupuestadas */
export const presupuestoGastos = pgTable("presupuesto_gastos", {
  id: serial("id").primaryKey(),
  eventoId: integer("evento_id").notNull().references(() => eventos.id, { onDelete: "cascade" }),
  rubroId: integer("rubro_id").notNull().references(() => rubros.id),
  descripcion: text("descripcion"),
  valor: money("valor").notNull().default(0),
});

export const tipoIngresoEnum = pgEnum("tipo_ingreso", ["mercancia", "boleteria", "otro"]);

/** Ingresos proyectados (el patrocinio se proyecta en 0 y viene de patrocinadores aprobados) */
export const presupuestoIngresos = pgTable("presupuesto_ingresos", {
  id: serial("id").primaryKey(),
  eventoId: integer("evento_id").notNull().references(() => eventos.id, { onDelete: "cascade" }),
  tipo: tipoIngresoEnum("tipo").notNull(),
  descripcion: text("descripcion"),
  valor: money("valor").notNull().default(0),
});

export const formatoPropuestaEnum = pgEnum("formato_propuesta", ["impresion", "excel", "formulario"]);
export const estadoPatrocinioEnum = pgEnum("estado_patrocinio", [
  "por_enviar",
  "enviada",
  "negociacion",
  "aprobado",
  "rechazado",
]);

export const patrocinadores = pgTable("patrocinadores", {
  id: serial("id").primaryKey(),
  eventoId: integer("evento_id").notNull().references(() => eventos.id, { onDelete: "cascade" }),
  nombre: text("nombre").notNull(),
  contacto: text("contacto"),
  formato: formatoPropuestaEnum("formato").notNull().default("impresion"),
  estado: estadoPatrocinioEnum("estado").notNull().default("por_enviar"),
  aprobadoDinero: money("aprobado_dinero").notNull().default(0),
  aprobadoProducto: money("aprobado_producto").notNull().default(0),
  descripcionProducto: text("descripcion_producto"),
  notas: text("notas"),
});

export const propuestas = pgTable("propuestas", {
  id: serial("id").primaryKey(),
  patrocinadorId: integer("patrocinador_id")
    .notNull()
    .references(() => patrocinadores.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  valorSolicitado: money("valor_solicitado").notNull(),
  archivoUrl: text("archivo_url"),
  notas: text("notas"),
  enviadaEn: timestamp("enviada_en", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const estadoSolicitudEnum = pgEnum("estado_solicitud", ["pendiente", "aprobada", "rechazada"]);

/** Solicitudes por fuera del presupuesto */
export const solicitudes = pgTable("solicitudes", {
  id: serial("id").primaryKey(),
  eventoId: integer("evento_id").notNull().references(() => eventos.id, { onDelete: "cascade" }),
  rubroId: integer("rubro_id").notNull().references(() => rubros.id),
  descripcion: text("descripcion").notNull(),
  proveedor: text("proveedor"),
  justificacion: text("justificacion").notNull(),
  valor: money("valor").notNull(),
  facturaUrl: text("factura_url"),
  estado: estadoSolicitudEnum("estado").notNull().default("pendiente"),
  comentario: text("comentario"),
  solicitadoPor: integer("solicitado_por").references(() => usuarios.id),
  resueltoPor: integer("resuelto_por").references(() => usuarios.id),
  resueltoEn: timestamp("resuelto_en", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const gastos = pgTable("gastos", {
  id: serial("id").primaryKey(),
  eventoId: integer("evento_id").notNull().references(() => eventos.id, { onDelete: "cascade" }),
  rubroId: integer("rubro_id").notNull().references(() => rubros.id),
  descripcion: text("descripcion").notNull(),
  proveedor: text("proveedor"),
  valor: money("valor").notNull(),
  facturaUrl: text("factura_url"),
  solicitudId: integer("solicitud_id").references(() => solicitudes.id),
  registradoPor: integer("registrado_por").references(() => usuarios.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const estadoTareaEnum = pgEnum("estado_tarea", ["pendiente", "hecha"]);

export const tareas = pgTable("tareas", {
  id: serial("id").primaryKey(),
  eventoId: integer("evento_id").references(() => eventos.id, { onDelete: "cascade" }),
  titulo: text("titulo").notNull(),
  descripcion: text("descripcion"),
  rol: rolEnum("rol"),
  usuarioId: integer("usuario_id").references(() => usuarios.id),
  fechaLimite: date("fecha_limite"),
  estado: estadoTareaEnum("estado").notNull().default("pendiente"),
  clave: text("clave"),
  link: text("link"),
  completadaPor: integer("completada_por").references(() => usuarios.id),
  completadaEn: timestamp("completada_en", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const estadoPiezaEnum = pgEnum("estado_pieza", [
  "pendiente",
  "en_diseno",
  "revision",
  "aprobada",
  "publicada",
]);

export const piezasContenido = pgTable("piezas_contenido", {
  id: serial("id").primaryKey(),
  eventoId: integer("evento_id").notNull().references(() => eventos.id, { onDelete: "cascade" }),
  tipo: text("tipo").notNull(),
  red: text("red"),
  fechaPublicacion: timestamp("fecha_publicacion", { withTimezone: true }),
  estado: estadoPiezaEnum("estado").notNull().default("pendiente"),
  archivoUrl: text("archivo_url"),
  linkPublicacion: text("link_publicacion"),
  notas: text("notas"),
});

export const promociones = pgTable("promociones", {
  id: serial("id").primaryKey(),
  eventoId: integer("evento_id").notNull().references(() => eventos.id, { onDelete: "cascade" }),
  descripcion: text("descripcion").notNull(),
  condiciones: text("condiciones"),
  ajustadaSistema: boolean("ajustada_sistema").notNull().default(false),
  publicada: boolean("publicada").notNull().default(false),
});

export const productos = pgTable("productos", {
  id: serial("id").primaryKey(),
  eventoId: integer("evento_id").notNull().references(() => eventos.id, { onDelete: "cascade" }),
  nombre: text("nombre").notNull(),
  categoria: text("categoria").notNull().default("General"),
  precioBase: money("precio_base").notNull(),
  orden: integer("orden").notNull().default(0),
});

export const modoBloqueEnum = pgEnum("modo_bloque", ["base", "lista", "porcentaje"]);

/** Bloque horario de precios. Rige desde horaInicio hasta el siguiente bloque. */
export const bloquesPrecio = pgTable("bloques_precio", {
  id: serial("id").primaryKey(),
  eventoId: integer("evento_id").notNull().references(() => eventos.id, { onDelete: "cascade" }),
  nombre: text("nombre").notNull(),
  horaInicio: text("hora_inicio").notNull(),
  modo: modoBloqueEnum("modo").notNull().default("base"),
  porcentaje: integer("porcentaje").notNull().default(0),
  categoria: text("categoria"),
});

export const preciosBloque = pgTable(
  "precios_bloque",
  {
    id: serial("id").primaryKey(),
    bloqueId: integer("bloque_id").notNull().references(() => bloquesPrecio.id, { onDelete: "cascade" }),
    productoId: integer("producto_id").notNull().references(() => productos.id, { onDelete: "cascade" }),
    precio: money("precio").notNull(),
  },
  (t) => [uniqueIndex("precio_bloque_unico").on(t.bloqueId, t.productoId)],
);

export const tiposMesa = pgTable("tipos_mesa", {
  id: serial("id").primaryKey(),
  eventoId: integer("evento_id").notNull().references(() => eventos.id, { onDelete: "cascade" }),
  nombre: text("nombre").notNull(),
  cantidad: integer("cantidad").notNull(),
  valor: money("valor").notNull(),
  consumible: money("consumible").notNull().default(0),
  personas: integer("personas").notNull(),
});

export const mesas = pgTable("mesas", {
  id: serial("id").primaryKey(),
  eventoId: integer("evento_id").notNull().references(() => eventos.id, { onDelete: "cascade" }),
  tipoMesaId: integer("tipo_mesa_id").notNull().references(() => tiposMesa.id, { onDelete: "cascade" }),
  etiqueta: text("etiqueta").notNull(),
});

export const estadoReservaEnum = pgEnum("estado_reserva", [
  "pendiente_pago",
  "comprobante_recibido",
  "confirmada",
  "cancelada",
]);
export const canalReservaEnum = pgEnum("canal_reserva", ["link", "whatsapp"]);

export const reservas = pgTable("reservas", {
  id: serial("id").primaryKey(),
  eventoId: integer("evento_id").notNull().references(() => eventos.id, { onDelete: "cascade" }),
  mesaId: integer("mesa_id").references(() => mesas.id, { onDelete: "set null" }),
  codigo: text("codigo").notNull().unique(),
  nombre: text("nombre").notNull(),
  telefono: text("telefono").notNull(),
  email: text("email"),
  personas: integer("personas").notNull(),
  valor: money("valor").notNull().default(0),
  consumible: money("consumible").notNull().default(0),
  estado: estadoReservaEnum("estado").notNull().default("pendiente_pago"),
  canal: canalReservaEnum("canal").notNull().default("link"),
  comprobanteUrl: text("comprobante_url"),
  notas: text("notas"),
  ingreso: boolean("ingreso").notNull().default(false),
  creadoPor: integer("creado_por").references(() => usuarios.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const pedidos = pgTable(
  "pedidos",
  {
  id: serial("id").primaryKey(),
  eventoId: integer("evento_id").notNull().references(() => eventos.id, { onDelete: "cascade" }),
  numero: integer("numero").notNull(),
  reservaId: integer("reserva_id").references(() => reservas.id, { onDelete: "set null" }),
  mesa: text("mesa"),
  total: money("total").notNull(),
  notas: text("notas"),
  anulado: boolean("anulado").notNull().default(false),
  registradoPor: integer("registrado_por").references(() => usuarios.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("pedido_numero_unico").on(t.eventoId, t.numero)],
);

export const pedidoItems = pgTable("pedido_items", {
  id: serial("id").primaryKey(),
  pedidoId: integer("pedido_id").notNull().references(() => pedidos.id, { onDelete: "cascade" }),
  productoId: integer("producto_id").references(() => productos.id, { onDelete: "set null" }),
  nombre: text("nombre").notNull(),
  cantidad: integer("cantidad").notNull(),
  precioUnitario: money("precio_unitario").notNull(),
  bloque: text("bloque"),
});

export const cortesias = pgTable("cortesias", {
  id: serial("id").primaryKey(),
  eventoId: integer("evento_id").notNull().references(() => eventos.id, { onDelete: "cascade" }),
  descripcion: text("descripcion").notNull(),
  beneficiario: text("beneficiario"),
  cantidad: integer("cantidad").notNull().default(1),
  costo: money("costo").notNull().default(0),
  registradoPor: integer("registrado_por").references(() => usuarios.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Contador de manillas: cada fila es +1 (o -1 para corregir) */
export const ingresosAforo = pgTable("ingresos_aforo", {
  id: serial("id").primaryKey(),
  eventoId: integer("evento_id").notNull().references(() => eventos.id, { onDelete: "cascade" }),
  cantidad: integer("cantidad").notNull().default(1),
  registradoPor: integer("registrado_por").references(() => usuarios.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const legalizacionItems = pgTable("legalizacion_items", {
  id: serial("id").primaryKey(),
  eventoId: integer("evento_id").notNull().references(() => eventos.id, { onDelete: "cascade" }),
  nombre: text("nombre").notNull(),
  fotosRequeridas: integer("fotos_requeridas").notNull(),
  orden: integer("orden").notNull().default(0),
});

export const legalizacionFotos = pgTable("legalizacion_fotos", {
  id: serial("id").primaryKey(),
  itemId: integer("item_id").notNull().references(() => legalizacionItems.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  subidoPor: integer("subido_por").references(() => usuarios.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Ejecución real que llena Andrés al cierre */
export const cierres = pgTable("cierres", {
  eventoId: integer("evento_id")
    .primaryKey()
    .references(() => eventos.id, { onDelete: "cascade" }),
  ventasEfectivo: money("ventas_efectivo").notNull().default(0),
  ventasTarjeta: money("ventas_tarjeta").notNull().default(0),
  ventasTransferencia: money("ventas_transferencia").notNull().default(0),
  ventasOtros: money("ventas_otros").notNull().default(0),
  boleteriaReal: money("boleteria_real").notNull().default(0),
  costoMercanciaReal: money("costo_mercancia_real").notNull().default(0),
  observaciones: text("observaciones"),
  actualizadoPor: integer("actualizado_por").references(() => usuarios.id),
  actualizadoEn: timestamp("actualizado_en", { withTimezone: true }),
});
