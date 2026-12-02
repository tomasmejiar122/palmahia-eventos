import Link from "next/link";
import { esImagen } from "@/lib/archivos-cliente";

export function Encabezado({
  titulo,
  sub,
  children,
}: {
  titulo: string;
  sub?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="titulo text-2xl md:text-3xl">{titulo}</h1>
        {sub && <p className="mt-2 text-sm text-tenue">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function Kpi({
  label,
  valor,
  nota,
  tono = "normal",
}: {
  label: string;
  valor: React.ReactNode;
  nota?: React.ReactNode;
  tono?: "normal" | "bien" | "mal" | "acento";
}) {
  const color =
    tono === "bien" ? "text-exito" : tono === "mal" ? "text-red-400" : tono === "acento" ? "text-naranja" : "text-white";
  return (
    <div className="tarjeta">
      <p className="etiqueta">{label}</p>
      <p className={`text-2xl font-extrabold ${color}`}>{valor}</p>
      {nota && <div className="mt-1 text-xs text-tenue">{nota}</div>}
    </div>
  );
}

export function Chip({ children, clase = "bg-grafito text-neutral-200" }: { children: React.ReactNode; clase?: string }) {
  return <span className={`chip ${clase}`}>{children}</span>;
}

export function Vacio({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-linea p-6 text-center text-sm text-tenue">{children}</p>;
}

export function Seccion({
  titulo,
  children,
  accion,
  className = "",
}: {
  titulo: string;
  children: React.ReactNode;
  accion?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`tarjeta ${className}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="titulo text-sm">{titulo}</h2>
        {accion}
      </div>
      {children}
    </section>
  );
}

export function Archivo({ url, label = "Ver archivo" }: { url: string | null | undefined; label?: string }) {
  if (!url) return <span className="text-xs text-tenue">—</span>;
  if (esImagen(url))
    return (
      <a href={url} target="_blank" rel="noreferrer" className="inline-block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="" className="h-14 w-14 rounded-lg border border-linea object-cover" />
      </a>
    );
  return (
    <a href={url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-naranja hover:underline">
      {label}
    </a>
  );
}

export function Barra({ valor, max, alerta = true }: { valor: number; max: number; alerta?: boolean }) {
  const pct = max > 0 ? Math.min(100, (valor / max) * 100) : valor > 0 ? 100 : 0;
  const pasado = alerta && max > 0 && valor > max;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-grafito">
      <div className={`h-full rounded-full ${pasado ? "bg-red-500" : "degradado"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function LinkBoton({ href, children, sec = false }: { href: string; children: React.ReactNode; sec?: boolean }) {
  return (
    <Link href={href} className={sec ? "boton-sec" : "boton"}>
      {children}
    </Link>
  );
}
