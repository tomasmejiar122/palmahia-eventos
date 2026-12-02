import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { obtenerEvento } from "@/lib/evento";
import { restarDias } from "@/lib/festivos";
import { diasEntre, fechaLarga, hoyISO, pesos } from "@/lib/formato";
import { finDeBloque, matrizPrecios } from "@/lib/precios";
import { Chip, Seccion, Vacio } from "@/components/ui";
import { Enviar, FormAccion } from "@/components/form-accion";
import {
  cartaLista,
  copiarCarta,
  crearBloque,
  crearProducto,
  crearPromocion,
  editarBloque,
  editarProducto,
  editarPromocion,
  eliminarBloque,
  eliminarProducto,
  eliminarPromocion,
  guardarCompraMinima,
  guardarPreciosLista,
  marcarAjustada,
  marcarPublicada,
} from "./acciones";

export const metadata = { title: "Semana previa y carta" };

const MODO: Record<"base" | "lista" | "porcentaje", string> = {
  base: "Precio base",
  lista: "Lista de precios",
  porcentaje: "Porcentaje",
};

function describirBloque(b: { modo: "base" | "lista" | "porcentaje"; porcentaje: number; categoria: string | null }) {
  if (b.modo === "porcentaje")
    return `${b.porcentaje > 0 ? "+" : ""}${b.porcentaje} % sobre el base · ${b.categoria ? `solo ${b.categoria}` : "toda la carta"}`;
  if (b.modo === "lista") return "Precio por producto (vacío = base)";
  return "Precio base";
}

