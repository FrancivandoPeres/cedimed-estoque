/**
 * Tema visual, escolhido por aparelho.
 *
 * A escolha fica num cookie comum (não é segredo) para que o servidor já
 * escreva `data-theme` no HTML. Assim a página nasce na cor certa e nunca
 * pisca branco antes de escurecer.
 */

export const THEMES = ["claro", "escuro"] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_COOKIE = "cedimed_tema";
export const DEFAULT_THEME: Theme = "claro";

/** Um ano: a pessoa escolhe uma vez e o aparelho lembra. */
export const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const THEME_LABELS: Record<Theme, string> = {
  claro: "Claro",
  escuro: "Escuro",
};

export function isTheme(value: string | undefined): value is Theme {
  return THEMES.includes(value as Theme);
}
