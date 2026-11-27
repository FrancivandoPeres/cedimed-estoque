"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useId, useState, useTransition } from "react";
import { NavIcon } from "@/components/shell/nav-icon";
import { cn } from "@/lib/cn";

/** Quanto tempo esperar a pessoa parar de digitar antes de buscar. */
const ESPERA_MS = 250;

/**
 * Campo de busca.
 *
 * `live` faz a lista da própria página se atualizar enquanto a pessoa digita,
 * sem precisar apertar Enter. A busca continua na URL, então o resultado pode
 * ser recarregado ou mandado para alguém — e, sem JavaScript, o formulário
 * ainda funciona do jeito antigo.
 */
export function SearchForm({
  action,
  defaultValue,
  placeholder = "Nome, código, lote, nota fiscal ou posição",
  label = "Pesquisar medicamento",
  tone = "light",
  autoFocus,
  live = false,
}: {
  action: string;
  defaultValue?: string;
  placeholder?: string;
  label?: string;
  tone?: "light" | "dark";
  autoFocus?: boolean;
  live?: boolean;
}) {
  const dark = tone === "dark";
  /*
    Gerado, e não montado do endereço: a mesma página pode ter duas buscas
    para o mesmo destino — a do menu (escondida no celular, mas no HTML) e a
    da tela —, e dois campos com o mesmo id soltam o rótulo de um deles.
  */
  const campoId = useId();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [termo, setTermo] = useState(defaultValue ?? "");
  const [buscando, iniciarBusca] = useTransition();

  const atual = searchParams.get("q") ?? "";
  const [urlAnterior, setUrlAnterior] = useState(atual);

  // A URL mudou por fora (atalho clicado, botão voltar): o campo acompanha.
  // Quando é a própria digitação que muda a URL, os dois já são iguais.
  if (atual !== urlAnterior) {
    setUrlAnterior(atual);
    if (atual !== termo.trim()) setTermo(atual);
  }

  useEffect(() => {
    if (!live) return;
    const limpo = termo.trim();
    if (limpo === atual) return;

    const relogio = setTimeout(() => {
      const params = new URLSearchParams(searchParams);
      if (limpo) params.set("q", limpo);
      else params.delete("q");
      const query = params.toString();
      // replace, e não push: digitar não deve encher o botão de voltar.
      iniciarBusca(() => router.replace(query ? `${action}?${query}` : action, { scroll: false }));
    }, ESPERA_MS);

    return () => clearTimeout(relogio);
  }, [termo, atual, live, action, router, searchParams]);

  // Com busca ao vivo o Enter não precisa recarregar a página.
  function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    if (live) evento.preventDefault();
  }

  return (
    <form action={action} role="search" className="relative" onSubmit={aoEnviar}>
      <label htmlFor={campoId} className="sr-only">
        {label}
      </label>

      {buscando ? (
        <Girando className={cn("absolute left-3 top-1/2 size-4 -translate-y-1/2", dark ? "text-rail-ink/60" : "text-steel")} />
      ) : (
        <NavIcon
          name="search"
          className={cn(
            "pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2",
            dark ? "text-rail-ink/60" : "text-steel",
          )}
        />
      )}

      <input
        id={campoId}
        name="q"
        type="search"
        // No celular, a tecla do teclado vira "Buscar" no lugar de "Enter".
        enterKeyHint="search"
        value={live ? termo : undefined}
        defaultValue={live ? undefined : defaultValue}
        onChange={live ? (evento) => setTermo(evento.target.value) : undefined}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete="off"
        className={cn(
          "block w-full rounded-[var(--radius-panel)] pl-9 pr-3",
          dark
            ? "h-10 border border-rail-ink/15 bg-rail-ink/5 text-sm text-rail-ink placeholder:text-rail-ink/50 hover:border-rail-ink/30"
            : "h-12 border border-line bg-surface text-base text-ink placeholder:text-steel/70 hover:border-steel",
        )}
      />
    </form>
  );
}

/** Mostra que a busca está em andamento, no lugar da lupa. */
function Girando({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("animate-spin", className)} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" opacity="0.25" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
