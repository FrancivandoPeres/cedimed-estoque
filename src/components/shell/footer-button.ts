/**
 * Os botões do rodapé — Meu perfil, Sair e o tema — ficam lado a lado numa
 * faixa estreita. A classe mora aqui porque três botões irmãos com três
 * definições diferentes viram três tamanhos diferentes no primeiro ajuste.
 *
 * `rail` é a faixa escura do menu; `page` é o rodapé claro do celular.
 */
export const FOOTER_BUTTON = {
  rail: "inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-panel)] border border-rail-ink/15 bg-rail-ink/5 px-2.5 text-xs font-semibold text-rail-ink/85 transition-colors hover:border-rail-ink/35 hover:bg-rail-ink/12 hover:text-rail-ink",
  page: "inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-panel)] border border-line bg-surface px-2.5 text-xs font-semibold text-ink transition-colors hover:border-steel hover:bg-floor",
} as const;

export type FooterTone = keyof typeof FOOTER_BUTTON;
