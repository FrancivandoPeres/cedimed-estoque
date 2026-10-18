import { cn } from "@/lib/cn";
import { formatNumber, plural } from "@/lib/format";
import type { SaidaRanking } from "@/modules/ti/queries";

/**
 * Os dois gráficos da tela: o que entrou e o que saiu.
 *
 * A barra existe porque a pergunta é de proporção: não "quanto saiu de
 * pantoprazol", que o número responde, mas "o pantoprazol sai muito mais que
 * o resto?". Isso o olho lê no comprimento e não leria numa coluna de
 * números.
 *
 * Cada bloco é escalado pelo seu próprio líder. Comparar o comprimento de uma
 * barra de entrada com uma de saída não significa nada — os eixos são
 * diferentes —, por isso os dois ficam em painéis separados e todo valor vem
 * escrito ao lado.
 *
 * A cor é a que o sistema já usa em Movimentações: entrada verde, saída
 * laranja. Quem aprendeu lá não precisa reaprender aqui.
 */
const TONS = {
  entrada: { barra: "bg-stock", trilha: "bg-stock-soft" },
  saida: { barra: "bg-warning", trilha: "bg-warning-soft" },
} as const;

export function RankingMovimento({
  itens,
  tom,
}: {
  itens: SaidaRanking[];
  tom: keyof typeof TONS;
}) {
  const maior = Math.max(...itens.map((i) => i.units), 1);
  const estilo = TONS[tom];
  const palavra = tom === "entrada" ? "entradas" : "saídas";
  const singular = tom === "entrada" ? "entrada" : "saída";

  return (
    <ol className="divide-y divide-line">
      {itens.map((item, i) => (
        <li key={item.medicationId} className="flex items-center gap-4 px-5 py-3.5">
          <span className="font-signage tabular w-5 shrink-0 text-right text-sm font-bold text-steel">
            {i + 1}
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className="truncate font-semibold text-ink">{item.name}</p>
              <p className="tabular shrink-0 text-sm text-steel">
                <span className="font-signage text-base font-bold text-ink">
                  {formatNumber(item.units)}
                </span>{" "}
                un · {plural(item.vezes, singular, palavra)}
              </p>
            </div>

            {/*
              A barra mora numa trilha visível: sem ela, uma barra curta
              flutuaria sozinha e não daria para ver que é curta em relação a
              quê. A ponta livre é arredondada, a ancorada é reta.
            */}
            <div
              className={cn("mt-1.5 h-2 w-full rounded-[2px]", estilo.trilha)}
              title={`${item.name}: ${formatNumber(item.units)} unidades em ${plural(item.vezes, singular, palavra)}`}
            >
              <div
                className={cn("h-2 rounded-r-[4px]", estilo.barra)}
                style={{ width: `${Math.max((item.units / maior) * 100, 2)}%` }}
                role="img"
                aria-label={`${formatNumber(item.units)} unidades, ${Math.round((item.units / maior) * 100)}% do primeiro colocado`}
              />
            </div>
            <p className="font-signage tabular mt-1 text-xs text-steel">{item.code}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
