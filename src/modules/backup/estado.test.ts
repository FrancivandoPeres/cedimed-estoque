import { describe, expect, it } from "vitest";
import { classificarIdade, diasDesde, DIAS_EM_DIA, DIAS_PARADA } from "./estado";

const AGORA = new Date("2026-10-28T06:00:00.000Z");

function haDias(dias: number) {
  const data = new Date(AGORA);
  data.setUTCDate(data.getUTCDate() - dias);
  return data;
}

describe("diasDesde", () => {
  it("conta a cópia da madrugada de hoje como zero dia", () => {
    expect(diasDesde(new Date("2026-10-28T03:00:00.000Z"), AGORA)).toBe(0);
  });

  it("conta dias cheios, não arredonda para cima", () => {
    // 47 horas ainda não são dois dias inteiros.
    expect(diasDesde(new Date("2026-10-26T07:00:00.000Z"), AGORA)).toBe(1);
    expect(diasDesde(haDias(9), AGORA)).toBe(9);
  });
});

describe("classificarIdade", () => {
  it("fica em dia dentro da folga do agendador", () => {
    expect(classificarIdade(0)).toBe("em-dia");
    expect(classificarIdade(DIAS_EM_DIA)).toBe("em-dia");
  });

  it("avisa de atraso antes de chamar de parada", () => {
    expect(classificarIdade(DIAS_EM_DIA + 1)).toBe("atrasada");
    expect(classificarIdade(DIAS_PARADA - 1)).toBe("atrasada");
  });

  it("chama de parada ao encostar nos dias que suspendem o banco", () => {
    expect(classificarIdade(DIAS_PARADA)).toBe("parada");
    expect(classificarIdade(90)).toBe("parada");
  });
});
