"use server";

import { and, asc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requerirPermiso } from "@/lib/sesion";
import { ejecutar, type Resultado } from "@/lib/accion";
import { aNumero, texto, textoOpcional } from "@/lib/formato";
import { cerrarTareas } from "@/lib/tareas";
import { obtenerEvento } from "@/lib/evento";
import { generarCodigo, guardarComprobante, insertarEnMesa, mesaLibre, mesasOcupadas } from "@/app/reservar/servidor";

async function revalidar(eventoId: number) {
  revalidatePath(`/eventos/${eventoId}`, "layout");
  const ev = await obtenerEvento(eventoId);
  revalidatePath(`/reservar/${ev.slugReserva}`, "layout");
}

/** Número al final de la etiqueta ("VIP 3" → 3) */
function numeroEtiqueta(etiqueta: string): number | null {
  const m = etiqueta.match(/(\d+)\s*$/);
  return m ? Number(m[1]) : null;
}

// ───────────────────────── Tipos de mesa ─────────────────────────

export async function guardarTipoMesa(
  eventoId: number,
  tipoId: number | null,
  _prev: Resultado,
  fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_reservas");
    const db = await getDb();
    await obtenerEvento(eventoId);

    const nombre = texto(fd.get("nombre")).slice(0, 40);
    const cantidad = aNumero(fd.get("cantidad"));
    const valor = aNumero(fd.get("valor"));
    const consumible = aNumero(fd.get("consumible"));
    const personas = aNumero(fd.get("personas"));
    if (!nombre) throw new Error("Escribe el nombre del tipo de mesa.");
    if (cantidad < 0 || cantidad > 500) throw new Error("La cantidad debe estar entre 0 y 500.");
    if (personas < 1) throw new Error("Indica cuántas personas caben por mesa.");
    if (valor < 0 || consumible < 0) throw new Error("Los valores no pueden ser negativos.");

    const datos = { nombre, cantidad, valor, consumible, personas };
    let id = tipoId;
    if (id) {
      const [t] = await db
        .select()
        .from(schema.tiposMesa)
        .where(and(eq(schema.tiposMesa.id, id), eq(schema.tiposMesa.eventoId, eventoId)));
      if (!t) throw new Error("Tipo de mesa no encontrado.");
    }

    // Mesas actuales y qué hay que quitar (antes de escribir nada)
    const actuales = id
      ? await db
          .select()
          .from(schema.mesas)
          .where(eq(schema.mesas.tipoMesaId, id))
          .orderBy(asc(schema.mesas.id))
      : [];
    const ocupadas = await mesasOcupadas(eventoId);
    let quitar: number[] = [];
    if (actuales.length > cantidad) {
      const sobran = actuales.length - cantidad;
      const libres = actuales
        .filter((m) => !ocupadas.has(m.id))
        .sort((a, b) => (numeroEtiqueta(b.etiqueta) ?? b.id) - (numeroEtiqueta(a.etiqueta) ?? a.id));
      if (libres.length < sobran) {
        const conReserva = actuales.length - libres.length;
        throw new Error(
          `No se puede bajar a ${cantidad} mesas: ${conReserva} mesa${conReserva === 1 ? "" : "s"} de este tipo tiene${
            conReserva === 1 ? "" : "n"
          } reservas activas. Cancela o cambia esas reservas primero.`,
        );
      }
      quitar = libres.slice(0, sobran).map((m) => m.id);
    }

    if (id) {
      await db.update(schema.tiposMesa).set(datos).where(eq(schema.tiposMesa.id, id));
    } else {
      const [nuevo] = await db
        .insert(schema.tiposMesa)
        .values({ ...datos, eventoId })
        .returning({ id: schema.tiposMesa.id });
      id = nuevo.id;
    }

    if (quitar.length) await db.delete(schema.mesas).where(inArray(schema.mesas.id, quitar));

    // Reetiquetar las que quedan conservando su número; completar las faltantes con los números libres
    const quedan = actuales.filter((m) => !quitar.includes(m.id));
    const usados = new Set<number>();
    const sinNumero: typeof quedan = [];
    for (const m of quedan) {
      const n = numeroEtiqueta(m.etiqueta);
      if (n != null && !usados.has(n)) usados.add(n);
      else sinNumero.push(m);
    }
    let siguiente = 1;
    const proximoLibre = () => {
      while (usados.has(siguiente)) siguiente++;
      usados.add(siguiente);
      return siguiente;
    };
    for (const m of quedan) {
      const n = sinNumero.includes(m) ? proximoLibre() : numeroEtiqueta(m.etiqueta)!;
      const etiqueta = `${nombre} ${n}`;
      if (etiqueta !== m.etiqueta) await db.update(schema.mesas).set({ etiqueta }).where(eq(schema.mesas.id, m.id));
    }
    const faltan = cantidad - quedan.length;
    if (faltan > 0) {
      const nuevas = Array.from({ length: faltan }, () => ({
        eventoId,
        tipoMesaId: id!,
        etiqueta: `${nombre} ${proximoLibre()}`,
      }));
      await db.insert(schema.mesas).values(nuevas);
    }

    await revalidar(eventoId);
    return tipoId ? `Tipo ${nombre} actualizado.` : `Tipo ${nombre} creado con ${cantidad} mesas.`;
  });
}

