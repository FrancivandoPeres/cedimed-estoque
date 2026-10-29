"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { CampoSenha } from "@/components/ui/campo-senha";
import { Field, inputClassesLarge } from "@/components/ui/field";
import { login } from "@/modules/auth/actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);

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
        <CampoSenha
          id="password"
          name="password"
          autoComplete="current-password"
          required
          aria-invalid={Boolean(state?.errors?.password)}
          aria-describedby={state?.errors?.password ? "password-erro" : undefined}
          className={inputClassesLarge}
        />
      </Field>

      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Entrando…" : "Entrar"}
      </Button>
    </form>
  );
}

