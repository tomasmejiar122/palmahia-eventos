import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { puede, type Accion, type Rol } from "./permisos";

const COOKIE = "palmahia_sesion";
const DURACION_DIAS = 14;

function secreto() {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("Falta SESSION_SECRET");
  return new TextEncoder().encode(s);
}

export type Usuario = { id: number; nombre: string; rol: Rol };

export async function crearSesion(usuarioId: number) {
  const token = await new SignJWT({ uid: usuarioId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${DURACION_DIAS}d`)
    .sign(secreto());
  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DURACION_DIAS * 24 * 60 * 60,
  });
}

export async function cerrarSesion() {
  const store = await cookies();
  store.delete(COOKIE);
}

/** Usuario actual o null. Verifica contra la base que siga activo. */
export async function usuarioActual(): Promise<Usuario | null> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secreto());
    const uid = Number(payload.uid);
    const db = await getDb();
    const [u] = await db
      .select({
        id: schema.usuarios.id,
        nombre: schema.usuarios.nombre,
        rol: schema.usuarios.rol,
        activo: schema.usuarios.activo,
      })
      .from(schema.usuarios)
      .where(eq(schema.usuarios.id, uid));
    if (!u || !u.activo) return null;
    return { id: u.id, nombre: u.nombre, rol: u.rol };
  } catch {
    return null;
  }
}

export async function requerirUsuario(): Promise<Usuario> {
  const u = await usuarioActual();
  if (!u) redirect("/login");
  return u;
}

/** Para Server Actions y páginas: exige un permiso o lanza error. */
export async function requerirPermiso(accion: Accion): Promise<Usuario> {
  const u = await requerirUsuario();
  if (!puede(u.rol, accion)) throw new Error("No tienes permiso para esta acción.");
  return u;
}

export async function requerirAlguno(...acciones: Accion[]): Promise<Usuario> {
  const u = await requerirUsuario();
  if (!acciones.some((a) => puede(u.rol, a))) throw new Error("No tienes permiso para esta acción.");
  return u;
}
