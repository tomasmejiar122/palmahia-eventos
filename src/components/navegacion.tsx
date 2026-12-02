"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export type ItemNav = { href: string; label: string; badge?: number };

export function Navegacion({ items }: { items: ItemNav[] }) {
  const path = usePathname();
  const [abierto, setAbierto] = useState(false);
  const activo = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  const lista = (
    <ul className="space-y-1">
      {items.map((it) => (
        <li key={it.href}>
          <Link
            href={it.href}
            onClick={() => setAbierto(false)}
            className={`flex items-center justify-between rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              activo(it.href) ? "degradado text-white" : "text-neutral-300 hover:bg-grafito hover:text-white"
            }`}
          >
            {it.label}
            {!!it.badge && (
              <span className="rounded-full bg-white px-2 text-xs font-bold text-carmesi">{it.badge}</span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <nav className="hidden md:block">{lista}</nav>
      <button
        type="button"
        className="boton-mini md:hidden"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
      >
        {abierto ? "Cerrar" : "Menú"}
      </button>
      {abierto && (
        <nav className="fixed inset-x-0 top-16 z-40 border-b border-linea bg-negro p-4 md:hidden">{lista}</nav>
      )}
    </>
  );
}
