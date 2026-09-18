import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/shell/brand";
import { getCurrentUser } from "@/modules/auth/dal";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
      {/* Painel de identidade: um corredor visto de frente, com a posição sinalizada. */}
      <div className="relative hidden overflow-hidden bg-ink lg:block" aria-hidden="true">
        <div className="absolute inset-x-16 top-1/2 -translate-y-1/2">
          {[3, 2, 1].map((level) => (
            <div key={level} className="border-b-[6px] border-steel/70 pb-2 pt-6">
              <div className="grid grid-cols-8 gap-2">
                {Array.from({ length: 8 }, (_, i) => (
                  <div
                    key={i}
                    className={
                      level === 2 && i === 6
                        ? "h-12 rounded-[var(--radius-slot)] bg-signal"
                        : (i + level) % 3 === 0
                          ? "h-12 rounded-[var(--radius-slot)] bg-white/15"
                          : "h-12 rounded-[var(--radius-slot)] border border-dashed border-white/15"
                    }
                  />
                ))}
              </div>
            </div>
          ))}
          <div className="floor-marking mt-10 h-1.5 opacity-80" />
          <p className="font-signage mt-8 text-4xl font-bold leading-tight text-white">
            Cada medicamento
            <br />
            no seu endereço.
          </p>
        </div>
      </div>

      <div className="flex flex-col justify-center bg-surface px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-md">
          <Brand tone="dark" />
          <h1 className="font-signage mt-10 text-3xl font-bold">Entrar no estoque</h1>
          <p className="mt-1 text-steel">Use o e-mail e a senha do seu acesso.</p>
          <LoginForm />
        </div>
      </div>
    </div>
  );
}
