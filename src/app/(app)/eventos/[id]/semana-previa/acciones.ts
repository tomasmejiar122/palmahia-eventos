"use server";

import { and, eq, inArray, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requerirAlguno, requerirPermiso } from "@/lib/sesion";
import { ejecutar, type Resultado } from "@/lib/accion";
import { aNumero, texto, textoOpcional } from "@/lib/formato";
import { cerrarTareas, crearTarea } from "@/lib/tareas";
import { restarDias } from "@/lib/festivos";
import { obtenerEvento } from "@/lib/evento";

const s = schema;
const ruta = (eventoId: number) => `/eventos/${eventoId}/semana-previa`;

function refrescar(eventoId: number) {
  revalidatePath(`/eventos/${eventoId}`, "layout");
  revalidatePath("/pos", "layout");
}

function leerHora(v: FormDataEntryValue | null): string {
  const h = texto(v);
  const m = /^(\d{1,2}):(\d{2})$/.exec(h);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new Error("La hora debe tener formato HH:MM (24 horas).");
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

/* ───────────── Promociones ───────────── */

export async function crearPromocion(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_promociones");
    const descripcion = texto(fd.get("descripcion"));
    if (!descripcion) throw new Error("Escribe la descripción de la promoción.");
    const ev = await obtenerEvento(eventoId);
    const db = await getDb();
    const [p] = await db
      .insert(s.promociones)
      .values({ eventoId, descripcion, condiciones: textoOpcional(fd.get("condiciones")) })
      .returning({ id: s.promociones.id });
    await crearTarea({
      eventoId,
      titulo: `Publicar promoción: ${descripcion}`,
      rol: "diseno",
      fechaLimite: restarDias(ev.fecha, 7),
      clave: `publicar_promo_${p.id}`,
      link: ruta(eventoId),
    });
    refrescar(eventoId);
    return "Promoción creada. Se avisó a diseño para publicarla.";
  });
}

export async function editarPromocion(
  eventoId: number,
  promoId: number,
  _prev: Resultado,
  fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_promociones");
    const descripcion = texto(fd.get("descripcion"));
    if (!descripcion) throw new Error("Escribe la descripción de la promoción.");
    const db = await getDb();
    await db
      .update(s.promociones)
      .set({ descripcion, condiciones: textoOpcional(fd.get("condiciones")) })
      .where(and(eq(s.promociones.id, promoId), eq(s.promociones.eventoId, eventoId)));
    refrescar(eventoId);
    return "Promoción actualizada.";
  });
}

export async function eliminarPromocion(
  eventoId: number,
  promoId: number,
  _prev: Resultado,
  _fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirPermiso("gestionar_promociones");
    const db = await getDb();
    await db
      .delete(s.promociones)
      .where(and(eq(s.promociones.id, promoId), eq(s.promociones.eventoId, eventoId)));
    await cerrarTareas(eventoId, `publicar_promo_${promoId}`, u.id);
    refrescar(eventoId);
    return "Promoción eliminada.";
  });
}

export async function marcarAjustada(
  eventoId: number,
  promoId: number,
  valor: boolean,
  _prev: Resultado,
  _fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_promociones");
    const db = await getDb();
    await db
      .update(s.promociones)
      .set({ ajustadaSistema: valor })
      .where(and(eq(s.promociones.id, promoId), eq(s.promociones.eventoId, eventoId)));
    refrescar(eventoId);
    return valor ? "Marcada como ajustada en el sistema." : "Se quitó la marca de ajustada.";
  });
}

export async function marcarPublicada(
  eventoId: number,
  promoId: number,
  valor: boolean,
  _prev: Resultado,
  _fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirPermiso("disenar");
    const db = await getDb();
    const [p] = await db
      .update(s.promociones)
      .set({ publicada: valor })
      .where(and(eq(s.promociones.id, promoId), eq(s.promociones.eventoId, eventoId)))
      .returning();
    if (!p) throw new Error("Promoción no encontrada.");
    if (valor) await cerrarTareas(eventoId, `publicar_promo_${promoId}`, u.id);
    else
      await crearTarea({
        eventoId,
        titulo: `Publicar promoción: ${p.descripcion}`,
        rol: "diseno",
        clave: `publicar_promo_${promoId}`,
        link: ruta(eventoId),
      });
    refrescar(eventoId);
    return valor ? "Promoción marcada como publicada." : "Promoción marcada como no publicada.";
  });
}

