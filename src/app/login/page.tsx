import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/shell/brand";
import { getCurrentUser } from "@/modules/auth/dal";
import { Hero } from "./hero";
import { LoginForm } from "./login-form";
import { Raios } from "./raios";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");

  return (
    <div className="relative grid min-h-dvh overflow-hidden bg-rail text-rail-ink lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
      <Raios />
      <Hero />

      <div className="relative flex flex-col justify-center px-5 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] lg:px-12 lg:py-12">
        <div className="mx-auto w-full max-w-md rounded-[var(--radius-panel)] border border-rail-ink/15 bg-rail/60 p-6 backdrop-blur-sm sm:p-8">
          <Brand className="justify-center" />

          <h1 className="font-signage mt-10 text-4xl font-bold leading-[1.05] text-rail-ink">
            Entrar
            <br />
            no estoque
          </h1>
          <p className="mt-3 text-sm text-rail-ink/60">Use o e-mail e a senha do seu acesso.</p>

          <div className="mt-7">
            <LoginForm />
          </div>
        </div>
      </div>
    </div>
  );
}
