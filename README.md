# Palmahía Eventos

App interna para planear, ejecutar y cerrar los eventos de Palmahía: presupuesto, patrocinios, contenido, carta y precios por horario, gastos y aprobaciones, mesas y reservas con link público, PoS paralelo, registro en vivo, legalización con fotos y cierre.

- Requisitos acordados: [docs/especificacion.md](docs/especificacion.md)
- Convenciones del código: [docs/convenciones.md](docs/convenciones.md)

## Correr en local

```bash
npm install
npm run dev
```

Abre http://localhost:3000. Sin `DATABASE_URL` la app usa una base Postgres embebida (PGlite) en `~/.palmahia-eventos/pglite`, crea las tablas y carga usuarios de prueba (ver `src/db/seed.ts`). Los archivos se guardan en `.uploads/`.

Variables en `.env.local`:

| Variable | Para qué |
|---|---|
| `SESSION_SECRET` | Firma de las sesiones (obligatoria; ya generada en local). |
| `DATABASE_URL` | Cadena de conexión de Neon. Si está, se usa Neon en vez de PGlite. |
| `BLOB_READ_WRITE_TOKEN` | Token de Vercel Blob para facturas, fotos, flyers y comprobantes. |
| `SEED_PIN` | PIN inicial de los usuarios del seed (por defecto `1234`). |

## Conectar Neon

1. Pega la cadena de conexión en `.env.local` como `DATABASE_URL=...`.
2. Crea las tablas y los datos iniciales: `npm run db:migrar`.
3. Entra con la cédula de Valentina y cambia cédulas y PIN reales desde **Administración**.

Si cambias `src/db/schema.ts`: `npm run db:generar` y luego `npm run db:migrar`.

## Desplegar en Vercel

1. Sube el repo a GitHub e impórtalo en Vercel.
2. Variables de entorno: `DATABASE_URL`, `SESSION_SECRET` (genera uno nuevo), `BLOB_READ_WRITE_TOKEN` (crea un Blob store en el proyecto).
3. Antes del primer uso corre `npm run db:migrar` con la `DATABASE_URL` de producción.

## Tipografías

El manual usa Brigiends Expanded / Akira Expanded (con licencia). Mientras tanto se usa Unbounded como sustituto web; para usar las originales, agrega los archivos `.woff2` y cámbialas en `src/app/layout.tsx` con `next/font/local`.
