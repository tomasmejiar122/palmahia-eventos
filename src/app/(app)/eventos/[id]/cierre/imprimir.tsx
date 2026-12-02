"use client";

export function BotonImprimir() {
  return (
    <button type="button" className="boton-sec no-imprimir" onClick={() => window.print()}>
      Imprimir informe
    </button>
  );
}
