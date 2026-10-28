import { describe, expect, it } from "vitest";
import { type CopiaRemota, DIAS_INTEIROS, planejarRetencao } from "./retencao";

const HOJE = new Date("2026-10-28T06:00:00.000Z");

function copiaDe(diasAtras: number): CopiaRemota {
  const criadaEm = new Date(HOJE);
  criadaEm.setUTCDate(criadaEm.getUTCDate() - diasAtras);
  return {
    caminho: `copias/cedimed-${criadaEm.toISOString().slice(0, 10)}.json.gz`,
    criadaEm,
    tamanho: 44_000,
  };
}

/** Uma cópia por dia, como o agendador produz. */
function umaPorDia(dias: number) {
  return Array.from({ length: dias }, (_, i) => copiaDe(i));
}

function mes(copia: CopiaRemota) {
  return copia.criadaEm.toISOString().slice(0, 7);
}

describe("planejarRetencao", () => {
  it("não apaga nada enquanto as cópias são recentes", () => {
    const { manter, apagar } = planejarRetencao(umaPorDia(DIAS_INTEIROS), HOJE);

    expect(apagar).toEqual([]);
    expect(manter).toHaveLength(DIAS_INTEIROS);
  });

  it("guarda todo dia do último mês, mesmo com anos de histórico", () => {
    const { manter } = planejarRetencao(umaPorDia(400), HOJE);
    const recentes = manter.filter((c) => c.criadaEm >= copiaDe(DIAS_INTEIROS - 1).criadaEm);

    expect(recentes).toHaveLength(DIAS_INTEIROS);
  });

  it("passado o mês, guarda uma só de cada mês — e é a mais recente dele", () => {
    const todas = umaPorDia(400);
    const { manter } = planejarRetencao(todas, HOJE);

    const antigas = manter.filter((c) => c.criadaEm < copiaDe(DIAS_INTEIROS).criadaEm);
    const meses = antigas.map(mes);

    // Nenhum mês aparece duas vezes.
    expect(new Set(meses).size).toBe(meses.length);

    // E a guardada é a mais nova daquele mês entre todas as que existiam.
    for (const guardada of antigas) {
      const doMesmoMes = todas.filter((c) => mes(c) === mes(guardada));
      const maisNova = doMesmoMes.reduce((a, b) => (a.criadaEm > b.criadaEm ? a : b));
      expect(guardada.caminho).toBe(maisNova.caminho);
    }
  });

  it("apaga o que passou de um ano", () => {
    const { manter, apagar } = planejarRetencao(umaPorDia(400), HOJE);
    const umAnoAtras = copiaDe(365).criadaEm;

    expect(manter.every((c) => c.criadaEm >= umAnoAtras)).toBe(true);
    expect(apagar.some((c) => c.criadaEm < umAnoAtras)).toBe(true);
  });

  it("toda cópia tem destino: nenhuma fica sem decisão nem em dois lugares", () => {
    const todas = umaPorDia(400);
    const { manter, apagar } = planejarRetencao(todas, HOJE);

    expect(manter.length + apagar.length).toBe(todas.length);
    const caminhos = new Set([...manter, ...apagar].map((c) => c.caminho));
    expect(caminhos.size).toBe(todas.length);
  });

  it("aguenta o dia em que o agendador rodou duas vezes", () => {
    const duasNoMesmoDia = [copiaDe(200), { ...copiaDe(200), caminho: "copias/outra.json.gz" }];
    const { manter, apagar } = planejarRetencao(duasNoMesmoDia, HOJE);

    // Mesmo mês, fora da janela diária: uma fica, a outra sai.
    expect(manter).toHaveLength(1);
    expect(apagar).toHaveLength(1);
  });

  it("não quebra sem cópia nenhuma", () => {
    expect(planejarRetencao([], HOJE)).toEqual({ manter: [], apagar: [] });
  });
});
