import { jsPDF } from "jspdf";
import { formatDateTime, formatIsoDate, formatNumber } from "@/lib/format";
import { ORDER_STATUS_LABELS } from "./labels";
import { formatDocument, formatPhone } from "./order-schema";
import type { DetalhePedido } from "./queries";

/**
 * O pedido em papel: para mandar ao cliente, imprimir para a entrega ou
 * arquivar. Mostra o que foi pedido, o que foi separado lote por lote (o rastro
 * que importa num recolhimento) e, se o pedido ainda vai ser entregue, o espaço
 * para as assinaturas.
 *
 * Preto no branco, de propósito: vai ser impresso em qualquer impressora.
 * Só usa caracteres que as fontes padrão do PDF conhecem (nada de "−" ou "→").
 */

const MARGEM = 16;
const LINHA = 4.6;

interface Coluna {
  titulo: string;
  /** Fração da largura útil. */
  peso: number;
  direita?: boolean;
}

export function nomeDoPdf(pedido: Pick<DetalhePedido, "number" | "customer">) {
  const cliente = pedido.customer.name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 40);
  return `pedido-${pedido.number}${cliente ? `-${cliente}` : ""}.pdf`;
}

export function gerarPdfDoPedido(
  pedido: DetalhePedido,
  geradoPor: string,
  agora = new Date(),
): ArrayBuffer {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const larguraPagina = doc.internal.pageSize.getWidth();
  const alturaPagina = doc.internal.pageSize.getHeight();
  const largura = larguraPagina - MARGEM * 2;
  // O rodapé ocupa o fim da página; o conteúdo para antes dele.
  const limite = alturaPagina - MARGEM - 8;
  let y = MARGEM;

  /** Pula para a próxima página quando o que vem não cabe nesta. */
  const caber = (altura: number) => {
    if (y + altura > limite) {
      doc.addPage();
      y = MARGEM;
    }
  };

  const texto = (valor: string, x: number, opcoes?: { direita?: boolean }) =>
    doc.text(valor, x, y, { align: opcoes?.direita ? "right" : "left" });

  // ─── Cabeçalho ───
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(100);
  texto("CEDIMED Estoque", MARGEM);
  y += 8;
  doc.setFont("helvetica", "bold").setFontSize(20).setTextColor(20);
  texto(`Pedido nº ${pedido.number}`, MARGEM);
  doc.setFontSize(11);
  texto(ORDER_STATUS_LABELS[pedido.status].toUpperCase(), MARGEM + largura, {
    direita: true,
  });

  y += 6.5;
  doc.setFont("helvetica", "normal").setFontSize(9.5).setTextColor(80);
  texto(
    `Aberto por ${pedido.createdByName} em ${formatDateTime(pedido.createdAt)}`,
    MARGEM,
  );
  if (pedido.closedAt) {
    y += LINHA;
    const como = pedido.status === "DONE" ? "Concluído" : "Cancelado";
    texto(
      `${como} por ${pedido.closedByName ?? "-"} em ${formatDateTime(pedido.closedAt)}`,
      MARGEM,
    );
  }
  if (pedido.cancelReason) {
    for (const parte of doc.splitTextToSize(
      `Motivo do cancelamento: ${pedido.cancelReason}`,
      largura,
    )) {
      y += LINHA;
      texto(parte, MARGEM);
    }
  }

  y += 4;
  doc.setDrawColor(190).line(MARGEM, y, MARGEM + largura, y);

  // ─── Cliente ───
  y += 8;
  doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(100);
  texto("CLIENTE", MARGEM);
  y += 5.5;
  doc.setFontSize(13).setTextColor(20);
  for (const parte of doc.splitTextToSize(pedido.customer.name, largura)) {
    texto(parte, MARGEM);
    y += 5.5;
  }
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(60);
  const contato = [
    pedido.customer.document &&
      `${pedido.customer.document.length === 14 ? "CNPJ" : "CPF"} ${formatDocument(pedido.customer.document)}`,
    pedido.customer.phone && `Telefone ${formatPhone(pedido.customer.phone)}`,
  ].filter(Boolean) as string[];
  if (contato.length > 0) {
    texto(contato.join("    "), MARGEM);
    y += LINHA + 0.4;
  }
  if (pedido.notes) {
    for (const parte of doc.splitTextToSize(
      `Observação: ${pedido.notes}`,
      largura,
    )) {
      texto(parte, MARGEM);
      y += LINHA;
    }
  }

  /** Tabela simples, com quebra de linha nos nomes compridos e de página quando precisa. */
  const tabela = (
    titulo: string,
    colunas: Coluna[],
    linhas: string[][],
    rodape?: string[],
  ) => {
    y += 6;
    caber(18);
    doc.setFont("helvetica", "bold").setFontSize(11.5).setTextColor(20);
    texto(titulo, MARGEM);
    y += 6;

    const x: number[] = [];
    let soma = 0;
    for (const c of colunas) {
      x.push(MARGEM + soma * largura);
      soma += c.peso;
    }
    const pos = (i: number) =>
      colunas[i].direita ? x[i] + colunas[i].peso * largura : x[i];

    const cabecalho = () => {
      doc.setFont("helvetica", "bold").setFontSize(8.5).setTextColor(90);
      colunas.forEach((c, i) =>
        texto(c.titulo, pos(i), { direita: c.direita }),
      );
      y += 2;
      doc.setDrawColor(200).line(MARGEM, y, MARGEM + largura, y);
      y += 4.5;
    };
    cabecalho();

    const desenhar = (linha: string[], negrito: boolean) => {
      doc
        .setFont("helvetica", negrito ? "bold" : "normal")
        .setFontSize(9.5)
        .setTextColor(20);
      const partes = linha.map(
        (celula, i) =>
          doc.splitTextToSize(
            celula,
            colunas[i].peso * largura - 2,
          ) as string[],
      );
      const altura = Math.max(...partes.map((p) => p.length)) * LINHA;
      if (y + altura > limite) {
        doc.addPage();
        y = MARGEM;
        cabecalho();
        doc
          .setFont("helvetica", negrito ? "bold" : "normal")
          .setFontSize(9.5)
          .setTextColor(20);
      }
      partes.forEach((p, i) => {
        p.forEach((parte, n) =>
          doc.text(parte, pos(i), y + n * LINHA, {
            align: colunas[i].direita ? "right" : "left",
          }),
        );
      });
      y += altura + 1.2;
    };

    for (const linha of linhas) desenhar(linha, false);
    if (rodape) {
      doc.setDrawColor(200).line(MARGEM, y - 2.6, MARGEM + largura, y - 2.6);
      y += 1;
      desenhar(rodape, true);
    }
  };

  // ─── Itens ───
  const pedidas = pedido.itens.reduce((s, i) => s + i.quantity, 0);
  const separadas = pedido.itens.reduce((s, i) => s + i.separadas, 0);
  if (pedido.itens.length === 0) {
    y += 8;
    doc.setFont("helvetica", "italic").setFontSize(10).setTextColor(110);
    texto("Nenhum item neste pedido.", MARGEM);
  } else {
    tabela(
      "Itens",
      [
        { titulo: "Medicamento", peso: 0.46 },
        { titulo: "Código", peso: 0.15 },
        { titulo: "Pedido", peso: 0.13, direita: true },
        { titulo: "Separado", peso: 0.13, direita: true },
        { titulo: "Faltam", peso: 0.13, direita: true },
      ],
      pedido.itens.map((i) => [
        i.name,
        i.code,
        formatNumber(i.quantity),
        formatNumber(i.separadas),
        formatNumber(i.faltam),
      ]),
      [
        "Total",
        "",
        formatNumber(pedidas),
        formatNumber(separadas),
        formatNumber(pedido.itens.reduce((s, i) => s + i.faltam, 0)),
      ],
    );
  }

  // ─── Separações, lote por lote ───
  if (pedido.saidas.length > 0) {
    tabela(
      pedido.status === "CANCELED"
        ? "Separado e devolvido ao estoque"
        : "Separado, lote por lote",
      [
        { titulo: "Medicamento", peso: 0.27 },
        { titulo: "Lote", peso: 0.12 },
        { titulo: "Validade", peso: 0.12 },
        { titulo: "Posição", peso: 0.12 },
        { titulo: "Qtde.", peso: 0.08, direita: true },
        { titulo: "", peso: 0.03 },
        { titulo: "Separado por", peso: 0.26 },
      ],
      pedido.saidas.map((s) => [
        s.medicationName,
        s.batchNumber,
        formatIsoDate(s.expiryDate),
        s.positionCode ?? "-",
        formatNumber(s.quantity),
        "",
        `${s.userName}, ${formatDateTime(s.createdAt)}`,
      ]),
    );
  }

  // ─── Assinaturas: só para o que ainda vai ou já foi entregue ───
  if (pedido.status !== "CANCELED" && pedido.itens.length > 0) {
    y += 16;
    caber(22);
    y += 10;
    const meia = (largura - 12) / 2;
    doc.setDrawColor(120);
    doc.line(MARGEM, y, MARGEM + meia, y);
    doc.line(MARGEM + meia + 12, y, MARGEM + largura, y);
    y += 4.5;
    doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(80);
    texto("Entregue por (nome e data)", MARGEM);
    texto("Recebido por (nome e data)", MARGEM + meia + 12);
  }

  // ─── Rodapé em todas as páginas ───
  const paginas = doc.getNumberOfPages();
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(130);
    const base = alturaPagina - MARGEM + 4;
    doc.text(
      `Pedido nº ${pedido.number} · gerado em ${formatDateTime(agora)} por ${geradoPor}`,
      MARGEM,
      base,
    );
    doc.text(`Página ${p} de ${paginas}`, MARGEM + largura, base, {
      align: "right",
    });
  }

  return doc.output("arraybuffer");
}
