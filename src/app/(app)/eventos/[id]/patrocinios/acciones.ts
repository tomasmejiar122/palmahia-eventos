"use server";

import { and, desc, eq, isNotNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requerirPermiso } from "@/lib/sesion";
import { ejecutar, type Resultado } from "@/lib/accion";
import { aNumero, texto, textoOpcional } from "@/lib/formato";
import { guardarArchivo } from "@/lib/archivos";
import { cerrarTareas, crearTarea } from "@/lib/tareas";

type Formato = (typeof schema.formatoPropuestaEnum.enumValues)[number];
type EstadoPatrocinio = (typeof schema.estadoPatrocinioEnum.enumValues)[number];

const FORMATOS = schema.formatoPropuestaEnum.enumValues;
const ESTADOS = schema.estadoPatrocinioEnum.enumValues;

function revalidar(eventoId: number) {
  revalidatePath(`/eventos/${eventoId}`, "layout");
}

/** Trae el patrocinador y verifica que pertenezca al evento. */
async function patrocinadorDelEvento(eventoId: number, patrocinadorId: number) {
  const db = await getDb();
  const [p] = await db
    .select()
    .from(schema.patrocinadores)
    .where(and(eq(schema.patrocinadores.id, patrocinadorId), eq(schema.patrocinadores.eventoId, eventoId)));
  if (!p) throw new Error("Patrocinador no encontrado en este evento.");
  return p;
}

async function propuestaDelEvento(eventoId: number, propuestaId: number) {
  const db = await getDb();
  const [r] = await db
    .select({ propuesta: schema.propuestas, patrocinador: schema.patrocinadores })
    .from(schema.propuestas)
    .innerJoin(schema.patrocinadores, eq(schema.patrocinadores.id, schema.propuestas.patrocinadorId))
    .where(and(eq(schema.propuestas.id, propuestaId), eq(schema.patrocinadores.eventoId, eventoId)));
  if (!r) throw new Error("Propuesta no encontrada en este evento.");
  return r;
}

// ---------- Flyer ----------

export async function subirFlyer(
  eventoId: number,
  tipo: "inicial" | "final",
  _prev: Resultado,
  fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirPermiso("disenar");
    const url = await guardarArchivo(fd.get("archivo"), "flyers");
    if (!url) throw new Error("Selecciona el archivo del flyer.");
    const db = await getDb();
    if (tipo === "inicial") {
      await db.update(schema.eventos).set({ flyerUrl: url }).where(eq(schema.eventos.id, eventoId));
      await cerrarTareas(eventoId, "flyer_inicial", u.id);
    } else {
      await db.update(schema.eventos).set({ flyerFinalUrl: url }).where(eq(schema.eventos.id, eventoId));
      await cerrarTareas(eventoId, "flyer_final", u.id);
    }
    revalidar(eventoId);
    return tipo === "inicial" ? "Flyer inicial cargado." : "Flyer final cargado.";
  });
}

// ---------- Patrocinadores ----------

function leerPatrocinador(fd: FormData) {
  const nombre = texto(fd.get("nombre"));
  if (!nombre) throw new Error("Escribe el nombre del patrocinador.");
  const formato = String(fd.get("formato") ?? "impresion") as Formato;
  if (!FORMATOS.includes(formato)) throw new Error("Formato inválido.");
  return {
    nombre,
    contacto: textoOpcional(fd.get("contacto")),
    formato,
    notas: textoOpcional(fd.get("notas")),
  };
}

export async function crearPatrocinador(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_patrocinios");
    const datos = leerPatrocinador(fd);
    const db = await getDb();
    await db.insert(schema.patrocinadores).values({ ...datos, eventoId });
    revalidar(eventoId);
    return "Patrocinador agregado.";
  });
}

export async function editarPatrocinador(
  eventoId: number,
  patrocinadorId: number,
  _prev: Resultado,
  fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_patrocinios");
    const antes = await patrocinadorDelEvento(eventoId, patrocinadorId);
    const datos = leerPatrocinador(fd);
    const estado = String(fd.get("estado") ?? antes.estado) as EstadoPatrocinio;
    if (!ESTADOS.includes(estado)) throw new Error("Estado inválido.");
    if (estado === "aprobado" && antes.estado !== "aprobado")
      throw new Error("Para aprobar usa “Aprobar patrocinio” y registra lo aprobado.");
    const db = await getDb();
    await db
      .update(schema.patrocinadores)
      .set({
        ...datos,
        estado,
        // Si deja de estar aprobado, lo aprobado ya no suma
        ...(antes.estado === "aprobado" && estado !== "aprobado"
          ? { aprobadoDinero: 0, aprobadoProducto: 0, descripcionProducto: null }
          : {}),
      })
      .where(eq(schema.patrocinadores.id, patrocinadorId));
    revalidar(eventoId);
    return "Patrocinador actualizado.";
  });
}

export async function eliminarPatrocinador(
  eventoId: number,
  patrocinadorId: number,
  _prev: Resultado,
  _fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_patrocinios");
    await patrocinadorDelEvento(eventoId, patrocinadorId);
    const db = await getDb();
    await db.delete(schema.patrocinadores).where(eq(schema.patrocinadores.id, patrocinadorId));
    revalidar(eventoId);
    return "Patrocinador eliminado.";
  });
}