export async function eliminarTipoMesa(eventoId: number, tipoId: number, _prev: Resultado, _fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_reservas");
    const db = await getDb();
    const [t] = await db
      .select()
      .from(schema.tiposMesa)
      .where(and(eq(schema.tiposMesa.id, tipoId), eq(schema.tiposMesa.eventoId, eventoId)));
    if (!t) throw new Error("Tipo de mesa no encontrado.");
    const mesas = await db.select({ id: schema.mesas.id }).from(schema.mesas).where(eq(schema.mesas.tipoMesaId, tipoId));
    const ocupadas = await mesasOcupadas(eventoId);
    const n = mesas.filter((m) => ocupadas.has(m.id)).length;
    if (n > 0) throw new Error(`No se puede eliminar ${t.nombre}: ${n} mesa(s) tienen reservas activas.`);
    await db.delete(schema.tiposMesa).where(eq(schema.tiposMesa.id, tipoId));
    await revalidar(eventoId);
    return `Tipo ${t.nombre} eliminado.`;
  });
}

// ───────────────────────── Configuración del link ─────────────────────────

export async function guardarConfigReservas(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_reservas");
    const db = await getDb();
    const whatsapp = textoOpcional(fd.get("whatsappReservas"));
    if (whatsapp && whatsapp.replace(/\D/g, "").length < 7) throw new Error("El número de WhatsApp no es válido.");
    await db
      .update(schema.eventos)
      .set({
        instruccionesPago: textoOpcional(fd.get("instruccionesPago")),
        whatsappReservas: whatsapp,
      })
      .where(eq(schema.eventos.id, eventoId));
    await revalidar(eventoId);
    return "Configuración guardada.";
  });
}

export async function cambiarReservasAbiertas(
  eventoId: number,
  abrir: boolean,
  _prev: Resultado,
  _fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirPermiso("gestionar_reservas");
    const db = await getDb();
    if (abrir) {
      const [mesa] = await db
        .select({ id: schema.mesas.id })
        .from(schema.mesas)
        .where(eq(schema.mesas.eventoId, eventoId))
        .limit(1);
      if (!mesa) throw new Error("Crea al menos un tipo de mesa antes de abrir las reservas.");
    }
    await db.update(schema.eventos).set({ reservasAbiertas: abrir }).where(eq(schema.eventos.id, eventoId));
    if (abrir) await cerrarTareas(eventoId, "reservas", u.id);
    await revalidar(eventoId);
    return abrir ? "Reservas abiertas: el link ya recibe reservas." : "Reservas cerradas.";
  });
}

// ───────────────────────── Reservas ─────────────────────────

async function reservaDelEvento(eventoId: number, reservaId: number) {
  const db = await getDb();
  const [r] = await db
    .select()
    .from(schema.reservas)
    .where(and(eq(schema.reservas.id, reservaId), eq(schema.reservas.eventoId, eventoId)));
  if (!r) throw new Error("Reserva no encontrada.");
  return r;
}

