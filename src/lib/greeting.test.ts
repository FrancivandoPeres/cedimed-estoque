import { describe, expect, it } from "vitest";
import { greetingFor, PHRASES, phraseFor } from "./greeting";

describe("greetingFor", () => {
  it("acerta o período pelo relógio do galpão, não pelo do servidor", () => {
    // O servidor da Vercel roda em UTC; o galpão, três horas atrás.
    expect(greetingFor(new Date("2026-10-16T12:00:00Z"))).toBe("Bom dia"); // 09h
    expect(greetingFor(new Date("2026-10-16T18:00:00Z"))).toBe("Boa tarde"); // 15h
    expect(greetingFor(new Date("2026-10-16T23:00:00Z"))).toBe("Boa noite"); // 20h
  });

  it("madrugada é boa noite, não bom dia", () => {
    expect(greetingFor(new Date("2026-10-16T06:00:00Z"))).toBe("Boa noite"); // 03h
    expect(greetingFor(new Date("2026-10-16T09:00:00Z"))).toBe("Bom dia"); // 06h
  });
});

describe("phraseFor", () => {
  const dia = new Date("2026-10-16T12:00:00Z");

  it("entrega sempre uma frase do repertório", () => {
    expect(PHRASES).toContain(phraseFor("gugu", dia));
  });

  it("é a mesma para a mesma pessoa no mesmo dia", () => {
    const manha = new Date("2026-10-16T11:00:00Z"); // 08h
    const tarde = new Date("2026-10-16T20:00:00Z"); // 17h
    expect(phraseFor("gugu", manha)).toBe(phraseFor("gugu", tarde));
  });

  /**
   * O dia vira à meia-noite de Brasília. Sem isso a frase trocaria às 21h, no
   * meio do turno da noite, e a pessoa veria duas no mesmo expediente.
   */
  it("o dia vira à meia-noite do galpão, não à do servidor", () => {
    const vinteEUma = new Date("2026-10-16T23:30:00Z"); // 20h30 do dia 16
    const vinteETres = new Date("2026-10-17T02:00:00Z"); // 23h do dia 16
    expect(phraseFor("gugu", vinteEUma)).toBe(phraseFor("gugu", vinteETres));

    const dezessete = new Date("2026-10-17T12:00:00Z"); // 09h do dia 17
    expect(phraseFor("gugu", dezessete)).not.toBe(phraseFor("gugu", vinteEUma));
  });

  it("varia ao longo dos dias para a mesma pessoa", () => {
    const frases = new Set(
      Array.from({ length: 30 }, (_, i) =>
        phraseFor("gugu", new Date(Date.UTC(2026, 9, 16 + i, 12))),
      ),
    );
    expect(frases.size).toBeGreaterThanOrEqual(10);
  });

  it("varia entre pessoas no mesmo dia", () => {
    const frases = new Set(
      Array.from({ length: 30 }, (_, i) => phraseFor(`pessoa-${i}`, dia)),
    );
    expect(frases.size).toBeGreaterThanOrEqual(10);
  });
});

describe("repertório", () => {
  it("tem frases o bastante para não repetir dentro do mês", () => {
    expect(PHRASES.length).toBeGreaterThanOrEqual(30);
  });

  it("nenhuma frase começa com saudação, que já vem antes dela", () => {
    for (const frase of PHRASES) {
      expect(frase).not.toMatch(/^(bom dia|boa tarde|boa noite)/i);
    }
  });
});
