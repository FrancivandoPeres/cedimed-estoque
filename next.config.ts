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
  /*
   * Nenhuma página precisa de câmera, microfone ou localização.
   *
   * Aqui havia também `interest-cohort=()`, o "não" ao FLoC do Google. O FLoC
   * foi abandonado e o Chrome deixou de reconhecer o nome: o cabeçalho passou a
   * gerar um erro no console a cada página, sem proteger nada.
   *
   * Se um dia o celular for ler etiqueta com a câmera, `camera=()` vira
   * `camera=(self)` — senão o navegador recusa a câmera calado.
   */
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  // Não anuncia qual servidor está por trás.
  poweredByHeader: false,
  /*
   * Aqui havia um `deploymentId`. Foi retirado de propósito.
   *
   * Com ele, o Next recarrega a página inteira sozinho assim que percebe que
   * saiu versão nova — "triggers a hard navigation instead of a client-side
   * navigation", nas palavras da documentação. Protege contra chamar uma
   * função de servidor que não existe mais, mas ao custo de arrancar a página
   * de quem está trabalhando: quem tinha meio cadastro preenchido perde tudo,
   * sem aviso e sem escolha.
   *
   * Quem decide a hora de atualizar é a pessoa, pelo aviso no canto da tela
   * (components/shell/update-notice.tsx). Ela termina o que está fazendo e
   * clica quando puder.
   */
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