export async function cambiarEstadoReserva(
  eventoId: number,
  reservaId: number,
  estado: "confirmada" | "cancelada" | "pendiente_pago",
  _prev: Resultado,
  _fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirPermiso("gestionar_reservas");
    const db = await getDb();
    const r = await reservaDelEvento(eventoId, reservaId);
    if (r.estado === estado) return "Sin cambios.";

    let nuevoEstado: typeof r.estado = estado;
    if (r.estado === "cancelada") {
      // Reactivar: la mesa debe seguir libre
      if (r.mesaId && !(await mesaLibre(eventoId, r.mesaId, r.id)))
        throw new Error("La mesa de esta reserva ya fue tomada por otra. Cámbiale la mesa antes de reactivarla.");
    }
    if (estado === "pendiente_pago" && r.comprobanteUrl) nuevoEstado = "comprobante_recibido";
    await db.update(schema.reservas).set({ estado: nuevoEstado }).where(eq(schema.reservas.id, r.id));
    if (estado === "confirmada" || estado === "cancelada") await cerrarTareas(eventoId, `verificar_reserva_${r.id}`, u.id);
    await revalidar(eventoId);
    return estado === "confirmada"
      ? `Reserva ${r.codigo} confirmada.`
      : estado === "cancelada"
        ? `Reserva ${r.codigo} cancelada. La mesa quedó libre.`
        : `Reserva ${r.codigo} reactivada.`;
  });
}

export async function marcarIngreso(eventoId: number, reservaId: number, _prev: Resultado, _fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_reservas");
    const db = await getDb();
    const r = await reservaDelEvento(eventoId, reservaId);
    if (r.estado === "cancelada") throw new Error("La reserva está cancelada.");
    await db.update(schema.reservas).set({ ingreso: !r.ingreso }).where(eq(schema.reservas.id, r.id));
    await revalidar(eventoId);
    return r.ingreso ? "Ingreso desmarcado." : `${r.nombre} ingresó.`;
  });
}

export async function cambiarMesa(eventoId: number, reservaId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_reservas");
    const db = await getDb();
    const r = await reservaDelEvento(eventoId, reservaId);
    const mesaId = aNumero(fd.get("mesaId"));
    if (mesaId === r.mesaId) return "Sin cambios.";
    const [mesa] = await db
      .select({ id: schema.mesas.id, etiqueta: schema.mesas.etiqueta, tipo: schema.tiposMesa })
      .from(schema.mesas)
      .innerJoin(schema.tiposMesa, eq(schema.tiposMesa.id, schema.mesas.tipoMesaId))
      .where(and(eq(schema.mesas.id, mesaId), eq(schema.mesas.eventoId, eventoId)));
    if (!mesa) throw new Error("Elige una mesa.");
    if (r.estado !== "cancelada" && !(await mesaLibre(eventoId, mesa.id, r.id)))
      throw new Error(`La mesa ${mesa.etiqueta} ya está ocupada.`);
    if (r.personas > mesa.tipo.personas)
      throw new Error(`La mesa ${mesa.etiqueta} es para máximo ${mesa.tipo.personas} personas.`);

    // Si cambia de tipo, el valor y el consumible pasan a los del nuevo tipo
    let tipoAnterior: number | null = null;
    if (r.mesaId) {
      const [m] = await db.select({ t: schema.mesas.tipoMesaId }).from(schema.mesas).where(eq(schema.mesas.id, r.mesaId));
      tipoAnterior = m?.t ?? null;
    }
    const cambiaTipo = tipoAnterior !== mesa.tipo.id;
    await db
      .update(schema.reservas)
      .set({
        mesaId: mesa.id,
        ...(cambiaTipo ? { valor: mesa.tipo.valor, consumible: mesa.tipo.consumible } : {}),
      })
      .where(eq(schema.reservas.id, r.id));
    await revalidar(eventoId);
    return cambiaTipo
      ? `Reserva movida a ${mesa.etiqueta}. Valor y consumible actualizados al tipo ${mesa.tipo.nombre}.`
      : `Reserva movida a ${mesa.etiqueta}.`;
  });
}

