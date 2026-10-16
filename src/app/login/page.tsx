import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Brand } from "@/components/shell/brand";
import { getCurrentUser } from "@/modules/auth/dal";
import { LoginForm } from "./login-form";
import galpao from "../../../public/login-galpao.png";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");

  return (
    <div className="grid min-h-dvh bg-rail lg:grid-cols-[minmax(0,1fr)_minmax(0,29rem)]">
      {/*
       * Painel de identidade: o galpão em isometria, com a frase da marca na
       * própria arte. No notebook ocupa a coluna inteira; no celular vira uma
       * faixa no alto, que morre no escuro antes do formulário.
       */}
      <section className="relative isolate h-52 overflow-hidden sm:h-72 lg:h-auto">
        <Image
          src={galpao}
          alt=""
          fill
          sizes="(min-width: 1024px) 70vw, 100vw"
          className="object-contain object-center lg:object-cover lg:object-left"
          priority
        />

        {/* No celular a faixa morre no escuro, e o formulário continua embaixo. */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(to_top,var(--color-rail)_2%,transparent_38%)] lg:hidden"
        />
      </section>

      {/*
       * No celular esta coluna é o resto da tela: piso escuro do estoque, com o
       * formulário num cartão branco — a etiqueta presa no montante da estante.
       * No notebook volta a ser o painel claro de sempre.
       */}
      <section className="flex flex-col px-5 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-8 lg:justify-center lg:bg-surface lg:px-12 lg:pb-12 lg:pt-12">
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col lg:block lg:flex-none">
          <Brand className="text-rail-ink lg:text-ink" />

          {/* No celular o título é o elemento forte; no notebook, discreto. */}
          <h1 className="font-signage mt-auto pt-10 text-[2.75rem] font-bold leading-[0.95] text-rail-ink lg:mt-10 lg:pt-0 lg:text-3xl lg:leading-tight lg:text-ink">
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
          <p className="mt-6 text-sm text-rail-ink/45 lg:mt-8 lg:text-steel">
            Esqueceu a senha? Quem cuida dos acessos cria outra para você.
          </p>
        </div>
      </section>
    </div>
  );
}