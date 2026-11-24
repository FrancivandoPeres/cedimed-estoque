"use client";

import { useActionState } from "react";
import { CampoSenha } from "@/components/ui/campo-senha";
import { login } from "@/modules/auth/actions";

/*
  Campos do cartão escuro da entrada. Têm estilo próprio porque o cartão não
  segue o tema claro das outras telas: fundo do próprio painel, texto branco e
  o botão amarelo da sinalização.
*/
const campo =
  "block h-12 w-full rounded-[var(--radius-panel)] border border-rail-ink/20 bg-rail-ink/[0.06] px-3.5 text-rail-ink placeholder:text-rail-ink/40 hover:border-rail-ink/40 aria-[invalid=true]:border-danger";

const rotulo = "mb-1.5 block text-sm font-semibold text-rail-ink";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);

  return (
    <form action={action} className="space-y-5" noValidate>
      {state?.message && (
        <p
          role="alert"
          className="rounded-[var(--radius-panel)] border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {state.message}
        </p>
      )}

      <div>
        <label htmlFor="email" className={rotulo}>
          E-mail
        </label>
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
          className={campo}
        />
        {state?.errors?.email?.[0] && (
          <p id="email-erro" className="mt-1 text-sm text-danger">
            {state.errors.email[0]}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="password" className={rotulo}>
          Senha
        </label>
        <CampoSenha
          id="password"
          name="password"
          autoComplete="current-password"
          required
          aria-invalid={Boolean(state?.errors?.password)}
          aria-describedby={state?.errors?.password ? "password-erro" : undefined}
          className={campo}
        />
        {state?.errors?.password?.[0] && (
          <p id="password-erro" className="mt-1 text-sm text-danger">
            {state.errors.password[0]}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={pending}
        className="h-12 w-full rounded-[var(--radius-panel)] bg-signal font-semibold text-on-signal transition-[filter] hover:brightness-95 disabled:opacity-60"
      >
        {pending ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
