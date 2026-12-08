import { NextResponse, type NextRequest } from "next/server";

// Barreira rápida: sem cookie de sessão → tela de login. A validação real acontece no servidor.
export function middleware(req: NextRequest) {
  if (!req.cookies.get("cf_session")) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!login|_next|favicon.ico).*)"],
};
