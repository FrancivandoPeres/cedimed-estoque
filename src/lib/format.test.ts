import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatIsoDate, formatNumber, plural } from "./format";

describe("formatDateTime", () => {
  /**
   * O servidor da Vercel roda em UTC. Sem fuso fixo, este mesmo instante
   * apareceria como 23:14 para quem confere a remessa em Brasília.
   *
   * Cuidado ao ler uma falha aqui: numa máquina já no fuso de Brasília o
   * teste passa mesmo sem a correção. Quem pega a regressão de verdade é um
   * ambiente em UTC.
   */
  it("mostra a hora do galpão, não a do servidor", () => {
    expect(formatDateTime(new Date("2026-10-14T23:14:00Z"))).toBe("14/10/2026, 20:14");
  });

  it("vira o dia na hora certa: 00h30 em Brasília ainda é dia 14", () => {
    // 15/10 03:30 UTC = 15/10 00:30 em Brasília.
    expect(formatDateTime(new Date("2026-10-15T03:30:00Z"))).toBe("15/10/2026, 00:30");
    // 15/10 01:00 UTC ainda é 14/10 22:00 no galpão.
    expect(formatDateTime(new Date("2026-10-15T01:00:00Z"))).toBe("14/10/2026, 22:00");
  });
});

describe("formatDate", () => {
  it("usa o fuso do galpão também quando mostra só o dia", () => {
    // 15/10 01:00 UTC ainda é dia 14 em Brasília.
    expect(formatDate(new Date("2026-10-15T01:00:00Z"))).toBe("14/10/2026");
    expect(formatDate(new Date("2026-10-15T03:30:00Z"))).toBe("15/10/2026");
  });
});

describe("formatIsoDate", () => {
  it("não converte fuso: a validade é o dia impresso na caixa", () => {
    expect(formatIsoDate("2027-08-31")).toBe("31/08/2027");
    expect(formatIsoDate("2027-01-01")).toBe("01/01/2027");
  });
});

describe("formatNumber e plural", () => {
  it("escreve número grande no formato brasileiro", () => {
    expect(formatNumber(1060)).toBe("1.060");
  });

  it("concorda o singular com o número", () => {
    expect(plural(1, "lote", "lotes")).toBe("1 lote");
    expect(plural(3, "lote", "lotes")).toBe("3 lotes");
  });
});
