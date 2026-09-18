import { type NextRequest, NextResponse } from "next/server";
import { decryptSession, SESSION_COOKIE } from "@/modules/auth/session-token";

/**
 * Verificação otimista (apenas o cookie). A autorização real acontece na DAL
 * (`modules/auth/dal.ts`), que confere o usuário no banco a cada requisição.
 * Quem já está logado e abre /login é redirecionado pela própria página, depois de
 * conferir o usuário no banco — fazer isso aqui criaria um laço com cookies de
 * usuários removidos ou desativados.
 */
export async function proxy(request: NextRequest) {
  const session = await decryptSession(request.cookies.get(SESSION_COOKIE)?.value);
  const isLogin = request.nextUrl.pathname === "/login";

  if (!session && request.nextUrl.pathname.startsWith("/api/")) {
    return Response.json({ error: "Sessão expirada." }, { status: 401 });
  }
  if (!session && !isLogin) {
    return NextResponse.redirect(new URL("/login", request.nextUrl));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|ico)$).*)"],
};
