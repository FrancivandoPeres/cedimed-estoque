import { describe, expect, it } from "vitest";
import {
  nomeDoArquivo,
  tabelaClientes,
  tabelaEntradas,
  tabelaFornecedores,
  tabelaSaidas,
} from "./relatorio";

const med = (extra = {}) => ({
  medicationId: "m1",
  name: "Amoxicilina 500mg",
  code: "MED-04",
  units: 1479,
  vezes: 2,
  ...extra,
});

const fornecedor = (extra = {}) => ({
  supplierId: "f1",
  name: "Panpharma Distribuidora",
  cnpj: "11222333000181",
  notas: 6,
  produtos: 32,
  units: 16037,
  ...extra,
});

describe("tabelaEntradas", () => {
  it("numera as linhas e formata o milhar como o brasileiro lê", () => {
    const t = tabelaEntradas([med()]);
    expect(t.linhas[0]).toEqual([
      "1",
      "Amoxicilina 500mg",
      "MED-04",
      "1.479",
      "2",
    ]);
  });

  it("as larguras das colunas somam a página inteira", () => {
    const t = tabelaEntradas([med()]);
    expect(t.pesos).toHaveLength(t.colunas.length);
    expect(t.pesos.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
  });

  /**
   * Papel em branco no meio do relatório faria quem lê achar que o sistema
   * falhou. A frase diz que não houve movimento, que é outra coisa.
   */
  it("sem dado nenhum, sobra a frase e não um buraco", () => {
    const t = tabelaEntradas([]);
    expect(t.linhas).toHaveLength(0);
    expect(t.vazio).toMatch(/nenhuma entrada/i);
  });
});

describe("tabelaSaidas", () => {
  it("é entrada virada para o outro lado, e diz isso na coluna", () => {
    const entrada = tabelaEntradas([med()]);
    const saida = tabelaSaidas([med()]);
    expect(entrada.colunas.at(-1)).toBe("Entradas");
    expect(saida.colunas.at(-1)).toBe("Saídas");
    expect(saida.titulo).toBe("Top 5 saída");
  });

  it("a frase de vazio fala de saída, não de entrada", () => {
    expect(tabelaSaidas([]).vazio).toMatch(/nenhuma saída/i);
  });
});

describe("tabelaFornecedores", () => {
  it("mostra notas, produtos e unidades — as três medidas do ranking", () => {
    const t = tabelaFornecedores([fornecedor()]);
    expect(t.colunas).toEqual([
      "#",
      "Fornecedor",
      "CNPJ",
      "Notas",
      "Produtos",
      "Unidades",
    ]);
    expect(t.linhas[0]).toEqual([
      "1",
      "Panpharma Distribuidora",
      "11.222.333/0001-81",
      "6",
      "32",
      "16.037",
    ]);
  });

  it("as larguras das colunas somam a página inteira", () => {
    const t = tabelaFornecedores([fornecedor()]);
    expect(t.pesos).toHaveLength(t.colunas.length);
    expect(t.pesos.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
  });
});

describe("nomeDoArquivo", () => {
  /**
   * O ano primeiro para os relatórios se ordenarem sozinhos na pasta de
   * downloads, e a janela no nome porque dois do mesmo dia, de períodos
   * diferentes, não podem se chamar igual.
   */
  it("leva a data e a janela, com o ano na frente", () => {
    const nome = nomeDoArquivo(30, new Date("2026-10-18T15:00:00Z"));
    expect(nome).toBe("cedimed-operacao-2026-10-18-30dias.pdf");
  });

  it("janelas diferentes no mesmo dia não se atropelam", () => {
    const agora = new Date("2026-10-18T15:00:00Z");
    expect(nomeDoArquivo(30, agora)).not.toBe(nomeDoArquivo(90, agora));
  });

  /**
   * Meia-noite e meia em São Paulo ainda é dia 18, mas já é dia 19 em UTC.
   * Sem o fuso fixo, o relatório sairia datado de amanhã.
   */
  it("usa o fuso do galpão, não o do servidor", () => {
    expect(nomeDoArquivo(30, new Date("2026-10-19T02:30:00Z"))).toContain(
      "2026-10-18",
    );
  });
});

describe("tabelaClientes", () => {
  const cliente = (extra = {}) => ({
    customerId: "c1",
    name: "Clínica Bem Estar",
    document: "11222333000181",
    units: 1198,
    pedidos: 2,
    medicamentos: 3,
    ...extra,
  });

  it("mostra pedidos, medicamentos e unidades, com o documento formatado", () => {
    const t = tabelaClientes([
      cliente(),
      cliente({ customerId: "c2", name: "Maria", document: "61903848385" }),
    ]);
    expect(t.colunas).toEqual([
      "#",
      "Cliente",
      "CPF/CNPJ",
      "Pedidos",
      "Medicamentos",
      "Unidades",
    ]);
    expect(t.linhas[0]).toEqual([
      "1",
      "Clínica Bem Estar",
      "11.222.333/0001-81",
      "2",
      "3",
      "1.198",
    ]);
    expect(t.linhas[1][2]).toBe("619.038.483-85");
  });

  it("cliente sem documento ganha um traço, não um buraco", () => {
    expect(tabelaClientes([cliente({ document: null })]).linhas[0][2]).toBe(
      "-",
    );
  });

  it("as larguras das colunas somam a página inteira", () => {
    const t = tabelaClientes([cliente()]);
    expect(t.pesos).toHaveLength(t.colunas.length);
    expect(t.pesos.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
  });

  it("sem pedido concluído, sobra a frase", () => {
    const t = tabelaClientes([]);
    expect(t.linhas).toEqual([]);
    expect(t.vazio).toBe("Nenhum pedido concluído no período.");
  });
});
