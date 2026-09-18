import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";

export const metadata: Metadata = { title: "Acesso não permitido" };

export default function NoPermissionPage() {
  return (
    <Panel className="mx-auto max-w-lg">
      <div className="px-6 py-8">
        <h1 className="font-signage text-2xl font-bold">Seu acesso não inclui esta tela</h1>
        <p className="mt-2 text-steel">
          Peça a um administrador para liberar a permissão, se precisar dela no seu trabalho.
        </p>
        <ButtonLink href="/" variant="secondary" className="mt-6">
          Voltar ao painel
        </ButtonLink>
      </div>
    </Panel>
  );
}
