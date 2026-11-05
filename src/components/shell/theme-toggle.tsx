"use client";

import { useEffect, useState } from "react";
import { FOOTER_BUTTON, type FooterTone } from "@/components/shell/footer-button";
import { cn } from "@/lib/cn";
import {
  type Theme,
  THEME_BAR_COLOR,
  THEME_COOKIE,
  THEME_COOKIE_MAX_AGE,
  THEME_LABELS,
  THEMES,
} from "@/modules/theme/theme";

/**
 * Troca o tema na hora, sem recarregar: muda o `data-theme` do documento e
 * grava a escolha no cookie, que o servidor lê na próxima visita.
 *
 * `compact` é a forma do rodapé do menu: um botão só, que mostra o tema de
 * agora e troca ao ser clicado. Os dois segmentos lado a lado não cabem na
 * mesma linha de "Meu perfil" e "Sair" numa faixa de 272px.
 */
export function ThemeToggle({
  current,
  tone = "rail",
  compact = false,
}: {
  current: Theme;
  tone?: FooterTone;
  compact?: boolean;
}) {
  const [theme, setTheme] = useState<Theme>(current);

  // Pinta a tela na hora e guarda a escolha. O cookie é comum, de propósito:
  // é o servidor que o lê para já entregar a página na cor certa.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    // A faixa do relógio do celular acompanha: sem isto ela ficaria na cor do
    // tema anterior até a próxima tela, que é quando o servidor a reescreve.
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", THEME_BAR_COLOR[theme]);
    const seguro = window.location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=${THEME_COOKIE_MAX_AGE}; samesite=lax${seguro}`;
  }, [theme]);

  const noMenu = tone === "rail";

  if (compact) {
    const outro: Theme = theme === "claro" ? "escuro" : "claro";
    return (
      <button type="button" onClick={() => setTheme(outro)} className={FOOTER_BUTTON[tone]}>
        {theme === "claro" ? <SolIcone /> : <LuaIcone />}
        {THEME_LABELS[theme]}
        <span className="sr-only">
          {" "}
          — mudar para o tema {THEME_LABELS[outro].toLowerCase()}
        </span>
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label="Tema da tela"
      className={cn(
        "inline-flex rounded-[var(--radius-panel)] p-0.5",
        noMenu ? "bg-rail-ink/10" : "border border-line bg-floor-deep",
      )}
    >
      {THEMES.map((opcao) => {
        const ativo = opcao === theme;
        return (
          <button
            key={opcao}
            type="button"
            onClick={() => setTheme(opcao)}
            aria-pressed={ativo}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-slot)] px-2.5 text-xs font-semibold transition-colors",
              ativo
                ? noMenu
                  ? "bg-rail-ink text-rail"
                  : "bg-surface text-ink"
                : noMenu
                  ? "text-rail-ink/70 hover:text-rail-ink"
                  : "text-steel hover:text-ink",
            )}
          >
            {opcao === "claro" ? <SolIcone /> : <LuaIcone />}
            {THEME_LABELS[opcao]}
          </button>
        );
      })}
    </div>
  );
}

function SolIcone() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4" strokeLinecap="round" />
    </svg>
  );
}

function LuaIcone() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.4 8.4 0 1 0 10.2 10.2Z" strokeLinejoin="round" />
    </svg>
  );
}
