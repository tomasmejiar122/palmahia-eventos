import { asc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { LEGALIZACION_BASE, obtenerEvento } from "@/lib/evento";
import { Barra, Chip, Seccion, Vacio } from "@/components/ui";
import { FormAccion, Enviar } from "@/components/form-accion";
import { SubirFotos } from "./subir-fotos";
import { agregarItem, borrarFoto, eliminarItem, subirFotos } from "./acciones";

export const metadata = { title: "Legalización" };

export default async function LegalizacionPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requerirUsuario();
  const { id } = await params;
  const ev = await obtenerEvento(id);
  if (!puede(u.rol, "ver_todo") && !puede(u.rol, "legalizar")) throw new Error("No tienes permiso para ver esta página.");
  const puedeLegalizar = puede(u.rol, "legalizar");
  const db = await getDb();

  const items = await db
    .select()
    .from(schema.legalizacionItems)
    .where(eq(schema.legalizacionItems.eventoId, ev.id))
    .orderBy(asc(schema.legalizacionItems.orden), asc(schema.legalizacionItems.id));
  const fotos = items.length
    ? await db
        .select()
        .from(schema.legalizacionFotos)
        .where(
          inArray(
            schema.legalizacionFotos.itemId,
            items.map((i) => i.id),
          ),
        )
        .orderBy(asc(schema.legalizacionFotos.createdAt))
    : [];

  const filas = items.map((it) => {
    const propias = fotos.filter((f) => f.itemId === it.id);
    const esBase = it.orden < LEGALIZACION_BASE.length && LEGALIZACION_BASE.some((b) => b.nombre === it.nombre);
    return { ...it, fotos: propias, completo: propias.length >= it.fotosRequeridas, esBase };
  });
  const completos = filas.filter((f) => f.completo).length;
  const todoCompleto = filas.length > 0 && completos === filas.length;
  const fotosTotales = fotos.length;
  const fotosRequeridas = filas.reduce((a, f) => a + f.fotosRequeridas, 0);

  return (
    <div className="space-y-6">
      {todoCompleto ? (
        <div className="degradado rounded-2xl p-6 text-center text-white md:p-8">
          <p className="titulo text-2xl md:text-3xl">Legalización completa</p>
          <p className="mt-2 text-sm text-white/90">
            Los {filas.length} ítems tienen todas sus fotos ({fotosTotales} en total). ¡Listo para el cierre!
          </p>
        </div>
      ) : null}

      <section className="tarjeta">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="etiqueta">Progreso de legalización</p>
            <p className="text-3xl font-extrabold">
              {completos} <span className="text-lg text-tenue">de {filas.length} ítems completos</span>
            </p>
          </div>
          <p className="text-sm text-tenue">
            {fotosTotales} fotos cargadas · {fotosRequeridas} requeridas
          </p>
        </div>
        <Barra valor={completos} max={filas.length} alerta={false} />
      </section>

      {filas.length === 0 ? (
        <Vacio>Este evento no tiene ítems de legalización.</Vacio>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filas.map((it) => (
            <Seccion
              key={it.id}
              titulo={it.nombre}
              className={it.completo ? "border-exito/50" : ""}
              accion={
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold tabular-nums">
                    {it.fotos.length} de {it.fotosRequeridas} fotos
                  </span>
                  {it.completo ? (
                    <Chip clase="bg-exito/20 text-exito">Completo</Chip>
                  ) : (
                    <Chip clase="bg-alerta/20 text-alerta">Incompleto</Chip>
                  )}
                </div>
              }
            >
              <div className="mb-4">
                <Barra valor={it.fotos.length} max={it.fotosRequeridas} alerta={false} />
              </div>

              {it.fotos.length === 0 ? (
                <p className="mb-4 text-sm text-tenue">Sin fotos todavía.</p>
              ) : (
                <div className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {it.fotos.map((f) => (
                    <div key={f.id} className="relative">
                      <a href={f.url} target="_blank" rel="noreferrer" className="block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={f.url}
                          alt={`Foto de ${it.nombre}`}
                          className="aspect-square w-full rounded-lg border border-linea object-cover"
                        />
                      </a>
                      {puedeLegalizar && (
                        <FormAccion
                          action={borrarFoto.bind(null, ev.id, f.id)}
                          confirmar="¿Borrar esta foto?"
                          mostrarOk={false}
                          className="absolute top-1 right-1"
                        >
                          <Enviar
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-negro/80 text-sm font-bold text-white hover:bg-carmesi"
                            pendiente="…"
                          >
                            <span aria-label="Borrar foto">×</span>
                          </Enviar>
                        </FormAccion>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {puedeLegalizar && (
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <SubirFotos action={subirFotos.bind(null, ev.id, it.id)} />
                  {!it.esBase && (
                    <FormAccion
                      action={eliminarItem.bind(null, ev.id, it.id)}
                      confirmar={`¿Eliminar el ítem «${it.nombre}» y sus fotos?`}
                      mostrarOk={false}
                    >
                      <Enviar className="boton-mini" pendiente="Eliminando…">
                        Eliminar ítem
                      </Enviar>
                    </FormAccion>
                  )}
                </div>
              )}
            </Seccion>
          ))}
        </div>
      )}

      {puedeLegalizar && (
        <Seccion titulo="Agregar ítem adicional">
          <p className="mb-4 text-sm text-tenue">
            Por ejemplo, un ítem por cada artista con el número de fotos que se deben entregar.
          </p>
          <FormAccion action={agregarItem.bind(null, ev.id)} className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
            <label>
              <span className="etiqueta">Nombre del ítem</span>
              <input name="nombre" required className="campo" placeholder="Ej.: Artista — DJ invitado" />
            </label>
            <label>
              <span className="etiqueta">Fotos requeridas</span>
              <input name="fotosRequeridas" type="number" min={1} max={50} defaultValue={2} className="campo" />
            </label>
            <Enviar>Agregar</Enviar>
          </FormAccion>
        </Seccion>
      )}
    </div>
  );
}
