"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/db";
import { cerrarSesion, crearSesion } from "@/lib/sesion";
import type { Resultado } from "@/lib/accion";

// Freno básico a la fuerza bruta: 5 intentos fallidos por cédula bloquean 10 minutos (por instancia del servidor)
const fallos = new Map<string, { n: number; hasta: number }>();
const MAX_FALLOS = 5;
const BLOQUEO_MS = 10 * 60 * 1000;

export async function ingresar(_prev: Resultado, fd: FormData): Promise<Resultado> {
  const cedula = String(fd.get("cedula") ?? "").replace(/\D/g, "");
  const pin = String(fd.get("pin") ?? "").trim();
  if (!cedula || !pin) return { error: "Escribe tu cédula y tu PIN." };

  const f = fallos.get(cedula);
  if (f && f.n >= MAX_FALLOS && f.hasta > Date.now())
    return { error: "Demasiados intentos. Espera 10 minutos o pide a Valentina que restablezca tu PIN." };

  const db = await getDb();
  const [u] = await db.select().from(schema.usuarios).where(eq(schema.usuarios.cedula, cedula));
  const valido = u && u.activo && (await bcrypt.compare(pin, u.pinHash));
  if (!valido) {
    const n = f && f.hasta > Date.now() ? f.n + 1 : 1;
    fallos.set(cedula, { n, hasta: Date.now() + BLOQUEO_MS });
    return { error: "Cédula o PIN incorrectos." };
  }
  fallos.delete(cedula);

  await crearSesion(u.id);
  redirect(u.rol === "mesero" ? "/pos" : "/");
}

export async function salir() {
  await cerrarSesion();
  redirect("/login");
}
