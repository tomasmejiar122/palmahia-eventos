import { NextResponse, type NextRequest } from "next/server";

/** Chequeo optimista: sin cookie de sesión, a /login. La verificación real ocurre en el servidor. */
export function proxy(request: NextRequest) {
  const tieneSesion = request.cookies.has("palmahia_sesion");
  if (!tieneSesion) {
    const url = new URL("/login", request.url);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!login|reservar|api/archivos|api/reservar|_next|favicon.ico|marca).*)"],
};