export async function subirComprobanteInterno(
  eventoId: number,
  reservaId: number,
  _prev: Resultado,
  fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_reservas");
    const db = await getDb();
    const r = await reservaDelEvento(eventoId, reservaId);
    const url = await guardarComprobante(fd.get("comprobante"));
    if (!url) throw new Error("Adjunta la imagen o el PDF del comprobante.");
    await db
      .update(schema.reservas)
      .set({ comprobanteUrl: url, estado: r.estado === "pendiente_pago" ? "comprobante_recibido" : r.estado })
      .where(eq(schema.reservas.id, r.id));
    await revalidar(eventoId);
    return "Comprobante guardado.";
  });
}

export async function guardarNotasReserva(
  eventoId: number,
  reservaId: number,
  _prev: Resultado,
  fd: FormData,
): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("gestionar_reservas");
    const db = await getDb();
    const r = await reservaDelEvento(eventoId, reservaId);
    const personas = aNumero(fd.get("personas"));
    if (personas < 1) throw new Error("Indica el número de personas.");
    if (r.mesaId) {
      const [t] = await db
        .select({ personas: schema.tiposMesa.personas })
        .from(schema.mesas)
        .innerJoin(schema.tiposMesa, eq(schema.tiposMesa.id, schema.mesas.tipoMesaId))
        .where(eq(schema.mesas.id, r.mesaId));
      if (t && personas > t.personas) throw new Error(`La mesa es para máximo ${t.personas} personas.`);
    }
    await db
      .update(schema.reservas)
      .set({ personas, notas: textoOpcional(fd.get("notas")) })
      .where(eq(schema.reservas.id, r.id));
    await revalidar(eventoId);
    return "Reserva actualizada.";
  });
}

/** Reserva manual (WhatsApp): Jessica elige la mesa libre. */
export async function crearReservaManual(eventoId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await requerirPermiso("gestionar_reservas");
    const db = await getDb();
    await obtenerEvento(eventoId);

    const nombre = texto(fd.get("nombre")).slice(0, 120);
    const telefono = texto(fd.get("telefono")).slice(0, 30);
    const email = textoOpcional(fd.get("email"));
    const personas = aNumero(fd.get("personas"));
    const mesaId = aNumero(fd.get("mesaId"));
    const confirmar = fd.get("confirmar") === "si";
    if (!nombre) throw new Error("Escribe el nombre del cliente.");
    if (telefono.replace(/\D/g, "").length < 7) throw new Error("Escribe un teléfono válido.");
    if (personas < 1) throw new Error("Indica el número de personas.");

    const [mesa] = await db
      .select({ id: schema.mesas.id, etiqueta: schema.mesas.etiqueta, tipo: schema.tiposMesa })
      .from(schema.mesas)
      .innerJoin(schema.tiposMesa, eq(schema.tiposMesa.id, schema.mesas.tipoMesaId))
      .where(and(eq(schema.mesas.id, mesaId), eq(schema.mesas.eventoId, eventoId)));
    if (!mesa) throw new Error("Elige una mesa libre.");
    if (personas > mesa.tipo.personas)
      throw new Error(`La mesa ${mesa.etiqueta} es para máximo ${mesa.tipo.personas} personas.`);

    const comprobanteUrl = await guardarComprobante(fd.get("comprobante"));
    const codigo = await generarCodigo();
    const r = await insertarEnMesa(
      {
        eventoId,
        codigo,
        nombre,
        telefono,
        email,
        personas,
        valor: mesa.tipo.valor,
        consumible: mesa.tipo.consumible,
        estado: confirmar ? "confirmada" : comprobanteUrl ? "comprobante_recibido" : "pendiente_pago",
        canal: "whatsapp",
        comprobanteUrl,
        notas: textoOpcional(fd.get("notas")),
        creadoPor: u.id,
      },
      mesa.id,
    );
    if (!r) throw new Error(`La mesa ${mesa.etiqueta} ya está ocupada. Elige otra.`);
    await revalidar(eventoId);
    return `Reserva ${codigo} creada en ${mesa.etiqueta}.`;
  });
}
