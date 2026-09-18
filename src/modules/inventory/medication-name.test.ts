import { describe, expect, it } from "vitest";
import { cleanMedicationName, medicationSearchName, nextMedicationCode } from "./medication-name";

describe("medicationSearchName", () => {
  it("considera iguais nomes que só diferem em acento, caixa e espaços", () => {
    const key = medicationSearchName("Paracetamol 500mg");
    expect(medicationSearchName("  paracetamol   500MG ")).toBe(key);
    expect(medicationSearchName("Paracetamol 500 mg")).toBe(key);
    expect(medicationSearchName("Ácido Acetilsalicílico")).toBe("acido acetilsalicilico");
  });

  it("mantém diferentes as dosagens diferentes", () => {
    expect(medicationSearchName("Paracetamol 500mg")).not.toBe(medicationSearchName("Paracetamol 250mg"));
  });

  it("limpa o nome exibido sem mudar acentos nem caixa", () => {
    expect(cleanMedicationName("  Ácido   Fólico ")).toBe("Ácido Fólico");
  });
});

describe("nextMedicationCode", () => {
  it("continua a sequência a partir do maior código", () => {
    expect(nextMedicationCode(["MED-01", "MED-04", "MED-02"])).toBe("MED-05");
    expect(nextMedicationCode(["MED-99"])).toBe("MED-100");
  });

  it("começa em MED-01 e ignora códigos fora do padrão", () => {
    expect(nextMedicationCode([])).toBe("MED-01");
    expect(nextMedicationCode(["ABC-9", "MED-X"])).toBe("MED-01");
  });
});
