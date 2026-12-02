import Link from "next/link";
import { requerirUsuario } from "@/lib/sesion";
import { puede, NOMBRE_ROL } from "@/lib/permisos";
import { contarMisTareas } from "@/lib/tareas";
import { Logo } from "@/components/logo";
import { Navegacion, type ItemNav } from "@/components/navegacion";
import { salir } from "../login/acciones";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await requerirUsuario();
  const items: ItemNav[] = [];

  if (u.rol === "mesero") {
    items.push({ href: "/pos", label: "PoS" });
  } else {
    items.push({ href: "/", label: "Inicio", badge: await contarMisTareas(u) });
    items.push({ href: "/eventos", label: "Eventos" });
    items.push({ href: "/parrilla", label: "Parrilla de contenido" });
    if (puede(u.rol, "aprobar_solicitud")) items.push({ href: "/aprobaciones", label: "Aprobaciones" });
    if (puede(u.rol, "usar_pos")) items.push({ href: "/pos", label: "PoS" });
    if (puede(u.rol, "administrar")) items.push({ href: "/admin", label: "Administración" });
  }

  return (
    <div className="relative z-10 flex min-h-screen flex-col md:flex-row">
      <aside className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-linea bg-negro/95 px-4 backdrop-blur md:h-screen md:w-64 md:flex-col md:items-stretch md:justify-start md:border-r md:border-b-0 md:px-4 md:py-6">
        <Link href={u.rol === "mesero" ? "/pos" : "/"} className="text-xl md:mb-8 md:text-center md:text-3xl">
          <Logo />
        </Link>
        <Navegacion items={items} />
        <div className="hidden md:mt-auto md:block">
          <div className="rounded-xl border border-linea p-3 text-sm">
            <p className="font-semibold">{u.nombre}</p>
            <p className="text-xs text-tenue">{NOMBRE_ROL[u.rol]}</p>
            <form action={salir} className="mt-2">
              <button className="text-xs font-semibold text-naranja hover:underline">Cerrar sesión</button>
            </form>
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-10">{children}</main>
      <form action={salir} className="px-4 pb-6 text-center md:hidden">
        <span className="text-xs text-tenue">{u.nombre} · </span>
        <button className="text-xs font-semibold text-naranja">Cerrar sesión</button>
      </form>
    </div>
  );
}
