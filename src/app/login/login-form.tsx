"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputClasses } from "@/components/ui/field";
import { login } from "@/modules/auth/actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);

  return (
    <form action={action} className="mt-8 space-y-5" noValidate>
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
          autoComplete="username"
          required
          defaultValue={state?.email}
          aria-invalid={Boolean(state?.errors?.email)}
          aria-describedby={state?.errors?.email ? "email-erro" : undefined}
          className={inputClasses}
        />
      </Field>

      <Field label="Senha" htmlFor="password" errors={state?.errors?.password}>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={Boolean(state?.errors?.password)}
          aria-describedby={state?.errors?.password ? "password-erro" : undefined}
          className={inputClasses}
        />
      </Field>

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Entrando…" : "Entrar"}
      </Button>
    </form>
  );
}
