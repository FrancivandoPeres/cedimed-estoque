"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputClassesLarge } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { login } from "@/modules/auth/actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  const [senhaVisivel, setSenhaVisivel] = useState(false);

  return (
    <form action={action} className="space-y-5 lg:mt-8" noValidate>
      {state?.message && (
        <p
          role="alert"
          className="rounded-[var(--radius-panel)] border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {state.message}
        </p>
      )}

      <Field label="E-mail" htmlFor="email" errors={state?.errors?.email}>
        <input
          id="email"
          name="email"
          type="email"
          /* O celular capitaliza e corrige a primeira palavra por padrão, e o
             e-mail chega errado. Estes quatro atributos desligam isso. */
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          defaultValue={state?.email}
          aria-invalid={Boolean(state?.errors?.email)}
          aria-describedby={state?.errors?.email ? "email-erro" : undefined}
          className={inputClassesLarge}
        />
      </Field>

      <Field label="Senha" htmlFor="password" errors={state?.errors?.password}>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={senhaVisivel ? "text" : "password"}
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            aria-invalid={Boolean(state?.errors?.password)}
            aria-describedby={state?.errors?.password ? "password-erro" : undefined}
            className={cn(inputClassesLarge, "pr-12")}
          />
          {/* Conferir o que foi digitado, sem apagar tudo e começar de novo. */}
          <button
            type="button"
            onClick={() => setSenhaVisivel((visivel) => !visivel)}
            aria-label={senhaVisivel ? "Ocultar a senha" : "Mostrar a senha"}
            aria-pressed={senhaVisivel}
            className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-[var(--radius-panel)] text-steel hover:text-ink"
          >
            <OlhoIcone aberto={senhaVisivel} />
          </button>
        </div>
      </Field>

      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Entrando…" : "Entrar"}
      </Button>
    </form>
  );
}

function OlhoIcone({ aberto }: { aberto: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3.2" />
      {aberto && <path d="M4 20 20 4" strokeLinecap="round" />}
    </svg>
  );
}