// ---------- Propuestas ----------

export async function crearPropuesta(
  eventoId: number,
  patrocinadorId: number,
  _prev: Resultado,
  fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_patrocinios");
    const p = await patrocinadorDelEvento(eventoId, patrocinadorId);
    const valorSolicitado = aNumero(fd.get("valorSolicitado"));
    if (valorSolicitado <= 0) throw new Error("Escribe el valor solicitado.");
    const archivoUrl = await guardarArchivo(fd.get("archivo"), "propuestas");
    const db = await getDb();
    const [ultima] = await db
      .select({ version: schema.propuestas.version })
      .from(schema.propuestas)
      .where(eq(schema.propuestas.patrocinadorId, patrocinadorId))
      .orderBy(desc(schema.propuestas.version))
      .limit(1);
    const version = (ultima?.version ?? 0) + 1;
    await db.insert(schema.propuestas).values({
      patrocinadorId,
      version,
      valorSolicitado,
      archivoUrl,
      notas: textoOpcional(fd.get("notas")),
    });
    // Una contrapropuesta sobre una ya enviada significa que estamos negociando
    if (version > 1 && p.estado === "enviada") {
      await db
        .update(schema.patrocinadores)
        .set({ estado: "negociacion" })
        .where(eq(schema.patrocinadores.id, patrocinadorId));
    }
    revalidar(eventoId);
    return `Propuesta v${version} creada.`;
  });
}

export async function marcarEnviada(
  eventoId: number,
  propuestaId: number,
  _prev: Resultado,
  _fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_patrocinios");
    const { propuesta, patrocinador } = await propuestaDelEvento(eventoId, propuestaId);
    if (propuesta.enviadaEn) throw new Error("Esta propuesta ya estaba marcada como enviada.");
    const db = await getDb();
    const previas = await db
      .select({ id: schema.propuestas.id })
      .from(schema.propuestas)
      .where(and(eq(schema.propuestas.patrocinadorId, patrocinador.id), isNotNull(schema.propuestas.enviadaEn)));
    await db.update(schema.propuestas).set({ enviadaEn: new Date() }).where(eq(schema.propuestas.id, propuestaId));
    if (patrocinador.estado === "por_enviar") {
      await db
        .update(schema.patrocinadores)
        .set({ estado: previas.length === 0 ? "enviada" : "negociacion" })
        .where(eq(schema.patrocinadores.id, patrocinador.id));
    }
    revalidar(eventoId);
    return "Propuesta marcada como enviada.";
  });
}

export async function eliminarPropuesta(
  eventoId: number,
  propuestaId: number,
  _prev: Resultado,
  _fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_patrocinios");
    await propuestaDelEvento(eventoId, propuestaId);
    const db = await getDb();
    await db.delete(schema.propuestas).where(eq(schema.propuestas.id, propuestaId));
    revalidar(eventoId);
    return "Propuesta eliminada.";
  });
}

// ---------- Aprobación ----------

export async function aprobarPatrocinio(
  eventoId: number,
  patrocinadorId: number,
  _prev: Resultado,
  fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_patrocinios");
    const p = await patrocinadorDelEvento(eventoId, patrocinadorId);
    const aprobadoDinero = Math.max(0, aNumero(fd.get("aprobadoDinero")));
    const aprobadoProducto = Math.max(0, aNumero(fd.get("aprobadoProducto")));
    const descripcionProducto = textoOpcional(fd.get("descripcionProducto"));
    if (aprobadoDinero + aprobadoProducto <= 0)
      throw new Error("Registra el dinero aprobado y/o el valor del producto donado.");
    if (aprobadoProducto > 0 && !descripcionProducto)
      throw new Error("Describe el producto donado (p. ej. “4 cajas de cerveza”).");
    const db = await getDb();
    await db
      .update(schema.patrocinadores)
      .set({ estado: "aprobado", aprobadoDinero, aprobadoProducto, descripcionProducto })
      .where(eq(schema.patrocinadores.id, patrocinadorId));
    await crearTarea({
      eventoId,
      titulo: `Hacer flyer final (patrocinio aprobado: ${p.nombre})`,
      rol: "diseno",
      clave: "flyer_final",
      link: `/eventos/${eventoId}/patrocinios`,
    });
    revalidar(eventoId);
    return "Patrocinio aprobado. Se creó la tarea del flyer final para Diseño.";
  });
}

export async function rechazarPatrocinio(
  eventoId: number,
  patrocinadorId: number,
  _prev: Resultado,
  _fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_patrocinios");
    await patrocinadorDelEvento(eventoId, patrocinadorId);
    const db = await getDb();
    await db
      .update(schema.patrocinadores)
      .set({ estado: "rechazado", aprobadoDinero: 0, aprobadoProducto: 0, descripcionProducto: null })
      .where(eq(schema.patrocinadores.id, patrocinadorId));
    revalidar(eventoId);
    return "Patrocinio marcado como rechazado.";
  });
}
