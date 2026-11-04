import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/shell/brand";
import { getCurrentUser } from "@/modules/auth/dal";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getCurrentUser()) redirect("/");
  // Chegou aqui porque ficou fora da tela além do limite (guarda-de-ausencia).
  const ausente = (await searchParams).ausente === "1";

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
      {/* Painel de identidade: um corredor visto de frente, com a posição sinalizada. */}
      <div className="relative hidden overflow-hidden bg-rail lg:block" aria-hidden="true">
        <div className="absolute inset-x-16 top-1/2 -translate-y-1/2">
          {[3, 2, 1].map((level) => (
            <div key={level} className="border-b-[6px] border-rail-ink/40 pb-2 pt-6">
              <div className="grid grid-cols-8 gap-2">
                {Array.from({ length: 8 }, (_, i) => (
                  <div
                    key={i}
                    className={
                      level === 2 && i === 6
                        ? "h-12 rounded-[var(--radius-slot)] bg-signal"
                        : (i + level) % 3 === 0
                          ? "h-12 rounded-[var(--radius-slot)] bg-rail-ink/15"
                          : "h-12 rounded-[var(--radius-slot)] border border-dashed border-rail-ink/15"
                    }
                  />
                ))}
              </div>
            </div>
          ))}
          <div className="floor-marking mt-10 h-1.5 opacity-80" />
          <p className="font-signage mt-8 text-4xl font-bold leading-tight text-rail-ink">
            Cada medicamento
            <br />
            no seu endereço.
          </p>
        </div>
      </div>

      {/*
       * No celular esta coluna é a tela inteira: piso escuro do estoque, com o
       * formulário num cartão branco — a etiqueta presa no montante da estante.
       * No notebook volta a ser o painel claro de sempre.
       */}
      <div className="flex flex-col bg-rail px-5 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] lg:justify-center lg:bg-surface lg:px-12 lg:py-12">
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col lg:block lg:flex-none">
          <Brand className="text-rail-ink lg:text-ink" />

          {/* No celular o título é o elemento forte; no notebook, discreto. */}
          <h1 className="font-signage mt-auto pt-12 text-[2.75rem] font-bold leading-[0.95] text-rail-ink lg:mt-10 lg:pt-0 lg:text-3xl lg:leading-tight lg:text-ink">
            Entrar
            <br />
            no estoque
          </h1>
          {/* Quem foi tirado sem pedir precisa do porquê, senão parece defeito. */}
          <p className="mt-3 text-rail-ink/55 lg:mt-1 lg:text-steel">
            {ausente
              ? "Você ficou mais de 5 minutos fora do sistema. Por segurança, entre de novo."
              : "Use o e-mail e a senha do seu acesso."}
          </p>

          {/* Faixa de demarcação de piso: o único amarelo, além do anel de foco. */}
          <div className="floor-marking mt-7 h-1.5 lg:hidden" aria-hidden="true" />

          <div className="mb-auto mt-6 rounded-[var(--radius-panel)] bg-surface p-5 lg:mb-0 lg:mt-0 lg:rounded-none lg:bg-transparent lg:p-0">
            <LoginForm />
          </div>
        </div>
      </div>
    </div>
  );
}
