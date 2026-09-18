import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <div className="max-w-md text-center">
        <p className="font-signage text-6xl font-bold text-steel/50">404</p>
        <h1 className="font-signage mt-2 text-2xl font-bold">Endereço não encontrado</h1>
        <p className="mt-2 text-steel">Esta página não existe no sistema de estoque.</p>
        <ButtonLink href="/" className="mt-6">
          Voltar ao painel
        </ButtonLink>
      </div>
    </div>
  );
}
