"use client";

import { type ComponentPropsWithoutRef, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * Campo de senha com o olho que mostra o que foi digitado.
 *
 * Senha digitada às cegas é senha digitada duas vezes: quem erra uma letra
 * não descobre onde errou, apaga tudo e recomeça. O olho custa um clique e
 * devolve a conferência.
 *
 * Mora aqui, e não dentro de uma tela, porque vários formulários pedem senha —
 * a entrada, as duas confirmações da Gestão da T.I. e a troca da própria
 * senha em Meu perfil. Várias cópias do mesmo olho se perdem uma da outra na
 * primeira correção.
 */
export function CampoSenha({
  className,
  ...props
}: Omit<ComponentPropsWithoutRef<"input">, "type">) {
  const [visivel, setVisivel] = useState(false);

  return (
    <div className="relative">
      <input
        {...props}
        type={visivel ? "text" : "password"}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={cn(className, "pr-12")}
      />
      <button
        type="button"
        onClick={() => setVisivel((atual) => !atual)}
        aria-label={visivel ? "Ocultar a senha" : "Mostrar a senha"}
        aria-pressed={visivel}
        className="absolute inset-y-0 right-0 grid w-12 place-items-center text-steel hover:text-ink"
      >
        <OlhoIcone aberto={visivel} />
      </button>
    </div>
  );
}

function OlhoIcone({ aberto }: { aberto: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3.2" />
      {aberto && <path d="M4 20 20 4" strokeLinecap="round" />}
    </svg>
  );
}
