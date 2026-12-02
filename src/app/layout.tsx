import type { Metadata, Viewport } from "next";
import { Montserrat, Unbounded, Yellowtail } from "next/font/google";
import "./globals.css";

const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"] });
// Sustituto web de Brigiends / Akira Expanded (fuentes con licencia). Se reemplaza al tener los archivos.
const display = Unbounded({ variable: "--font-display-wide", subsets: ["latin"], weight: ["700", "800", "900"] });
const logo = Yellowtail({ variable: "--font-logo-script", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: { default: "Palmahía Eventos", template: "%s · Palmahía Eventos" },
  description: "Planeación, ejecución y cierre de eventos Palmahía",
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${montserrat.variable} ${display.variable} ${logo.variable} h-full antialiased`}>
      <body className="relative min-h-full font-sans">{children}</body>
    </html>
  );
}