export default async function SemanaPreviaPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requerirUsuario();
  const { id } = await params;
  const ev = await obtenerEvento(id);
  const db = await getDb();
  const s = schema;

  const puedePromos = puede(u.rol, "gestionar_promociones");
  const puedePublicar = puede(u.rol, "disenar");
  const puedeCarta = puede(u.rol, "gestionar_carta");
  const puedeCompra = puede(u.rol, "editar_presupuesto") || puedePromos;

  const [promos, productos, bloques, tareaJeny, otrosEventos] = await Promise.all([
    db.select().from(s.promociones).where(eq(s.promociones.eventoId, ev.id)).orderBy(asc(s.promociones.id)),
    db
      .select()
      .from(s.productos)
      .where(eq(s.productos.eventoId, ev.id))
      .orderBy(asc(s.productos.orden), asc(s.productos.id)),
    db.select().from(s.bloquesPrecio).where(eq(s.bloquesPrecio.eventoId, ev.id)),
    db
      .select({ estado: s.tareas.estado })
      .from(s.tareas)
      .where(and(eq(s.tareas.eventoId, ev.id), eq(s.tareas.clave, "semana_previa_jeny"))),
    db
      .select({
        id: s.eventos.id,
        nombre: s.eventos.nombre,
        fecha: s.eventos.fecha,
        n: sql<number>`count(${s.productos.id})::int`,
      })
      .from(s.eventos)
      .innerJoin(s.productos, eq(s.productos.eventoId, s.eventos.id))
      .where(ne(s.eventos.id, ev.id))
      .groupBy(s.eventos.id, s.eventos.nombre, s.eventos.fecha)
      .orderBy(sql`${s.eventos.fecha} desc`),
  ]);
  const lista = bloques.length
    ? await db
        .select()
        .from(s.preciosBloque)
        .where(
          inArray(
            s.preciosBloque.bloqueId,
            bloques.map((b) => b.id),
          ),
        )
    : [];

  const { bloques: ordenados, filas } = matrizPrecios({
    bloques,
    preciosBloque: lista,
    productos,
    horaInicioEvento: ev.horaInicio,
  });
  const valorLista = new Map(lista.map((l) => [`${l.bloqueId}-${l.productoId}`, l.precio]));
  const categorias = [...new Set(productos.map((p) => p.categoria))].sort((a, b) => a.localeCompare(b, "es"));

  const limite = restarDias(ev.fecha, 7);
  const hoy = hoyISO();
  const faltan = diasEntre(hoy, limite);
  const cartaMarcadaLista = tareaJeny.length > 0 && tareaJeny.every((t) => t.estado === "hecha");
  const vencida = faltan < 0 && !cartaMarcadaLista;

  return (
    <div className="space-y-6">
      {/* Aviso de fecha límite */}
      <div
        className={`rounded-2xl border p-4 text-sm ${
          cartaMarcadaLista
            ? "border-exito/50 bg-exito/10"
            : vencida
              ? "border-carmesi/70 bg-carmesi/20"
              : faltan <= 3
                ? "border-alerta/60 bg-alerta/10"
                : "border-linea bg-carbon/90"
        }`}
      >
        <p className="font-semibold">
          Fecha límite: <span className="text-naranja">{fechaLarga(limite)}</span>{" "}
          <span className="text-tenue">(una semana antes del evento)</span>
        </p>
        <p className="mt-1 text-neutral-300">
          {cartaMarcadaLista
            ? "La carta ya se marcó como lista."
            : vencida
              ? `Vencida hace ${-faltan} ${faltan === -1 ? "día" : "días"}. Promociones, carta y compra mínima deberían estar listas.`
              : faltan === 0
                ? "Vence hoy."
                : `Faltan ${faltan} ${faltan === 1 ? "día" : "días"} para cargar promociones, carta y compra mínima.`}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Promociones */}
        <Seccion titulo="Promociones">
          {promos.length === 0 ? (
            <Vacio>Aún no hay promociones para este evento.</Vacio>
          ) : (
            <ul className="space-y-3">
              {promos.map((p) => (
                <li key={p.id} className="rounded-xl border border-linea p-4">
                  <p className="font-semibold">{p.descripcion}</p>
                  {p.condiciones && <p className="mt-1 text-sm whitespace-pre-line text-tenue">{p.condiciones}</p>}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Chip clase={p.ajustadaSistema ? "bg-exito/20 text-exito" : "bg-grafito text-neutral-300"}>
                      {p.ajustadaSistema ? "✓ Ajustada en el sistema" : "Sin ajustar en el sistema"}
                    </Chip>
                    <Chip clase={p.publicada ? "bg-exito/20 text-exito" : "bg-grafito text-neutral-300"}>
                      {p.publicada ? "✓ Publicada" : "Sin publicar"}
                    </Chip>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {puedePromos && (
                      <FormAccion action={marcarAjustada.bind(null, ev.id, p.id, !p.ajustadaSistema)} mostrarOk={false}>
                        <Enviar className="boton-mini" pendiente="…">
                          {p.ajustadaSistema ? "Quitar ajustada" : "Marcar ajustada"}
                        </Enviar>
                      </FormAccion>
                    )}
                    {puedePublicar && (
                      <FormAccion action={marcarPublicada.bind(null, ev.id, p.id, !p.publicada)} mostrarOk={false}>
                        <Enviar className="boton-mini" pendiente="…">
                          {p.publicada ? "Quitar publicada" : "Marcar publicada"}
                        </Enviar>
                      </FormAccion>
                    )}
                    {puedePromos && (
                      <FormAccion
                        action={eliminarPromocion.bind(null, ev.id, p.id)}
                        confirmar="¿Eliminar esta promoción?"
                        mostrarOk={false}
                      >
                        <Enviar className="boton-mini" pendiente="…">
                          Eliminar
                        </Enviar>
                      </FormAccion>
                    )}
                  </div>
                  {puedePromos && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-xs font-semibold text-naranja">Editar</summary>
                      <FormAccion action={editarPromocion.bind(null, ev.id, p.id)} className="mt-3 space-y-2">
                        <input name="descripcion" className="campo" defaultValue={p.descripcion} required />
                        <textarea name="condiciones" className="campo" rows={2} defaultValue={p.condiciones ?? ""} />
                        <Enviar className="boton-sec">Guardar</Enviar>
                      </FormAccion>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          )}
          {puedePromos && (
            <FormAccion action={crearPromocion.bind(null, ev.id)} className="mt-5 space-y-3 border-t border-linea pt-5">
              <div>
                <label className="etiqueta" htmlFor="promo-desc">
                  Nueva promoción
                </label>
                <input
                  id="promo-desc"
                  name="descripcion"
                  className="campo"
                  placeholder="Ej.: 2x1 en cócteles de la casa"
                  required
                />
              </div>
              <div>
                <label className="etiqueta" htmlFor="promo-cond">
                  Condiciones
                </label>
                <textarea
                  id="promo-cond"
                  name="condiciones"
                  className="campo"
                  rows={2}
                  placeholder="Ej.: de 8:00 p. m. a 10:00 p. m., no acumulable"
                />
              </div>
              <Enviar>Agregar promoción</Enviar>
            </FormAccion>
          )}
        </Seccion>

        {/* Compra mínima */}
        <Seccion titulo="Compra mínima">
          <p className="mb-4 text-sm text-tenue">
            {ev.compraMinimaAplica ? (
              <>
                Este evento tiene compra mínima de{" "}
                <span className="font-semibold text-white">{pesos(ev.compraMinima)}</span>.
              </>
            ) : (
              "Por ahora este evento no tiene compra mínima."
            )}
          </p>
          {puedeCompra ? (
            <FormAccion action={guardarCompraMinima.bind(null, ev.id)} className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="etiqueta" htmlFor="cm-aplica">
                  ¿Aplica compra mínima?
                </label>
                <select id="cm-aplica" name="aplica" className="campo" defaultValue={ev.compraMinimaAplica ? "si" : "no"}>
                  <option value="no">No</option>
                  <option value="si">Sí</option>
                </select>
              </div>
              <div>
                <label className="etiqueta" htmlFor="cm-monto">
                  Valor (pesos)
                </label>
                <input
                  id="cm-monto"
                  name="monto"
                  className="campo"
                  inputMode="numeric"
                  defaultValue={ev.compraMinima ?? ""}
                  placeholder="Ej.: 150.000"
                />
              </div>
              <div className="sm:col-span-2">
                <Enviar>Guardar compra mínima</Enviar>
              </div>
            </FormAccion>
          ) : null}
        </Seccion>
      </div>

      {/* Carta */}
      <Seccion
        titulo={`Carta del evento (${productos.length})`}
        accion={
          puedeCarta && (
            <FormAccion action={cartaLista.bind(null, ev.id)}>
              <Enviar pendiente="Guardando…">{cartaMarcadaLista ? "✓ Carta lista (avisar otra vez)" : "Carta lista"}</Enviar>
            </FormAccion>
          )
        }
      >
        {productos.length === 0 ? (
          <Vacio>Aún no hay productos. Agrégalos abajo o copia la carta de otro evento.</Vacio>
        ) : (
          <div className="space-y-2">
            <div className="hidden grid-cols-[1fr_10rem_9rem_5rem_auto] gap-2 px-1 md:grid">
              <span className="etiqueta">Producto</span>
              <span className="etiqueta">Categoría</span>
              <span className="etiqueta">Precio base</span>
              <span className="etiqueta">Orden</span>
              <span />
            </div>
            {productos.map((p) =>
              puedeCarta ? (
                <div key={p.id} className="flex flex-wrap items-start gap-2 md:flex-nowrap">
                  <FormAccion
                    action={editarProducto.bind(null, ev.id, p.id)}
                    className="grid flex-1 grid-cols-2 gap-2 md:grid-cols-[1fr_10rem_9rem_5rem_auto]"
                    mostrarOk={false}
                  >
                    <input name="nombre" className="campo col-span-2 md:col-span-1" defaultValue={p.nombre} required />
                    <input name="categoria" className="campo" defaultValue={p.categoria} list="categorias-carta" />
                    <input name="precioBase" className="campo" inputMode="numeric" defaultValue={p.precioBase} />
                    <input name="orden" className="campo" inputMode="numeric" defaultValue={p.orden} />
                    <Enviar className="boton-mini" pendiente="…">
                      Guardar
                    </Enviar>
                  </FormAccion>
                  <FormAccion
                    action={eliminarProducto.bind(null, ev.id, p.id)}
                    confirmar={`¿Eliminar "${p.nombre}" de la carta?`}
                    mostrarOk={false}
                  >
                    <Enviar className="boton-mini mt-1.5" pendiente="…">
                      Eliminar
                    </Enviar>
                  </FormAccion>
                </div>
              ) : (
                <div
                  key={p.id}
                  className="flex justify-between gap-2 rounded-lg border border-linea/60 px-3 py-2 text-sm"
                >
                  <span>
                    {p.nombre} <span className="text-tenue">· {p.categoria}</span>
                  </span>
                  <span className="font-semibold">{pesos(p.precioBase)}</span>
                </div>
              ),
            )}
          </div>
        )}
        <datalist id="categorias-carta">
          {categorias.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>

        {puedeCarta && (
          <div className="mt-6 grid gap-6 border-t border-linea pt-6 lg:grid-cols-3">
            <FormAccion action={crearProducto.bind(null, ev.id)} className="space-y-3">
              <p className="etiqueta">Agregar producto</p>
              <input name="nombre" className="campo" placeholder="Nombre" required />
              <div className="grid grid-cols-2 gap-2">
                <input name="categoria" className="campo" placeholder="Categoría" list="categorias-carta" />
                <input name="precioBase" className="campo" inputMode="numeric" placeholder="Precio base" required />
              </div>
              <Enviar className="boton-sec">Agregar</Enviar>
            </FormAccion>
            <FormAccion action={crearProducto.bind(null, ev.id)} className="space-y-3">
              <p className="etiqueta">Agregar varios (uno por línea)</p>
              <textarea
                name="lote"
                className="campo font-mono text-xs"
                rows={4}
                placeholder={"Cerveza nacional | Cervezas | 9000\nAguardiente media | Licores | 85000"}
                required
              />
              <Enviar className="boton-sec">Agregar todos</Enviar>
            </FormAccion>
            <FormAccion
              action={copiarCarta.bind(null, ev.id)}
              className="space-y-3"
              confirmar="Esto reemplaza la carta actual (productos, bloques y precios) por la del evento elegido. ¿Continuar?"
            >
              <p className="etiqueta">Copiar carta de otro evento</p>
              {otrosEventos.length === 0 ? (
                <p className="text-sm text-tenue">No hay otros eventos con carta.</p>
              ) : (
                <>
                  <select name="origenId" className="campo" required defaultValue="">
                    <option value="" disabled>
                      Elige un evento…
                    </option>
                    {otrosEventos.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.nombre} · {fechaLarga(o.fecha)} · {o.n} productos
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-tenue">Copia productos, bloques horarios y precios de lista.</p>
                  <Enviar className="boton-sec" pendiente="Copiando…">
                    Copiar carta
                  </Enviar>
                </>
              )}
            </FormAccion>
          </div>
        )}
      </Seccion>

      {/* Bloques de precio */}
      <Seccion titulo="Precios por bloque horario">
        <p className="mb-4 text-sm text-tenue">
          Cada bloque rige desde su hora de inicio hasta que empieza el siguiente. Las horas antes del inicio del evento (
          {ev.horaInicio}) cuentan como de la madrugada siguiente. Antes del primer bloque se usa el primero.
        </p>
        {ordenados.length === 0 ? (
          <Vacio>Sin bloques: toda la noche se usa el precio base.</Vacio>
        ) : (
          <ul className="space-y-3">
            {ordenados.map((b, i) => {
              const fin = finDeBloque(ordenados, i);
              return (
                <li key={b.id} className="rounded-xl border border-linea p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        {b.nombre}{" "}
                        <span className="text-naranja">
                          {b.horaInicio}
                          {fin ? ` – ${fin}` : " en adelante"}
                        </span>
                      </p>
                      <p className="text-xs text-tenue">{describirBloque(b)}</p>
                    </div>
                    <Chip>{MODO[b.modo]}</Chip>
                  </div>
                  {puedeCarta && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-xs font-semibold text-naranja">Editar</summary>
                      <div className="mt-3 flex flex-wrap items-start gap-2">
                        <FormAccion action={editarBloque.bind(null, ev.id, b.id)} className="flex-1">
                          <CamposBloque
                            categorias={categorias}
                            valores={{
                              nombre: b.nombre,
                              horaInicio: b.horaInicio,
                              modo: b.modo,
                              porcentaje: b.porcentaje,
                              categoria: b.categoria ?? "",
                            }}
                          />
                          <Enviar className="boton-sec mt-3">Guardar bloque</Enviar>
                        </FormAccion>
                        <FormAccion
                          action={eliminarBloque.bind(null, ev.id, b.id)}
                          confirmar={`¿Eliminar el bloque "${b.nombre}"?`}
                          mostrarOk={false}
                        >
                          <Enviar className="boton-mini" pendiente="…">
                            Eliminar
                          </Enviar>
                        </FormAccion>
                      </div>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {puedeCarta && (
          <FormAccion action={crearBloque.bind(null, ev.id)} className="mt-5 border-t border-linea pt-5">
            <p className="etiqueta mb-2">Nuevo bloque</p>
            <CamposBloque
              categorias={categorias}
              valores={{ nombre: "", horaInicio: ordenados.length ? "" : ev.horaInicio, modo: "base", porcentaje: 0, categoria: "" }}
            />
            <Enviar className="boton-sec mt-3">Agregar bloque</Enviar>
          </FormAccion>
        )}
      </Seccion>

      {/* Matriz */}
      <Seccion titulo="Precios efectivos por bloque">
        {productos.length === 0 ? (
          <Vacio>Agrega productos para ver la matriz de precios.</Vacio>
        ) : (
          <FormAccion action={guardarPreciosLista.bind(null, ev.id)}>
            <div className="-mx-5 overflow-x-auto px-5">
              <table className="tabla min-w-max">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th className="text-right">Base</th>
                    {ordenados.map((b) => (
                      <th key={b.id} className="text-right">
                        <span className="block text-white normal-case">{b.nombre}</span>
                        <span className="block font-normal normal-case">
                          desde {b.horaInicio} · {b.modo === "porcentaje" ? `${b.porcentaje > 0 ? "+" : ""}${b.porcentaje} %` : MODO[b.modo]}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filas.map(({ producto, precios }) => (
                    <tr key={producto.id}>
                      <td>
                        <span className="font-semibold">{producto.nombre}</span>
                        <span className="block text-xs text-tenue">{producto.categoria}</span>
                      </td>
                      <td className="text-right">{pesos(producto.precioBase)}</td>
                      {precios.map(({ bloque, precio, deLista }) => (
                        <td key={bloque.id} className="text-right">
                          {bloque.modo === "lista" && puedeCarta ? (
                            <input
                              name={`p_${bloque.id}_${producto.id}`}
                              className="campo w-28 text-right"
                              inputMode="numeric"
                              defaultValue={valorLista.get(`${bloque.id}-${producto.id}`) ?? ""}
                              placeholder={String(producto.precioBase)}
                              aria-label={`Precio de ${producto.nombre} en ${bloque.nombre}`}
                            />
                          ) : (
                            <span
                              className={
                                precio > producto.precioBase
                                  ? "font-semibold text-naranja"
                                  : precio < producto.precioBase
                                    ? "font-semibold text-exito"
                                    : ""
                              }
                            >
                              {pesos(precio)}
                            </span>
                          )}
                          {bloque.modo === "lista" && puedeCarta && !deLista && (
                            <span className="block text-[10px] text-tenue">usa base</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {puedeCarta && ordenados.some((b) => b.modo === "lista") && (
              <div className="mt-4">
                <Enviar>Guardar precios de lista</Enviar>
                <p className="mt-2 text-xs text-tenue">Deja una celda vacía para usar el precio base.</p>
              </div>
            )}
          </FormAccion>
        )}
      </Seccion>
    </div>
  );
}

function CamposBloque({
  categorias,
  valores,
}: {
  categorias: string[];
  valores: { nombre: string; horaInicio: string; modo: string; porcentaje: number; categoria: string };
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
      <div>
        <label className="etiqueta">Nombre</label>
        <input name="nombre" className="campo" defaultValue={valores.nombre} placeholder="Ej.: Apertura" required />
      </div>
      <div>
        <label className="etiqueta">Desde (HH:MM)</label>
        <input name="horaInicio" type="time" className="campo" defaultValue={valores.horaInicio} required />
      </div>
      <div>
        <label className="etiqueta">Modo</label>
        <select name="modo" className="campo" defaultValue={valores.modo}>
          <option value="base">Precio base</option>
          <option value="lista">Lista de precios</option>
          <option value="porcentaje">Porcentaje sobre el base</option>
        </select>
      </div>
      <div>
        <label className="etiqueta">% ajuste (solo porcentaje)</label>
        <input
          name="porcentaje"
          className="campo"
          inputMode="numeric"
          defaultValue={valores.porcentaje || ""}
          placeholder="Ej.: 20 o -10"
        />
      </div>
      <div>
        <label className="etiqueta">Categoría (solo porcentaje)</label>
        <select name="categoria" className="campo" defaultValue={valores.categoria}>
          <option value="">Toda la carta</option>
          {categorias.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
          {valores.categoria && !categorias.includes(valores.categoria) && (
            <option value={valores.categoria}>{valores.categoria}</option>
          )}
        </select>
      </div>
    </div>
  );
}