/* ───────────── Compra mínima ───────────── */

export async function guardarCompraMinima(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirAlguno("editar_presupuesto", "gestionar_promociones");
    const aplica = fd.get("aplica") === "si";
    const monto = aNumero(fd.get("monto"));
    if (aplica && monto <= 0) throw new Error("Indica el valor de la compra mínima.");
    const db = await getDb();
    await db
      .update(s.eventos)
      .set({ compraMinimaAplica: aplica, compraMinima: aplica ? monto : null })
      .where(eq(s.eventos.id, eventoId));
    await cerrarTareas(eventoId, "compra_minima", u.id);
    refrescar(eventoId);
    return aplica ? "Compra mínima guardada." : "Guardado: este evento no tiene compra mínima.";
  });
}

/* ───────────── Carta: productos ───────────── */

/** Una línea "Nombre | Categoría | Precio" (también acepta ; o tabulador). */
function leerLinea(linea: string) {
  const partes = linea.split(/\s*[|;\t]\s*/).map((x) => x.trim());
  if (partes.length < 2) return null;
  const nombre = partes[0];
  const precio = aNumero(partes[partes.length - 1]);
  const categoria = partes.length >= 3 ? partes[1] : "General";
  if (!nombre || precio <= 0) return null;
  return { nombre, categoria: categoria || "General", precioBase: precio };
}

export async function crearProducto(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_carta");
    const db = await getDb();
    const existentes = await db
      .select({ orden: s.productos.orden })
      .from(s.productos)
      .where(eq(s.productos.eventoId, eventoId));
    let orden = existentes.reduce((m, p) => Math.max(m, p.orden), 0);

    const lote = texto(fd.get("lote"));
    if (lote) {
      const lineas = lote.split(/\r?\n/).filter((l) => l.trim());
      const nuevos = lineas.map(leerLinea);
      const malas = nuevos.map((n, i) => (n ? null : i + 1)).filter((x): x is number => x !== null);
      if (malas.length) throw new Error(`Revisa las líneas ${malas.join(", ")}: usa "Nombre | Categoría | Precio".`);
      await db
        .insert(s.productos)
        .values(nuevos.map((n) => ({ ...n!, eventoId, orden: (orden += 10) })));
      refrescar(eventoId);
      return `Se agregaron ${nuevos.length} productos.`;
    }

    const nombre = texto(fd.get("nombre"));
    const precioBase = aNumero(fd.get("precioBase"));
    if (!nombre) throw new Error("Escribe el nombre del producto.");
    if (precioBase <= 0) throw new Error("El precio base debe ser mayor que cero.");
    const ordenForm = texto(fd.get("orden"));
    await db.insert(s.productos).values({
      eventoId,
      nombre,
      categoria: texto(fd.get("categoria")) || "General",
      precioBase,
      orden: ordenForm ? aNumero(ordenForm) : orden + 10,
    });
    refrescar(eventoId);
    return "Producto agregado.";
  });
}

export async function editarProducto(
  eventoId: number,
  productoId: number,
  _prev: Resultado,
  fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_carta");
    const nombre = texto(fd.get("nombre"));
    const precioBase = aNumero(fd.get("precioBase"));
    if (!nombre) throw new Error("Escribe el nombre del producto.");
    if (precioBase <= 0) throw new Error("El precio base debe ser mayor que cero.");
    const db = await getDb();
    await db
      .update(s.productos)
      .set({ nombre, categoria: texto(fd.get("categoria")) || "General", precioBase, orden: aNumero(fd.get("orden")) })
      .where(and(eq(s.productos.id, productoId), eq(s.productos.eventoId, eventoId)));
    refrescar(eventoId);
    return "Producto actualizado.";
  });
}

export async function eliminarProducto(
  eventoId: number,
  productoId: number,
  _prev: Resultado,
  _fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_carta");
    const db = await getDb();
    await db.delete(s.productos).where(and(eq(s.productos.id, productoId), eq(s.productos.eventoId, eventoId)));
    refrescar(eventoId);
    return "Producto eliminado.";
  });
}

