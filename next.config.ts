import type { NextConfig } from "next";

/**
 * Cabeçalhos de segurança aplicados a todas as páginas.
 * A política de conteúdo (CSP) é montada em `src/proxy.ts`, porque depende de
 * um nonce diferente a cada requisição.
 */
const securityHeaders = [
  // Só HTTPS, inclusive nos subdomínios, pelos próximos dois anos.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  // O navegador respeita o tipo declarado e não "adivinha" o conteúdo.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // O sistema não pode ser embutido em outro site (clickjacking).
  { key: "X-Frame-Options", value: "DENY" },
  // Não vaza o endereço interno ao sair para outro site.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Nenhuma página precisa de câmera, microfone ou localização.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
];

const nextConfig: NextConfig = {
  // Não anuncia qual servidor está por trás.
  poweredByHeader: false,
  /**
   * Identificador da versão publicada. Além de alimentar o aviso de "chegou
   * coisa nova", ele protege quem está com uma aba antiga aberta: ao perceber
   * que a versão mudou, o Next recarrega a página inteira em vez de navegar
   * por dentro — senão um formulário antigo chamaria uma função do servidor
   * que não existe mais. Vazio fora da Vercel, onde não há publicação.
   *
   * Vem do identificador da própria publicação, não do commit: a Vercel exige
   * que ele seja único no projeto, e derivá-lo do commit tornava impossível
   * republicar o mesmo commit — operação normal ao trocar uma variável de
   * ambiente. Ele tem 32 caracteres, o limite exato que o Next aceita.
   */
  deploymentId: process.env.VERCEL_DEPLOYMENT_ID,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
