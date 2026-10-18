import { describe, expect, it } from "vitest";
import { ordenarRetidos, type RetidoOrdenavel } from "./held-order";

const agora = new Date("2026-10-18T12:00:00Z");

/** Data a N dias de hoje, em ISO, para escrever os casos sem contar no dedo. */
const em = (dias: number) =>
  new Date(agora.getTime() + dias * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

const lote = (extra: Partial<RetidoOrdenavel>): RetidoOrdenavel => ({
  medicationName: "Medicamento",
  expiryDate: em(400),
  quantity: 100,
  status: "QUARANTINE",
  ...extra,
});

describe("ordenarRetidos", () => {
  /**
   * A validade é o relógio que não para. Um lote retido que vence semana que
   * vem precisa de decisão antes de um que vence em 2029, independentemente
   * de como está marcado.
   */
  it("o que vence antes vem primeiro", () => {
    const r = ordenarRetidos(
      [
        lote({ medicationName: "Vence longe", expiryDate: em(900) }),
        lote({ medicationName: "Já venceu", expiryDate: em(-5) }),
        lote({ medicationName: "Vence logo", expiryDate: em(20) }),
      ],
      agora,
    );
    expect(r.map((x) => x.medicationName)).toEqual(["Já venceu", "Vence logo", "Vence longe"]);
  });

  /**
   * Dentro da mesma urgência, quarentena na frente: é o lote que ainda pode
   * ser liberado e voltar a circular. Bloqueado é avaria ou recall — não vai
   * sair pela porta da frente, vai para descarte.
   */
  it("na mesma urgência, quarentena vem antes de bloqueado", () => {
    // Ambos na faixa Alerta (31 a 60 dias), então é a situação que desempata
    // — e ela ganha da data: a quarentena vence depois e mesmo assim sobe.
    const r = ordenarRetidos(
      [
        lote({ medicationName: "Bloqueado", expiryDate: em(40), status: "BLOCKED" }),
        lote({ medicationName: "Quarentena", expiryDate: em(50), status: "QUARANTINE" }),
      ],
      agora,
    );
    expect(r.map((x) => x.medicationName)).toEqual(["Quarentena", "Bloqueado"]);
  });

  /**
   * Mas a situação não atropela a urgência: um bloqueado vencido vem antes de
   * uma quarentena que vence daqui a dois anos. Senão a tela esconderia o
   * caso mais grave atrás da regra de desempate.
   */
  it("a situação não passa na frente da urgência", () => {
    const r = ordenarRetidos(
      [
        lote({ medicationName: "Quarentena tranquila", expiryDate: em(800) }),
        lote({ medicationName: "Bloqueado vencido", expiryDate: em(-1), status: "BLOCKED" }),
      ],
      agora,
    );
    expect(r[0].medicationName).toBe("Bloqueado vencido");
  });

  it("empatados na urgência e na situação, o que vence antes vem primeiro", () => {
    const r = ordenarRetidos(
      [
        lote({ medicationName: "Depois", expiryDate: em(50) }),
        lote({ medicationName: "Antes", expiryDate: em(35) }),
      ],
      agora,
    );
    expect(r.map((x) => x.medicationName)).toEqual(["Antes", "Depois"]);
  });

  it("empatados até na data, o que tem mais unidades pesa mais", () => {
    const r = ordenarRetidos(
      [
        lote({ medicationName: "Pouco", expiryDate: em(60), quantity: 10 }),
        lote({ medicationName: "Muito", expiryDate: em(60), quantity: 900 }),
      ],
      agora,
    );
    expect(r.map((x) => x.medicationName)).toEqual(["Muito", "Pouco"]);
  });

  it("empatados em tudo, ordem alfabética — nunca sorteio", () => {
    const r = ordenarRetidos(
      [
        lote({ medicationName: "Zinco", expiryDate: em(60) }),
        lote({ medicationName: "Amoxicilina", expiryDate: em(60) }),
      ],
      agora,
    );
    expect(r.map((x) => x.medicationName)).toEqual(["Amoxicilina", "Zinco"]);
  });

  it("não altera a lista recebida", () => {
    const entrada = [lote({ medicationName: "B", expiryDate: em(10) }), lote({ medicationName: "A", expiryDate: em(5) })];
    const copia = [...entrada];
    ordenarRetidos(entrada, agora);
    expect(entrada).toEqual(copia);
  });
});
