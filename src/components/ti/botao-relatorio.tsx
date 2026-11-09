"use client";

import { useState } from "react";
import { formatDateTime } from "@/lib/format";
import { dadosDoRelatorio } from "@/modules/ti/relatorio-actions";
import {
  nomeDoArquivo,
  type TabelaRelatorio,
  tabelaClientes,
  tabelaEntradas,
  tabelaFornecedores,
  tabelaSaidas,
} from "@/modules/ti/relatorio";

/**
 * O relatório que sai do sistema em papel.
 *
 * O PDF é montado no navegador, com os números que já estão na tela: não há
 * segunda consulta ao banco, então o papel e a tela nunca discordam. O jsPDF
 * entra por import dinâmico, no clique — quem só abre a tela não carrega a
 * biblioteca.
 *
 * Desenho simples de propósito: isto vai para reunião, contador e banco, onde
 * se lê em papel branco impresso em preto. Cor e sombra aqui só atrapalhariam.
 */
export function BotaoRelatorio({ dias = 90 }: { dias?: number }) {
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function gerar() {
    setGerando(true);
    setErro(null);
    try {
      const dados = await dadosDoRelatorio(dias);
      if (!dados) {
        setErro("Seu acesso não inclui o relatório. Fale com a T.I.");
        return;
      }
      const { entradas, saidas, fornecedores, clientes } = dados;
      const { jsPDF } = await import("jspdf");
      const agora = new Date();
      const doc = new jsPDF({ unit: "mm", format: "a4" });

      const margem = 16;
      const largura = doc.internal.pageSize.getWidth() - margem * 2;
      let y = margem;

      doc.setFont("helvetica", "bold").setFontSize(18);
      doc.text("CEDIMED Estoque", margem, y);

      y += 7;
      doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(90);
      doc.text(`Relatório da operação · últimos ${dias} dias`, margem, y);
      y += 5;
      doc.text(`Gerado em ${formatDateTime(agora)}`, margem, y);

      y += 6;
      doc.setDrawColor(190).line(margem, y, margem + largura, y);
      y += 10;

      for (const tabela of [
        tabelaEntradas(entradas),
        tabelaSaidas(saidas),
        tabelaFornecedores(fornecedores),
        tabelaClientes(clientes),
      ]) {
        y = desenharTabela(doc, tabela, margem, y, largura);
        y += 10;
      }

      doc.save(nomeDoArquivo(dias, agora));
    } finally {
      setGerando(false);
    }
  }

  return (
    <div className="rounded-[var(--radius-panel)] border border-line bg-floor px-3.5 py-3">
      <p className="text-sm font-semibold text-ink">Relatório da operação</p>
      <p className="mt-0.5 text-xs text-steel">
        Os cinco medicamentos que mais entraram, os que mais saíram, os cinco
        fornecedores mais pedidos e os cinco clientes que mais receberam nos
        últimos {dias} dias.
      </p>

      <button
        type="button"
        onClick={gerar}
        disabled={gerando}
        className="mt-2.5 inline-flex h-11 items-center lg:h-9 gap-2 rounded-[var(--radius-panel)] bg-ink px-4 text-sm font-semibold text-on-ink transition-colors hover:bg-ink-soft disabled:opacity-60"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden="true"
          className="size-4"
        >
          <path
            d="M12 3v12m0 0 4-4m-4 4-4-4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
            strokeLinecap="round"
          />
        </svg>
        {gerando ? "Gerando…" : "Baixar PDF"}
      </button>

      {erro && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {erro}
        </p>
      )}
    </div>
  );
}

/** Desenha uma tabela e devolve a altura onde a próxima pode começar. */
function desenharTabela(
  doc: import("jspdf").jsPDF,
  tabela: TabelaRelatorio,
  margem: number,
  inicio: number,
  largura: number,
): number {
  let y = inicio;

  doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(20);
  doc.text(tabela.titulo, margem, y);
  y += 6;

  if (tabela.linhas.length === 0) {
    doc.setFont("helvetica", "italic").setFontSize(10).setTextColor(120);
    doc.text(tabela.vazio, margem, y);
    return y + 2;
  }

  /** Onde cada coluna começa, a partir dos pesos. */
  const x: number[] = [];
  let acumulado = 0;
  for (const peso of tabela.pesos) {
    x.push(margem + acumulado * largura);
    acumulado += peso;
  }
  // Da segunda coluna de número em diante o texto vai à direita, para as
  // casas decimais ficarem alinhadas e dar para comparar de bater o olho.
  const aDireita = tabela.colunas.length - 3;

  doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(90);
  tabela.colunas.forEach((coluna, i) => {
    const direita = i > aDireita;
    doc.text(coluna, direita ? x[i] + tabela.pesos[i] * largura : x[i], y, {
      align: direita ? "right" : "left",
    });
  });

  y += 2;
  doc.setDrawColor(210).line(margem, y, margem + largura, y);
  y += 5;

  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(20);
  for (const linha of tabela.linhas) {
    linha.forEach((celula, i) => {
      const direita = i > aDireita;
      const disponivel = tabela.pesos[i] * largura - 2;
      // Nome comprido de medicamento é a regra, não a exceção: corta no que
      // cabe em vez de invadir a coluna do lado.
      const texto = doc.splitTextToSize(celula, disponivel)[0] ?? "";
      doc.text(texto, direita ? x[i] + tabela.pesos[i] * largura : x[i], y, {
        align: direita ? "right" : "left",
      });
    });
    y += 6;
  }

  return y;
}
