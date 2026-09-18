"use client";

import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";

export default function AppError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <Panel className="mx-auto max-w-lg">
      <div role="alert" className="px-6 py-8">
        <h1 className="font-signage text-2xl font-bold">Não foi possível carregar esta tela</h1>
        <p className="mt-2 text-steel">
          Os dados do estoque não responderam. Verifique se o banco foi configurado com
          <code className="mx-1">npm run db:setup</code>e tente de novo.
        </p>
        <Button className="mt-6" onClick={() => retry()}>
          Tentar de novo
        </Button>
      </div>
    </Panel>
  );
}
