# Palmahía Eventos — Especificación acordada

Aplicación interna para planear, ejecutar y cerrar eventos de Palmahía. Stack: Next.js 16 (App Router), Neon (Postgres) con Drizzle ORM, Vercel Blob para archivos.

## Usuarios y roles

Todos ingresan con **cédula + PIN** (4 a 6 dígitos). Valentina crea los usuarios y asigna o resetea el PIN.

| Rol | Persona | Puede |
|---|---|---|
| `admin` | Valentina Escobar | Todo. Aprueba presupuestos de Vanessa y solicitudes por fuera del presupuesto. |
| `produccion` | Vanessa Giraldo | Crear presupuestos (requieren aprobación), ejecutar presupuesto (subir gastos), parrilla de contenido. |
| `diseno` | Valeria | Flyers, propuestas de patrocinio, diseño de carta, piezas de contenido. |
| `promociones` | Jeny | Promociones y carta (precios), ver gasto y ejecución. |
| `ejecucion` | Andrés Alzate | Ver todo; llenar ejecución real (ventas reales, algunos gastos, boletería, costo mercancía, observaciones). |
| `mercadeo` | Jessica | Gastos de mercadeo, reservas (asignación manual), PoS, cortesías, contador de aforo, legalización. |
| `mesero` | Meseros | Solo PoS de eventos activos. |

## Flujo del evento

1. **Presupuesto**: nombre, fecha, lugar, hora inicio, hora entrada personal, aforo proyectado, patrocinadores (pueden ser varios), gastos por rubro (fijos y variables), ingresos (ventas de mercancía, boletería). Patrocinio se proyecta en $0 hasta aprobarse. Utilidad proyectada = ingresos − gastos.
   - ¿Requiere permiso de espacio público? → tarea con vencimiento 20 días hábiles antes (descontando festivos de Colombia).
   - Presupuestos de Vanessa → pendientes de aprobación de Valentina.
2. **Flyer** (Valeria): se carga el flyer inicial → se genera la propuesta de patrocinio de una página para impresión (flyer, info general, valor + IVA, recuadro vacío, datos de facturación). Formatos por patrocinador: impresión, Excel o formulario externo.
3. **Negociación**: varias propuestas (versiones) por patrocinador con valor solicitado. Al aprobarse se registra el valor aprobado (dinero y/o producto valorizado en pesos) → suma al ingreso real → tarea a Valeria: flyer final.
4. **Checklist de publicaciones / parrilla**: video promo, flyer, historias, combos de cumpleaños, combos de reservas, adicionales. Fecha, red, estado, archivo, link. Vista calendario.
5. **Una semana antes**: promociones (→ Jeny ajusta en sistema, Valeria publica), carta (→ Jeny y Valeria), compra mínima si aplica.
6. **Gastos**: cada gasto con rubro (dropdown) y factura. Dentro del presupuesto se registra directo. Si supera el rubro → se convierte en solicitud por fuera del presupuesto con justificación; Valentina aprueba o rechaza.
7. **Carta y precios por bloque horario**: productos del evento con precio base; bloques horarios con lista de precios o porcentaje sobre el base (por categoría o toda la carta).
8. **Mesas y reservas**: tipos de mesa (cantidad, valor, personas, consumible). Link público de reserva por evento, el cliente sube comprobante (o lo envía por WhatsApp). Jessica asigna mesas manualmente. Control de aforo.
9. **Durante el evento**: PoS móvil paralelo (no cobra ni factura), pedidos asociados a mesa/reserva con consumible vs. consumo; cortesías; contador de manillas (aforo).
10. **Legalización**: ítems con fotos requeridas — Aforo (4), Consumo (4), Degustación (4), Barra (2), Material de servicio (2) + adicionales (artistas).
11. **Cierre**: Andrés llena ejecución real; informe proyectado vs. real.

## Notificaciones

Solo dentro de la app: bandeja "Mis tareas" por rol/persona con fecha límite y alertas de vencimiento.

## Pendientes

- Cadena de conexión de Neon (`DATABASE_URL`). Sin ella, la app corre en local con PGlite.
- Token de Vercel Blob (`BLOB_READ_WRITE_TOKEN`). Sin él, los archivos se guardan en `.uploads/` local.
- Lista real de rubros (hoy es una lista base editable).
