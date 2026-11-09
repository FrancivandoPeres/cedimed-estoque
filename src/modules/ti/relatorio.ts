import { formatDocument } from "@/modules/orders/order-schema";
import { formatCnpj } from "@/modules/suppliers/cnpj";
import type {
  ClienteRanking,
  FornecedorRanking,
  SaidaRanking,
} from "./queries";

/**
 * O relatório da operação, montado como tabelas de texto.
 *
 * O desenho do PDF fica no componente que o gera; aqui ficam os números já
 * virados em linhas, porque é isto que vale a pena testar: a ordem das
 * colunas, o que entra em cada uma e o que acontece quando não há dado
 * nenhum. Cercar o jsPDF de teste não provaria nada disso.
 */

export interface TabelaRelatorio {
  titulo: string;
  colunas: string[];
  /** Larguras relativas, somando 1 — o gerador divide a página por elas. */
  pesos: number[];
  linhas: string[][];
  /** Mostrada no lugar da tabela quando não houve movimento no período. */
  vazio: string;
}

const numero = new Intl.NumberFormat("pt-BR");

export function tabelaEntradas(itens: SaidaRanking[]): TabelaRelatorio {
  return {
    titulo: "Top 5 entrada",
    colunas: ["#", "Medicamento", "Código", "Unidades", "Entradas"],
    pesos: [0.05, 0.47, 0.15, 0.18, 0.15],
    linhas: itens.map((item, i) => [
      String(i + 1),
      item.name,
      item.code,
      numero.format(item.units),
      String(item.vezes),
    ]),
    vazio: "Nenhuma entrada registrada no período.",
  };
}

export function tabelaSaidas(itens: SaidaRanking[]): TabelaRelatorio {
  return {
    titulo: "Top 5 saída",
    colunas: ["#", "Medicamento", "Código", "Unidades", "Saídas"],
    pesos: [0.05, 0.47, 0.15, 0.18, 0.15],
    linhas: itens.map((item, i) => [
      String(i + 1),
      item.name,
      item.code,
      numero.format(item.units),
      String(item.vezes),
    ]),
    vazio: "Nenhuma saída registrada no período.",
  };
}

export function tabelaFornecedores(
  itens: FornecedorRanking[],
): TabelaRelatorio {
  return {
    titulo: "Top 5 fornecedores",
    colunas: ["#", "Fornecedor", "CNPJ", "Notas", "Produtos", "Unidades"],
    pesos: [0.05, 0.35, 0.22, 0.12, 0.13, 0.13],
    linhas: itens.map((item, i) => [
      String(i + 1),
      item.name,
      formatCnpj(item.cnpj),
      String(item.notas),
      String(item.produtos),
      numero.format(item.units),
    ]),
    vazio: "Nenhuma nota lançada no período.",
  };
}

/** Para quem mais se entregou: só pedidos concluídos no período. */
export function tabelaClientes(itens: ClienteRanking[]): TabelaRelatorio {
  return {
    titulo: "Top 5 clientes",
    colunas: [
      "#",
      "Cliente",
      "CPF/CNPJ",
      "Pedidos",
      "Medicamentos",
      "Unidades",
    ],
    pesos: [0.05, 0.35, 0.22, 0.11, 0.14, 0.13],
    linhas: itens.map((item, i) => [
      String(i + 1),
      item.name,
      item.document ? formatDocument(item.document) : "-",
      String(item.pedidos),
      String(item.medicamentos),
      numero.format(item.units),
    ]),
    vazio: "Nenhum pedido concluído no período.",
  };
}

/**
 * O nome do arquivo que o dono vai encontrar na pasta de downloads meses
 * depois. Leva a data e a janela porque dois relatórios do mesmo dia, de
 * períodos diferentes, não podem se chamar igual.
 */
export function nomeDoArquivo(dias: number, agora: Date): string {
  const [dia, mes, ano] = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
  })
    .format(agora)
    .split("/");
  return `cedimed-operacao-${ano}-${mes}-${dia}-${dias}dias.pdf`;
}
