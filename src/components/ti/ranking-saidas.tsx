import { formatNumber, plural } from "@/lib/format";
import type { SaidaRanking } from "@/modules/ti/queries";

/**
 * O único gráfico da tela.
 *
 * A barra existe porque a pergunta é de proporção: não "quanto saiu de
 * dipirona", que o número responde, mas "a dipirona sai muito mais que o
 * resto?". Isso o olho lê no comprimento e não leria numa coluna de números.
 *
 * Série única, então não há legenda — o título diz o que é. A cor é o verde
 * do estoque, o mesmo das posições ocupadas no mapa: o que se move. O amarelo
 * ficou de fora de propósito; neste sistema ele significa validade, e usá-lo
 * aqui diria "atenção" onde não há nenhuma.
 */
export function RankingSaidas({ itens }: { itens: SaidaRanking[] }) {
  const maior = Math.max(...itens.map((i) => i.units), 1);

  return (
    <ol className="divide-y divide-line">
      {itens.map((item, i) => {
        const largura = Math.max((item.units / maior) * 100, 2);
        return (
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
                  un · {plural(item.vezes, "saída", "saídas")}
                </p>
              </div>

              {/*
                A barra mora numa trilha visível: sem ela, uma barra curta
                flutuaria sozinha e não daria para ver que é curta em relação
                a quê. A ponta livre é arredondada, a ancorada é reta.
              */}
              <div
                className="mt-1.5 h-2 w-full rounded-[2px] bg-floor-deep"
                title={`${item.name}: ${formatNumber(item.units)} unidades em ${item.vezes} saídas`}
              >
                <div
                  className="h-2 rounded-r-[4px] bg-stock"
                  style={{ width: `${largura}%` }}
                  role="img"
                  aria-label={`${formatNumber(item.units)} unidades, ${Math.round((item.units / maior) * 100)}% do primeiro colocado`}
                />
              </div>
              <p className="mt-1 font-signage tabular text-xs text-steel">{item.code}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
