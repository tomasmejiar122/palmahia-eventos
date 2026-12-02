import { Logo } from "@/components/logo";

export default function ReservarLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative z-10 min-h-screen overflow-hidden px-4 pb-16">
      <div className="pointer-events-none fixed inset-x-0 bottom-0 h-[45vh] bg-gradient-to-t from-naranja via-carmesi/60 to-transparent opacity-70" />
      <div className="pointer-events-none absolute -top-32 -right-32 h-80 w-80 rounded-full bg-carmesi/40 blur-3xl" />
      <div className="relative mx-auto w-full max-w-xl">
        <div className="pt-10 pb-8 text-center">
          <Logo sub="RECORDS" className="text-4xl" />
        </div>
        {children}
        <p className="mt-10 text-center text-xs text-white/60">Palmahía · Reservas de mesa</p>
      </div>
    </main>
  );
}