/** Reemplaza la carta (productos, bloques y precios de lista) con la de otro evento. */
export async function copiarCarta(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_carta");
    const origenId = Number(fd.get("origenId"));
    if (!origenId || origenId === eventoId) throw new Error("Elige el evento del que quieres copiar la carta.");
    const db = await getDb();
    const productosOrigen = await db.select().from(s.productos).where(eq(s.productos.eventoId, origenId));
    if (productosOrigen.length === 0) throw new Error("Ese evento no tiene productos en la carta.");
    const bloquesOrigen = await db.select().from(s.bloquesPrecio).where(eq(s.bloquesPrecio.eventoId, origenId));
    const listaOrigen = bloquesOrigen.length
      ? await db
          .select()
          .from(s.preciosBloque)
          .where(
            inArray(
              s.preciosBloque.bloqueId,
              bloquesOrigen.map((b) => b.id),
            ),
          )
      : [];

    // Se borra la carta actual (los precios de lista caen en cascada).
    await db.delete(s.bloquesPrecio).where(eq(s.bloquesPrecio.eventoId, eventoId));
    await db.delete(s.productos).where(eq(s.productos.eventoId, eventoId));

    const mapaProd = new Map<number, number>();
    for (const p of productosOrigen) {
      const [n] = await db
        .insert(s.productos)
        .values({ eventoId, nombre: p.nombre, categoria: p.categoria, precioBase: p.precioBase, orden: p.orden })
        .returning({ id: s.productos.id });
      mapaProd.set(p.id, n.id);
    }
    const mapaBloq = new Map<number, number>();
    for (const b of bloquesOrigen) {
      const [n] = await db
        .insert(s.bloquesPrecio)
        .values({
          eventoId,
          nombre: b.nombre,
          horaInicio: b.horaInicio,
          modo: b.modo,
          porcentaje: b.porcentaje,
          categoria: b.categoria,
        })
        .returning({ id: s.bloquesPrecio.id });
      mapaBloq.set(b.id, n.id);
    }
    const nuevaLista = listaOrigen
      .map((l) => ({ bloqueId: mapaBloq.get(l.bloqueId)!, productoId: mapaProd.get(l.productoId)!, precio: l.precio }))
      .filter((l) => l.bloqueId && l.productoId);
    if (nuevaLista.length) await db.insert(s.preciosBloque).values(nuevaLista);

    refrescar(eventoId);
    return `Carta copiada: ${productosOrigen.length} productos y ${bloquesOrigen.length} bloques de precio.`;
  });
}

/* ───────────── Bloques de precio ───────────── */

function leerBloque(fd: FormData) {
  const nombre = texto(fd.get("nombre"));
  if (!nombre) throw new Error("Escribe el nombre del bloque.");
  const horaInicio = leerHora(fd.get("horaInicio"));
  const modoTxt = texto(fd.get("modo"));
  const modo = (["base", "lista", "porcentaje"] as const).find((m) => m === modoTxt);
  if (!modo) throw new Error("Modo de precio inválido.");
  const porcentaje = modo === "porcentaje" ? aNumero(fd.get("porcentaje")) : 0;
  if (modo === "porcentaje" && porcentaje === 0) throw new Error("Indica el porcentaje de ajuste (p. ej. 20 o -10).");
  if (porcentaje <= -100) throw new Error("El descuento no puede ser del 100 % o más.");
  const categoria = modo === "porcentaje" ? textoOpcional(fd.get("categoria")) : null;
  return { nombre, horaInicio, modo, porcentaje, categoria };
}

export async function crearBloque(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_carta");
    const datos = leerBloque(fd);
    const db = await getDb();
    const [repetido] = await db
      .select({ id: s.bloquesPrecio.id })
      .from(s.bloquesPrecio)
      .where(and(eq(s.bloquesPrecio.eventoId, eventoId), eq(s.bloquesPrecio.horaInicio, datos.horaInicio)));
    if (repetido) throw new Error(`Ya hay un bloque que empieza a las ${datos.horaInicio}.`);
    await db.insert(s.bloquesPrecio).values({ ...datos, eventoId });
    refrescar(eventoId);
    return "Bloque de precio creado.";
  });
}

