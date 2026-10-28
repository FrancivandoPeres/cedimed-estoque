import { describe, expect, it } from "vitest";
import { sessaoVencida } from "./dal";

/**
 * O corte de sessão é o que separa "trocar a senha" de "tirar o acesso".
 *
 * Errar para o lado frouxo deixa a aba de quem saiu da empresa trabalhando;
 * errar para o lado apertado derruba quem não fez nada. Por isso as duas
 * pontas têm teste.
 */

/** Um instante em segundos, como o JWT carimba. */
function segundos(data: Date) {
  return Math.floor(data.getTime() / 1000);
}

const AGORA = new Date("2026-10-28T12:00:00.000Z");
function haMinutos(min: number) {
  return new Date(AGORA.getTime() - min * 60_000);
}

describe("sessaoVencida", () => {
  it("deixa passar quando a conta nunca teve corte", () => {
    expect(sessaoVencida(null, segundos(haMinutos(600)))).toBe(false);
  });

  it("derruba a sessão emitida antes do corte", () => {
    // Entrou de manhã; a T.I. trocou a senha ao meio-dia.
    expect(sessaoVencida(AGORA, segundos(haMinutos(240)))).toBe(true);
  });

  it("deixa passar a sessão emitida depois do corte", () => {
    // A pessoa já entrou com a senha nova: esta sessão é legítima.
    expect(sessaoVencida(haMinutos(10), segundos(AGORA))).toBe(false);
  });

  it("não derruba quem entrou no mesmo segundo da troca", () => {
    // Os dois lados em segundos cheios: no mesmo segundo eles empatam, e
    // empate não vence. É o que protege a sessão recém-criada com a senha nova.
    expect(sessaoVencida(AGORA, segundos(AGORA))).toBe(false);
  });

  it("derruba a sessão do segundo anterior ao corte", () => {
    // Sem folga nenhuma: um segundo de tolerância não protegeria ninguém —
    // só deixaria passar a sessão nascida antes da troca, que é a que precisa
    // cair.
    expect(sessaoVencida(AGORA, segundos(AGORA) - 1)).toBe(true);
  });

  it("derruba cartão sem data de emissão — é de antes deste campo existir", () => {
    // Na dúvida, o lado seguro: pedir para entrar de novo custa um login.
    expect(sessaoVencida(AGORA, undefined)).toBe(true);
  });
});
