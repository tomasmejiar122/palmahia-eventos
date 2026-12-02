"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { ejecutar, type Resultado } from "@/lib/accion";
import { aNumero, texto, textoOpcional } from "@/lib/formato";
import { crearTarea } from "@/lib/tareas";
import { generarCodigo, guardarComprobante, reservarPrimeraLibre } from "./servidor";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Reserva pública desde el link (sin sesión). */
export async function crearReservaPublica(slug: string, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    // Campo trampa para bots: los humanos no lo ven
    if (texto(fd.get("sitio_web"))) throw new Error("No se pudo procesar la reserva.");

    const db = await getDb();
    const [ev] = await db.select().from(schema.eventos).where(eq(schema.eventos.slugReserva, slug));
    if (!ev) throw new Error("El evento no existe.");
    if (!ev.reservasAbiertas) throw new Error("Las reservas para este evento están cerradas.");

    const tipoId = aNumero(fd.get("tipoMesaId"));
    const [tipo] = await db
      .select()
      .from(schema.tiposMesa)
      .where(and(eq(schema.tiposMesa.id, tipoId), eq(schema.tiposMesa.eventoId, ev.id)));
    if (!tipo) throw new Error("Elige un tipo de mesa.");

    const nombre = texto(fd.get("nombre")).slice(0, 120);
    const telefono = texto(fd.get("telefono")).slice(0, 30);
    const email = textoOpcional(fd.get("email"))?.slice(0, 160) ?? null;
    const personas = aNumero(fd.get("personas"));

    if (nombre.length < 3) throw new Error("Escribe tu nombre completo.");
    const digitos = telefono.replace(/\D/g, "");
    if (digitos.length < 7 || digitos.length > 15) throw new Error("Escribe un número de WhatsApp válido.");
    if (email && !EMAIL.test(email)) throw new Error("El correo no es válido.");
    if (!Number.isInteger(personas) || personas < 1) throw new Error("Indica el número de personas.");
    if (personas > tipo.personas)
      throw new Error(`La mesa ${tipo.nombre} es para máximo ${tipo.personas} personas.`);

    const comprobanteUrl = await guardarComprobante(fd.get("comprobante"));
    const codigo = await generarCodigo();

    const reserva = await reservarPrimeraLibre(
      {
        eventoId: ev.id,
        codigo,
        nombre,
        telefono,
        email,
        personas,
        valor: tipo.valor,
        consumible: tipo.consumible,
        estado: comprobanteUrl ? "comprobante_recibido" : "pendiente_pago",
        canal: "link",
        comprobanteUrl,
      },
      tipo.id,
    );
    if (!reserva) throw new Error(`Las mesas ${tipo.nombre} están agotadas. Elige otro tipo de mesa.`);

    await crearTarea({
      eventoId: ev.id,
      titulo: `Verificar pago de reserva ${codigo}`,
      descripcion: `${nombre} · ${telefono} · ${personas} personas · ${comprobanteUrl ? "subió comprobante" : "sin comprobante aún"}.`,
      rol: "mercadeo",
      clave: `verificar_reserva_${reserva.id}`,
      link: `/eventos/${ev.id}/reservas?reserva=${reserva.id}`,
    });

    revalidatePath(`/eventos/${ev.id}`, "layout");
    revalidatePath(`/reservar/${slug}`);
    redirect(`/reservar/${slug}/${codigo}`);
  });
}

/** El cliente sube el comprobante después, desde la página de su reserva. */
export async function subirComprobantePublico(
  slug: string,
  codigo: string,
  _prev: Resultado,
  fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    const db = await getDb();
    const [ev] = await db.select().from(schema.eventos).where(eq(schema.eventos.slugReserva, slug));
    if (!ev) throw new Error("El evento no existe.");
    const [r] = await db
      .select()
      .from(schema.reservas)
      .where(and(eq(schema.reservas.codigo, codigo.toUpperCase()), eq(schema.reservas.eventoId, ev.id)));
    if (!r) throw new Error("La reserva no existe.");
    if (r.estado === "confirmada") throw new Error("Tu reserva ya está confirmada.");
    if (r.estado === "cancelada") throw new Error("Esta reserva fue cancelada. Escríbenos por WhatsApp.");

    const url = await guardarComprobante(fd.get("comprobante"));
    if (!url) throw new Error("Adjunta la imagen o el PDF del comprobante.");

    await db
      .update(schema.reservas)
      .set({ comprobanteUrl: url, estado: "comprobante_recibido" })
      .where(eq(schema.reservas.id, r.id));

    await crearTarea({
      eventoId: ev.id,
      titulo: `Verificar pago de reserva ${r.codigo}`,
      descripcion: `${r.nombre} · ${r.telefono} · ${r.personas} personas · subió comprobante.`,
      rol: "mercadeo",
      clave: `verificar_reserva_${r.id}`,
      link: `/eventos/${ev.id}/reservas?reserva=${r.id}`,
    });

    revalidatePath(`/eventos/${ev.id}`, "layout");
    revalidatePath(`/reservar/${slug}/${r.codigo}`);
    return "¡Comprobante recibido! Te confirmaremos la reserva pronto.";
  });
}
