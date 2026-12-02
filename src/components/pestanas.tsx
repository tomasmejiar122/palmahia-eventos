"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Pestanas({ base, items }: { base: string; items: { slug: string; label: string }[] }) {
  const path = usePathname();
  return (
    <div className="-mx-4 mb-8 overflow-x-auto border-b border-linea px-4 md:mx-0 md:px-0">
      <nav className="flex min-w-max gap-1">
        {items.map((it) => {
          const href = it.slug ? `${base}/${it.slug}` : base;
          const activo = it.slug ? path.startsWith(href) : path === base;
          return (
            <Link
              key={it.slug}
              href={href}
              className={`border-b-2 px-3 py-2.5 text-sm font-semibold transition ${
                activo ? "border-naranja text-white" : "border-transparent text-tenue hover:text-white"
              }`}
            >
              {it.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
