# Convenciones del código (para quien construya módulos)

Lee primero `docs/especificacion.md` (requisitos) y `src/db/schema.ts` (todas las tablas ya existen — NO modificar el schema; si de verdad falta una columna, repórtalo en vez de cambiarlo).

## Stack
- Next.js 16.4 App Router, React 19, Tailwind v4, TypeScript estricto. Next 16 tiene cambios: `params` y `searchParams` son `Promise` (hay que `await`), `cookies()` es async, middleware se llama `proxy.ts`. Docs locales en `node_modules/next/dist/docs/`.
- NO uses los tipos globales `PageProps`/`LayoutProps`/`RouteContext`: tipa props a mano, p. ej. `{ params }: { params: Promise<{ id: string }> }`.
- Drizzle ORM. Base: `const db = await getDb()` y `schema` desde `@/db`. Montos en pesos COP enteros (`number`). Las sumas SQL con `sql<number>\`...::bigint\`` llegan como string: envuélvelas en `Number()`.
- Todo el texto de la UI en español con tildes correctas.

## Archivos compartidos (no modificar; solo importar)
- `src/lib/sesion.ts`: `requerirUsuario()`, `requerirPermiso(accion)`, `requerirAlguno(...acciones)`, tipo `Usuario {id,nombre,rol}`.
- `src/lib/permisos.ts`: `puede(rol, accion)`, acciones disponibles (`ver_todo`, `gestionar_patrocinios`, `disenar`, `gestionar_contenido`, `aprobar_contenido`, `gestionar_promociones`, `gestionar_carta`, `registrar_gasto`, `aprobar_solicitud`, `gestionar_reservas`, `usar_pos`, `registrar_en_vivo`, `legalizar`, `llenar_cierre`, `administrar`...).
- `src/lib/accion.ts`: `ejecutar(fn)` → `Resultado` (`{ok}` | `{error}`). Patrón de Server Action:
  ```ts
  "use server";
  export async function hacerAlgo(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
    return ejecutar(async () => {
      const u = await requerirPermiso("...");
      // ... validar (throw new Error("mensaje legible")), escribir en db
      revalidatePath(`/eventos/${eventoId}`, "layout");
      return "Mensaje de éxito.";
    });
  }
  ```
  Se usa en la página con `<FormAccion action={hacerAlgo.bind(null, ev.id)}> ... <Enviar>Guardar</Enviar></FormAccion>` (`src/components/form-accion.tsx`, prop opcional `confirmar="¿Seguro?"`).
- `src/lib/formato.ts`: `pesos(n)`, `aNumero(fdValue)` (acepta "1.250.000"), `texto()`, `textoOpcional()`, `fechaLarga()`, `fechaCorta()`, `fechaHora()`, `hora()`, `hoyISO()`, `horaActualBogota()` ("HH:MM" 24h), `diasEntre()`.
- `src/lib/archivos.ts` (solo servidor): `guardarArchivo(fd.get("archivo"), "carpeta")` → URL o null; `guardarVarios(fd.getAll("fotos"), "carpeta")`.
- `src/lib/tareas.ts`: `crearTarea({eventoId, titulo, descripcion?, rol?, usuarioId?, fechaLimite?, clave?, link?})`, `cerrarTareas(eventoId, clave, usuarioId)`. Las tareas son las notificaciones (bandeja "Mis tareas", solo dentro de la app).
- `src/lib/evento.ts`: `obtenerEvento(id)` (hace notFound), `resumenFinanciero(eventoId)`, `ESTADO_EVENTO`.
- `src/components/ui.tsx`: `Encabezado`, `Kpi`, `Chip`, `Vacio`, `Seccion`, `Archivo` (miniatura/enlace de un archivo), `Barra` (progreso), `LinkBoton`.
- Clases CSS de marca (`src/app/globals.css`): `tarjeta`, `etiqueta`, `campo` (inputs/selects/textarea/file), `boton`, `boton-sec`, `boton-peligro`, `boton-mini`, `tabla`, `chip`, `titulo` (fuente display en mayúsculas), `degradado` (fondo naranja→carmesí), `degradado-texto`. Colores Tailwind: `negro`, `grafito`, `carbon`, `humo`, `linea`, `tenue`, `naranja`, `carmesi`, `exito`, `alerta`.

## Estructura de rutas
- Páginas internas en `src/app/(app)/...` (el layout ya exige sesión y pinta la navegación). Las pestañas del evento viven en `src/app/(app)/eventos/[id]/<pestaña>/page.tsx`; el layout del evento ya muestra el encabezado del evento y las pestañas. Cada pestaña pone sus Server Actions en un `acciones.ts` dentro de su propia carpeta.
- Páginas públicas (sin sesión) fuera de `(app)`; el `src/proxy.ts` deja pasar `/login`, `/reservar`, `/api/archivos`, `/api/reservar`.
- Estilo: estética oscura premium de la marca, con aire, bloques limpios, títulos con `titulo`. Debe funcionar bien en celular (el PoS y "En vivo" se usan en el celular durante el evento).
- Componentes interactivos: archivos `"use client"` separados en la carpeta de la ruta o en `src/components/`.

## Verificación
- `npx tsc --noEmit` debe pasar sin errores en tus archivos antes de terminar.
- El servidor de desarrollo ya corre en http://localhost:3000 (no lo inicies otra vez). Base local PGlite con usuarios de prueba (ver `src/db/seed.ts`).