export async function editarBloque(
  eventoId: number,
  bloqueId: number,
  _prev: Resultado,
  fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_carta");
    const datos = leerBloque(fd);
    const db = await getDb();
    const [repetido] = await db
      .select({ id: s.bloquesPrecio.id })
      .from(s.bloquesPrecio)
      .where(
        and(
          eq(s.bloquesPrecio.eventoId, eventoId),
          eq(s.bloquesPrecio.horaInicio, datos.horaInicio),
          ne(s.bloquesPrecio.id, bloqueId),
        ),
      );
    if (repetido) throw new Error(`Ya hay otro bloque que empieza a las ${datos.horaInicio}.`);
    await db
      .update(s.bloquesPrecio)
      .set(datos)
      .where(and(eq(s.bloquesPrecio.id, bloqueId), eq(s.bloquesPrecio.eventoId, eventoId)));
    refrescar(eventoId);
    return "Bloque actualizado.";
  });
}

export async function eliminarBloque(
  eventoId: number,
  bloqueId: number,
  _prev: Resultado,
  _fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_carta");
    const db = await getDb();
    await db
      .delete(s.bloquesPrecio)
      .where(and(eq(s.bloquesPrecio.id, bloqueId), eq(s.bloquesPrecio.eventoId, eventoId)));
    refrescar(eventoId);
    return "Bloque eliminado.";
  });
}

/** Guarda las celdas editables de la matriz (campos p_<bloqueId>_<productoId>). Vacío = usa el precio base. */
export async function guardarPreciosLista(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_carta");
    const db = await getDb();
    const bloques = await db
      .select({ id: s.bloquesPrecio.id })
      .from(s.bloquesPrecio)
      .where(and(eq(s.bloquesPrecio.eventoId, eventoId), eq(s.bloquesPrecio.modo, "lista")));
    const productos = await db
      .select({ id: s.productos.id })
      .from(s.productos)
      .where(eq(s.productos.eventoId, eventoId));
    const bloquesOk = new Set(bloques.map((b) => b.id));
    const productosOk = new Set(productos.map((p) => p.id));

    let n = 0;
    for (const [clave, valor] of fd.entries()) {
      const m = /^p_(\d+)_(\d+)$/.exec(clave);
      if (!m) continue;
      const bloqueId = Number(m[1]);
      const productoId = Number(m[2]);
      if (!bloquesOk.has(bloqueId) || !productosOk.has(productoId)) continue;
      const precio = texto(valor) === "" ? 0 : aNumero(valor);
      if (precio <= 0) {
        await db
          .delete(s.preciosBloque)
          .where(and(eq(s.preciosBloque.bloqueId, bloqueId), eq(s.preciosBloque.productoId, productoId)));
      } else {
        await db
          .insert(s.preciosBloque)
          .values({ bloqueId, productoId, precio })
          .onConflictDoUpdate({ target: [s.preciosBloque.bloqueId, s.preciosBloque.productoId], set: { precio } });
        n++;
      }
    }
    refrescar(eventoId);
    return `Precios guardados (${n} con precio de lista).`;
  });
}

/** Jeny da la carta por lista: cierra su tarea y avisa a diseño (sin duplicar). */
export async function cartaLista(eventoId: number, _prev: Resultado, _fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirPermiso("gestionar_carta");
    const db = await getDb();
    const [hay] = await db
      .select({ id: s.productos.id })
      .from(s.productos)
      .where(eq(s.productos.eventoId, eventoId))
      .limit(1);
    if (!hay) throw new Error("Agrega al menos un producto antes de dar la carta por lista.");
    const ev = await obtenerEvento(eventoId);
    await cerrarTareas(eventoId, "semana_previa_jeny", u.id);
    const [existe] = await db
      .select({ id: s.tareas.id })
      .from(s.tareas)
      .where(and(eq(s.tareas.eventoId, eventoId), eq(s.tareas.clave, "semana_previa_valeria")))
      .limit(1);
    if (!existe)
      await crearTarea({
        eventoId,
        titulo: "Diseñar carta del evento",
        descripcion: "La carta con precios por horario ya está lista.",
        rol: "diseno",
        fechaLimite: restarDias(ev.fecha, 7),
        clave: "semana_previa_valeria",
        link: ruta(eventoId),
      });
    refrescar(eventoId);
    return "Carta marcada como lista. Diseño ya puede trabajarla.";
  });
}
