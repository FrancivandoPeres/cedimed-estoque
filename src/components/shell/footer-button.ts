/**
 * Os botões do rodapé — Meu perfil, Sair e o tema — ficam lado a lado numa
 * faixa estreita. A classe mora aqui porque três botões irmãos com três
 * definições diferentes viram três tamanhos diferentes no primeiro ajuste.
 *
 * `rail` é a faixa escura do menu; `page` é o rodapé claro do celular.
 *
 * No celular têm 44px de altura, o mínimo para o dedo acertar sem mirar —
 * no galpão, com luva ou com pressa, 32px viravam toque no vizinho (e o
 * vizinho do Meu perfil é o Sair). No computador voltam aos 32px: a faixa
 * do menu é estreita e o mouse não precisa de folga.
 */
export const FOOTER_BUTTON = {
  rail: "inline-flex h-11 items-center gap-1.5 rounded-[var(--radius-panel)] border border-rail-ink/15 bg-rail-ink/5 px-3.5 text-sm font-semibold text-rail-ink/85 transition-colors hover:border-rail-ink/35 hover:bg-rail-ink/12 hover:text-rail-ink lg:h-8 lg:px-2.5 lg:text-xs",
  page: "inline-flex h-11 items-center gap-1.5 rounded-[var(--radius-panel)] border border-line bg-surface px-3.5 text-sm font-semibold text-ink transition-colors hover:border-steel hover:bg-floor lg:h-8 lg:px-2.5 lg:text-xs",
} as const;

export type FooterTone = keyof typeof FOOTER_BUTTON;
