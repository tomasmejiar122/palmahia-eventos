"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requerirPermiso } from "@/lib/sesion";
import { ejecutar, type Resultado } from "@/lib/accion";
import { texto } from "@/lib/formato";
import { NOMBRE_ROL, type Rol } from "@/lib/permisos";

const ROLES = Object.keys(NOMBRE_ROL) as Rol[];

function validarPin(pin: string) {
  if (!/^\d{4,6}$/.test(pin)) throw new Error("El PIN debe tener entre 4 y 6 dígitos.");
}

export async function crearUsuario(_prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("administrar");
    const nombre = texto(fd.get("nombre"));
    const cedula = texto(fd.get("cedula")).replace(/\D/g, "");
    const rol = String(fd.get("rol")) as Rol;
    const pin = texto(fd.get("pin"));
    if (!nombre || !cedula) throw new Error("Nombre y cédula son obligatorios.");
    if (!ROLES.includes(rol)) throw new Error("Rol inválido.");
    validarPin(pin);
    const db = await getDb();
    const [existe] = await db.select({ id: schema.usuarios.id }).from(schema.usuarios).where(eq(schema.usuarios.cedula, cedula));
    if (existe) throw new Error("Ya existe un usuario con esa cédula.");
    await db.insert(schema.usuarios).values({ nombre, cedula, rol, pinHash: await bcrypt.hash(pin, 10) });
    revalidatePath("/admin");
    return `Usuario creado. Entrega a ${nombre} su PIN de forma privada.`;
  });
}

export async function actualizarUsuario(usuarioId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    const yo = await requerirPermiso("administrar");
    const rol = String(fd.get("rol")) as Rol;
    const activo = fd.get("activo") === "on";
    const pin = texto(fd.get("pin"));
    if (!ROLES.includes(rol)) throw new Error("Rol inválido.");
    if (usuarioId === yo.id && (!activo || rol !== "admin")) throw new Error("No puedes quitarte el rol de admin ni desactivarte.");
    const cambios: Partial<typeof schema.usuarios.$inferInsert> = { rol, activo, nombre: texto(fd.get("nombre")) || undefined };
    if (pin) {
      validarPin(pin);
      cambios.pinHash = await bcrypt.hash(pin, 10);
    }
    const db = await getDb();
    await db.update(schema.usuarios).set(cambios).where(eq(schema.usuarios.id, usuarioId));
    revalidatePath("/admin");
    return pin ? "Usuario actualizado y PIN cambiado." : "Usuario actualizado.";
  });
}

export async function crearRubro(_prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("administrar");
    const nombre = texto(fd.get("nombre"));
    const tipo = fd.get("tipo") === "fijo" ? "fijo" : "variable";
    if (!nombre) throw new Error("Escribe el nombre del rubro.");
    const db = await getDb();
    await db.insert(schema.rubros).values({ nombre, tipo, orden: tipo === "fijo" ? 50 : 150 });
    revalidatePath("/admin");
    return "Rubro creado.";
  });
}

export async function actualizarRubro(rubroId: number, _prev: Resultado, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    await requerirPermiso("administrar");
    const nombre = texto(fd.get("nombre"));
    if (!nombre) throw new Error("El nombre no puede quedar vacío.");
    const db = await getDb();
    await db
      .update(schema.rubros)
      .set({ nombre, tipo: fd.get("tipo") === "fijo" ? "fijo" : "variable", activo: fd.get("activo") === "on" })
      .where(eq(schema.rubros.id, rubroId));
    revalidatePath("/admin");
    return "Rubro actualizado.";
  });
}
