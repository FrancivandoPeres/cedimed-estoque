import { type NextRequest, NextResponse } from "next/server";
import { decryptSession, SESSION_COOKIE } from "@/modules/auth/session-token";

/**
 * Verificação otimista (apenas o cookie). A autorização real acontece na DAL
 * (`modules/auth/dal.ts`), que confere o usuário no banco a cada requisição.
 * Quem já está logado e abre /login é redirecionado pela própria página, depois de
 * conferir o usuário no banco — fazer isso aqui criaria um laço com cookies de
 * usuários removidos ou desativados.
 *
 * Aqui também nasce o nonce da política de conteúdo (CSP): o Next.js lê o
 * cabeçalho da requisição e carimba o mesmo nonce nos scripts que ele gera.
 */
export async function proxy(request: NextRequest) {
  const session = await decryptSession(request.cookies.get(SESSION_COOKIE)?.value);
  const isLogin = request.nextUrl.pathname === "/login";

  /**
   * A versão publicada é a única rota aberta: ela não revela nada, e precisa
   * responder mesmo com a sessão vencida. É justamente a aba esquecida aberta
   * desde ontem que mais precisa saber que o sistema mudou.
   */
  const aberta = request.nextUrl.pathname === "/api/versao";

  /**
   * A cópia de segurança é chamada pelo agendador da Vercel, que não tem
   * cookie para apresentar. Ela não fica aberta por isso: a autorização dela é
   * um segredo no cabeçalho, conferido dentro da própria rota. Sem o segredo,
   * a resposta é 401 e o banco não chega a ser lido.
   */
  const porSegredo = request.nextUrl.pathname === "/api/copia-de-seguranca";

  if (!session && !aberta && !porSegredo && request.nextUrl.pathname.startsWith("/api/")) {
    return Response.json({ error: "Sessão expirada." }, { status: 401 });
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = contentSecurityPolicy(nonce);

  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);

  const response =
    !session && !isLogin && !aberta && !porSegredo
      ? NextResponse.redirect(new URL("/login", request.nextUrl))
      : NextResponse.next({ request: { headers } });

  response.headers.set("Content-Security-Policy", csp);
  return response;
}

/**
 * O sistema não carrega nada de fora: script, estilo, imagem e conexão só do
 * próprio domínio. `unsafe-inline` em `style-src` é necessário porque o React
 * escreve estilos direto no elemento; nos scripts, vale só o nonce.
 */
function contentSecurityPolicy(nonce: string) {
  const dev = process.env.NODE_ENV !== "production";
  return [
    "default-src 'self'",
    // Em desenvolvimento o Next usa eval para recarregar a página.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' ${dev ? "'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    `connect-src 'self'${dev ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ]
    .join("; ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/*
  O que passa direto, sem login: os arquivos do Next, os ícones e o arquivo de
  app (manifest). O celular busca o manifest e os ícones na hora de instalar,
  às vezes sem a sessão — mandados para o login, ele não acharia o ícone e
  instalaria um atalho genérico. Nenhum deles tem dado.

  O ícone do iPhone (app/apple-icon.png) e o manifest também entram pelo nome,
  além da regra das extensões: o endereço deles é o Next que escolhe, e a
  documentação já mostrou o ícone sem extensão (/apple-icon). Pelo nome, uma
  mudança de formato numa versão nova não os manda para o login.
*/
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon|manifest.webmanifest|.*\\.(?:svg|png|jpg|ico|webmanifest)$).*)",
  ],
};
