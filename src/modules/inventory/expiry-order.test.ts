import { describe, expect, it } from "vitest";
import { ordenarPorUrgencia, type VencimentoOrdenavel } from "./expiry-order";

const agora = new Date("2026-10-18T12:00:00Z");

const em = (dias: number) =>
  new Date(agora.getTime() + dias * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

const lote = (extra: Partial<VencimentoOrdenavel>): VencimentoOrdenavel => ({
  medicationName: "Medicamento",
  expiryDate: em(100),
  quantity: 100,
  ...extra,
});

describe("ordenarPorUrgencia", () => {
  /**
   * O que a tela existe para evitar é a perda que ainda dá para evitar. Dois
   * dias para vencer é a linha que precisa de alguém hoje.
   */
  it("o que vence antes vem na frente", () => {
    const r = ordenarPorUrgencia(
      [
        lote({ medicationName: "Faltam 30", expiryDate: em(30) }),
        lote({ medicationName: "Faltam 2", expiryDate: em(2) }),
        lote({ medicationName: "Faltam 90", expiryDate: em(90) }),
      ],
      agora,
    );
    expect(r.map((x) => x.medicationName)).toEqual(["Faltam 2", "Faltam 30", "Faltam 90"]);
  });

  /**
   * O caso que motivou a regra: o topo da tela estava tomado por lotes que
   * venceram há três meses, e "faltam 2 dias" aparecia lá embaixo. Vencido já
   * é perda registrada — o que se faz com ele é descarte, não venda. Urgente é
   * o que ainda dá para salvar.
   */
  it("o que ainda dá tempo vem antes do que já venceu", () => {
    const r = ordenarPorUrgencia(
      [
        lote({ medicationName: "Venceu faz 90 dias", expiryDate: em(-90) }),
        lote({ medicationName: "Vence em 120 dias", expiryDate: em(120) }),
      ],
      agora,
    );
    expect(r.map((x) => x.medicationName)).toEqual(["Vence em 120 dias", "Venceu faz 90 dias"]);
  });

  it("entre os vencidos, o que está parado há mais tempo primeiro", () => {
    const r = ordenarPorUrgencia(
      [
        lote({ medicationName: "Venceu ontem", expiryDate: em(-1) }),
        lote({ medicationName: "Venceu faz 90 dias", expiryDate: em(-90) }),
      ],
      agora,
    );
    expect(r.map((x) => x.medicationName)).toEqual(["Venceu faz 90 dias", "Venceu ontem"]);
  });

  /** Vencendo no mesmo dia, perder 800 unidades dói mais do que perder 9. */
  it("empatados na data, o lote maior pede atenção primeiro", () => {
    const r = ordenarPorUrgencia(
      [
        lote({ medicationName: "Pouco", expiryDate: em(5), quantity: 9 }),
        lote({ medicationName: "Muito", expiryDate: em(5), quantity: 826 }),
      ],
      agora,
    );
    expect(r.map((x) => x.medicationName)).toEqual(["Muito", "Pouco"]);
  });

  it("empatados em tudo, ordem alfabética — nunca sorteio", () => {
    const r = ordenarPorUrgencia(
      [
        lote({ medicationName: "Zinco", expiryDate: em(5) }),
        lote({ medicationName: "Amoxicilina", expiryDate: em(5) }),
      ],
      agora,
    );
    expect(r.map((x) => x.medicationName)).toEqual(["Amoxicilina", "Zinco"]);
  });

  it("vence hoje ainda conta como dá tempo", () => {
    const r = ordenarPorUrgencia(
      [
        lote({ medicationName: "Venceu ontem", expiryDate: em(-1) }),
        lote({ medicationName: "Vence hoje", expiryDate: em(0) }),
      ],
      agora,
    );
    expect(r[0].medicationName).toBe("Vence hoje");
  });

  it("não altera a lista recebida", () => {
    const entrada = [lote({ expiryDate: em(-5) }), lote({ expiryDate: em(5) })];
    const copia = [...entrada];
    ordenarPorUrgencia(entrada, agora);
    expect(entrada).toEqual(copia);
  });
});
