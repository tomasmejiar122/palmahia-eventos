import { Logo } from "@/components/logo";
import { FormAccion, Enviar } from "@/components/form-accion";
import { ingresar } from "./acciones";

export const metadata = { title: "Ingresar" };

export default function LoginPage() {
  return (
    <main className="relative z-10 flex min-h-screen flex-col items-center justify-center overflow-hidden px-6">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[45vh] bg-gradient-to-t from-naranja via-carmesi/70 to-transparent opacity-80" />
      <div className="relative w-full max-w-sm">
        <div className="mb-10 text-center">
          <Logo className="text-4xl" />
        </div>
        <h1 className="titulo mb-6 text-center text-xl">Ingresar</h1>
        <FormAccion action={ingresar} className="tarjeta space-y-4 bg-negro/80 backdrop-blur" mostrarOk={false}>
          <div>
            <label className="etiqueta" htmlFor="cedula">Cédula</label>
            <input id="cedula" name="cedula" inputMode="numeric" autoComplete="username" className="campo text-lg" required />
          </div>
          <div>
            <label className="etiqueta" htmlFor="pin">PIN</label>
            <input
              id="pin"
              name="pin"
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              maxLength={6}
              className="campo text-lg tracking-[0.5em]"
              required
            />
          </div>
          <Enviar className="boton w-full py-3" pendiente="Ingresando…">Entrar</Enviar>
        </FormAccion>
      </div>
    </main>
  );
}
