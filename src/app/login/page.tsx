import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Brand } from "@/components/shell/brand";
import { getCurrentUser } from "@/modules/auth/dal";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
      {/* Painel de identidade: ilustração do galpão. O texto já vem na própria imagem. */}
      <div className="relative hidden overflow-hidden bg-rail lg:block" aria-hidden="true">
        <Image
          src="/login-galpao.png"
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) 60vw, 0px"
          className="object-cover"
        />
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
          <p className="mt-3 text-rail-ink/55 lg:mt-1 lg:text-steel">
            Use o e-mail e a senha do seu acesso.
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
