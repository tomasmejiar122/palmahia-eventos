"use client";

export function BotonImprimir() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="no-imprimir rounded-full bg-[#e16510] px-5 py-2 text-sm font-bold text-white shadow hover:bg-[#f2741c]"
    >
      Imprimir / Guardar como PDF
    </button>
  );
}
