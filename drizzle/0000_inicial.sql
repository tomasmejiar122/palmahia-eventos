CREATE TYPE "public"."canal_reserva" AS ENUM('link', 'whatsapp');--> statement-breakpoint
CREATE TYPE "public"."estado_evento" AS ENUM('presupuesto_pendiente', 'presupuesto_aprobado', 'presupuesto_rechazado', 'cerrado', 'cancelado');--> statement-breakpoint
CREATE TYPE "public"."estado_patrocinio" AS ENUM('por_enviar', 'enviada', 'negociacion', 'aprobado', 'rechazado');--> statement-breakpoint
CREATE TYPE "public"."estado_pieza" AS ENUM('pendiente', 'en_diseno', 'revision', 'aprobada', 'publicada');--> statement-breakpoint
CREATE TYPE "public"."estado_reserva" AS ENUM('pendiente_pago', 'comprobante_recibido', 'confirmada', 'cancelada');--> statement-breakpoint
CREATE TYPE "public"."estado_solicitud" AS ENUM('pendiente', 'aprobada', 'rechazada');--> statement-breakpoint
CREATE TYPE "public"."estado_tarea" AS ENUM('pendiente', 'hecha');--> statement-breakpoint
CREATE TYPE "public"."formato_propuesta" AS ENUM('impresion', 'excel', 'formulario');--> statement-breakpoint
CREATE TYPE "public"."modo_bloque" AS ENUM('base', 'lista', 'porcentaje');--> statement-breakpoint
CREATE TYPE "public"."rol" AS ENUM('admin', 'produccion', 'diseno', 'promociones', 'ejecucion', 'mercadeo', 'mesero');--> statement-breakpoint
CREATE TYPE "public"."tipo_ingreso" AS ENUM('mercancia', 'boleteria', 'otro');--> statement-breakpoint
CREATE TYPE "public"."tipo_rubro" AS ENUM('fijo', 'variable');--> statement-breakpoint
CREATE TABLE "bloques_precio" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"nombre" text NOT NULL,
	"hora_inicio" text NOT NULL,
	"modo" "modo_bloque" DEFAULT 'base' NOT NULL,
	"porcentaje" integer DEFAULT 0 NOT NULL,
	"categoria" text
);
--> statement-breakpoint
CREATE TABLE "cierres" (
	"evento_id" integer PRIMARY KEY NOT NULL,
	"ventas_efectivo" bigint DEFAULT 0 NOT NULL,
	"ventas_tarjeta" bigint DEFAULT 0 NOT NULL,
	"ventas_transferencia" bigint DEFAULT 0 NOT NULL,
	"ventas_otros" bigint DEFAULT 0 NOT NULL,
	"boleteria_real" bigint DEFAULT 0 NOT NULL,
	"costo_mercancia_real" bigint DEFAULT 0 NOT NULL,
	"observaciones" text,
	"actualizado_por" integer,
	"actualizado_en" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "cortesias" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"descripcion" text NOT NULL,
	"beneficiario" text,
	"cantidad" integer DEFAULT 1 NOT NULL,
	"costo" bigint DEFAULT 0 NOT NULL,
	"registrado_por" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "eventos" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"fecha" date NOT NULL,
	"lugar" text NOT NULL,
	"hora_inicio" text NOT NULL,
	"hora_entrada_personal" text NOT NULL,
	"aforo_proyectado" integer DEFAULT 0 NOT NULL,
	"estado" "estado_evento" DEFAULT 'presupuesto_pendiente' NOT NULL,
	"requiere_permiso" boolean DEFAULT false NOT NULL,
	"compra_minima_aplica" boolean DEFAULT false NOT NULL,
	"compra_minima" bigint,
	"flyer_url" text,
	"flyer_final_url" text,
	"slug_reserva" text NOT NULL,
	"reservas_abiertas" boolean DEFAULT false NOT NULL,
	"instrucciones_pago" text,
	"whatsapp_reservas" text,
	"motivo_rechazo" text,
	"creado_por" integer,
	"aprobado_por" integer,
	"aprobado_en" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "eventos_slug_reserva_unique" UNIQUE("slug_reserva")
);
--> statement-breakpoint
CREATE TABLE "gastos" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"rubro_id" integer NOT NULL,
	"descripcion" text NOT NULL,
	"proveedor" text,
	"valor" bigint NOT NULL,
	"factura_url" text,
	"solicitud_id" integer,
	"registrado_por" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ingresos_aforo" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"cantidad" integer DEFAULT 1 NOT NULL,
	"registrado_por" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legalizacion_fotos" (
	"id" serial PRIMARY KEY NOT NULL,
	"item_id" integer NOT NULL,
	"url" text NOT NULL,
	"subido_por" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legalizacion_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"nombre" text NOT NULL,
	"fotos_requeridas" integer NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mesas" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"tipo_mesa_id" integer NOT NULL,
	"etiqueta" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "patrocinadores" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"nombre" text NOT NULL,
	"contacto" text,
	"formato" "formato_propuesta" DEFAULT 'impresion' NOT NULL,
	"estado" "estado_patrocinio" DEFAULT 'por_enviar' NOT NULL,
	"aprobado_dinero" bigint DEFAULT 0 NOT NULL,
	"aprobado_producto" bigint DEFAULT 0 NOT NULL,
	"descripcion_producto" text,
	"notas" text
);
--> statement-breakpoint
CREATE TABLE "pedido_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"pedido_id" integer NOT NULL,
	"producto_id" integer,
	"nombre" text NOT NULL,
	"cantidad" integer NOT NULL,
	"precio_unitario" bigint NOT NULL,
	"bloque" text
);
--> statement-breakpoint
CREATE TABLE "pedidos" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"numero" integer NOT NULL,
	"reserva_id" integer,
	"mesa" text,
	"total" bigint NOT NULL,
	"notas" text,
	"anulado" boolean DEFAULT false NOT NULL,
	"registrado_por" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "piezas_contenido" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"tipo" text NOT NULL,
	"red" text,
	"fecha_publicacion" timestamp with time zone,
	"estado" "estado_pieza" DEFAULT 'pendiente' NOT NULL,
	"archivo_url" text,
	"link_publicacion" text,
	"notas" text
);
--> statement-breakpoint
CREATE TABLE "precios_bloque" (
	"id" serial PRIMARY KEY NOT NULL,
	"bloque_id" integer NOT NULL,
	"producto_id" integer NOT NULL,
	"precio" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presupuesto_gastos" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"rubro_id" integer NOT NULL,
	"descripcion" text,
	"valor" bigint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presupuesto_ingresos" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"tipo" "tipo_ingreso" NOT NULL,
	"descripcion" text,
	"valor" bigint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "productos" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"nombre" text NOT NULL,
	"categoria" text DEFAULT 'General' NOT NULL,
	"precio_base" bigint NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "promociones" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"descripcion" text NOT NULL,
	"condiciones" text,
	"ajustada_sistema" boolean DEFAULT false NOT NULL,
	"publicada" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "propuestas" (
	"id" serial PRIMARY KEY NOT NULL,
	"patrocinador_id" integer NOT NULL,
	"version" integer NOT NULL,
	"valor_solicitado" bigint NOT NULL,
	"archivo_url" text,
	"notas" text,
	"enviada_en" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reservas" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"mesa_id" integer,
	"codigo" text NOT NULL,
	"nombre" text NOT NULL,
	"telefono" text NOT NULL,
	"email" text,
	"personas" integer NOT NULL,
	"valor" bigint DEFAULT 0 NOT NULL,
	"consumible" bigint DEFAULT 0 NOT NULL,
	"estado" "estado_reserva" DEFAULT 'pendiente_pago' NOT NULL,
	"canal" "canal_reserva" DEFAULT 'link' NOT NULL,
	"comprobante_url" text,
	"notas" text,
	"ingreso" boolean DEFAULT false NOT NULL,
	"creado_por" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reservas_codigo_unique" UNIQUE("codigo")
);
--> statement-breakpoint
CREATE TABLE "rubros" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"tipo" "tipo_rubro" NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "solicitudes" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"rubro_id" integer NOT NULL,
	"descripcion" text NOT NULL,
	"proveedor" text,
	"justificacion" text NOT NULL,
	"valor" bigint NOT NULL,
	"factura_url" text,
	"estado" "estado_solicitud" DEFAULT 'pendiente' NOT NULL,
	"comentario" text,
	"solicitado_por" integer,
	"resuelto_por" integer,
	"resuelto_en" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tareas" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer,
	"titulo" text NOT NULL,
	"descripcion" text,
	"rol" "rol",
	"usuario_id" integer,
	"fecha_limite" date,
	"estado" "estado_tarea" DEFAULT 'pendiente' NOT NULL,
	"clave" text,
	"link" text,
	"completada_por" integer,
	"completada_en" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tipos_mesa" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"nombre" text NOT NULL,
	"cantidad" integer NOT NULL,
	"valor" bigint NOT NULL,
	"consumible" bigint DEFAULT 0 NOT NULL,
	"personas" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"cedula" text NOT NULL,
	"pin_hash" text NOT NULL,
	"rol" "rol" NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuarios_cedula_unique" UNIQUE("cedula")
);
--> statement-breakpoint
ALTER TABLE "bloques_precio" ADD CONSTRAINT "bloques_precio_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cierres" ADD CONSTRAINT "cierres_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cierres" ADD CONSTRAINT "cierres_actualizado_por_usuarios_id_fk" FOREIGN KEY ("actualizado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cortesias" ADD CONSTRAINT "cortesias_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cortesias" ADD CONSTRAINT "cortesias_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eventos" ADD CONSTRAINT "eventos_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eventos" ADD CONSTRAINT "eventos_aprobado_por_usuarios_id_fk" FOREIGN KEY ("aprobado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gastos" ADD CONSTRAINT "gastos_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gastos" ADD CONSTRAINT "gastos_rubro_id_rubros_id_fk" FOREIGN KEY ("rubro_id") REFERENCES "public"."rubros"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gastos" ADD CONSTRAINT "gastos_solicitud_id_solicitudes_id_fk" FOREIGN KEY ("solicitud_id") REFERENCES "public"."solicitudes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gastos" ADD CONSTRAINT "gastos_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingresos_aforo" ADD CONSTRAINT "ingresos_aforo_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingresos_aforo" ADD CONSTRAINT "ingresos_aforo_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legalizacion_fotos" ADD CONSTRAINT "legalizacion_fotos_item_id_legalizacion_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."legalizacion_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legalizacion_fotos" ADD CONSTRAINT "legalizacion_fotos_subido_por_usuarios_id_fk" FOREIGN KEY ("subido_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legalizacion_items" ADD CONSTRAINT "legalizacion_items_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mesas" ADD CONSTRAINT "mesas_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mesas" ADD CONSTRAINT "mesas_tipo_mesa_id_tipos_mesa_id_fk" FOREIGN KEY ("tipo_mesa_id") REFERENCES "public"."tipos_mesa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrocinadores" ADD CONSTRAINT "patrocinadores_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedido_items" ADD CONSTRAINT "pedido_items_pedido_id_pedidos_id_fk" FOREIGN KEY ("pedido_id") REFERENCES "public"."pedidos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedido_items" ADD CONSTRAINT "pedido_items_producto_id_productos_id_fk" FOREIGN KEY ("producto_id") REFERENCES "public"."productos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "piezas_contenido" ADD CONSTRAINT "piezas_contenido_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "precios_bloque" ADD CONSTRAINT "precios_bloque_bloque_id_bloques_precio_id_fk" FOREIGN KEY ("bloque_id") REFERENCES "public"."bloques_precio"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "precios_bloque" ADD CONSTRAINT "precios_bloque_producto_id_productos_id_fk" FOREIGN KEY ("producto_id") REFERENCES "public"."productos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuesto_gastos" ADD CONSTRAINT "presupuesto_gastos_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuesto_gastos" ADD CONSTRAINT "presupuesto_gastos_rubro_id_rubros_id_fk" FOREIGN KEY ("rubro_id") REFERENCES "public"."rubros"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuesto_ingresos" ADD CONSTRAINT "presupuesto_ingresos_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "productos" ADD CONSTRAINT "productos_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promociones" ADD CONSTRAINT "promociones_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "propuestas" ADD CONSTRAINT "propuestas_patrocinador_id_patrocinadores_id_fk" FOREIGN KEY ("patrocinador_id") REFERENCES "public"."patrocinadores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_mesa_id_mesas_id_fk" FOREIGN KEY ("mesa_id") REFERENCES "public"."mesas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes" ADD CONSTRAINT "solicitudes_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes" ADD CONSTRAINT "solicitudes_rubro_id_rubros_id_fk" FOREIGN KEY ("rubro_id") REFERENCES "public"."rubros"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes" ADD CONSTRAINT "solicitudes_solicitado_por_usuarios_id_fk" FOREIGN KEY ("solicitado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes" ADD CONSTRAINT "solicitudes_resuelto_por_usuarios_id_fk" FOREIGN KEY ("resuelto_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tareas" ADD CONSTRAINT "tareas_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tareas" ADD CONSTRAINT "tareas_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tareas" ADD CONSTRAINT "tareas_completada_por_usuarios_id_fk" FOREIGN KEY ("completada_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tipos_mesa" ADD CONSTRAINT "tipos_mesa_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "precio_bloque_unico" ON "precios_bloque" USING btree ("bloque_id","producto_id");