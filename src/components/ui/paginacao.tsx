import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/**
 * A navegação entre páginas, igual em toda tela que lista muita coisa.
 *
 * Mora aqui porque existe em mais de um lugar — Movimentações e o Histórico
 * dos Nomes —, e duas cópias do mesmo controle divergem na primeira mudança:
 * uma ganha o ajuste, a outra fica para trás, e quem usa o sistema aprende
 * dois comportamentos para a mesma coisa.
 *
 * Some sozinha quando só há uma página: controle que nunca faz nada é ruído.
 */
export function Paginacao({
  pagina,
  total,
  href,
  className,
}: {
  pagina: number;
  total: number;
  /** Monta o endereço de uma página, preservando o resto da URL. */
  href: (pagina: number) => string;
  className?: string;
}) {
  if (total <= 1) return null;

  const primeira = pagina === 1;
  const ultima = pagina === total;

  return (
    <nav
      aria-label="Páginas"
      className={cn("flex items-center justify-between gap-4", className)}
    >
      <p className="tabular text-sm text-steel">
        Página {pagina} de {total}
      </p>
      <div className="flex gap-2">
        {/*
          O botão da ponta não some, fica apagado e sem clique: sumindo, os
          dois trocariam de lugar ao chegar na primeira ou na última página,
          e o dedo erraria o alvo que estava ali um instante antes.
        */}
        <ButtonLink
          href={href(pagina - 1)}
          variant="secondary"
          aria-disabled={primeira}
          className={cn(primeira && "pointer-events-none opacity-50")}
        >
          Anterior
        </ButtonLink>
        <ButtonLink
          href={href(pagina + 1)}
          variant="secondary"
          aria-disabled={ultima}
          className={cn(ultima && "pointer-events-none opacity-50")}
        >
          Próxima
        </ButtonLink>
      </div>
    </nav>
  );
}

/**
 * Endereço de uma página mantendo os filtros que já estavam na URL.
 *
 * `âncora` leva de volta ao bloco que está sendo paginado, em telas que têm
 * mais de um assunto: sem ela, mudar de página joga o leitor no topo e ele
 * precisa procurar de novo onde estava.
 */
export function paginaHref(
  params: Record<string, string | string[] | undefined>,
  pagina: number,
  { chave = "pagina", ancora, base }: { chave?: string; ancora?: string; base?: string } = {},
) {
  const query = new URLSearchParams();
  for (const [nome, valor] of Object.entries(params)) {
    if (typeof valor === "string" && valor.trim() && nome !== chave) query.set(nome, valor);
  }
  query.set(chave, String(pagina));
  return `${base ?? ""}?${query}${ancora ? `#${ancora}` : ""}`;
}
