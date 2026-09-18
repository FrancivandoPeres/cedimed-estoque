import { describe, expect, it } from "vitest";
import { buildPositionCode, formatPositionLabel, parsePositionCode } from "./position-code";

describe("buildPositionCode", () => {
  it("monta o código a partir da estrutura física", () => {
    expect(buildPositionCode({ corridor: 1, level: 1, position: 1 })).toBe("C1-A1-P01");
    expect(buildPositionCode({ corridor: 3, level: 2, position: 7 })).toBe("C3-A2-P07");
    expect(buildPositionCode({ corridor: 12, level: 4, position: 120 })).toBe("C12-A4-P120");
  });

  it("aplica o prefixo do estoque quando existe", () => {
    expect(buildPositionCode({ corridor: 1, level: 1, position: 1 }, "rf")).toBe("RF-C1-A1-P01");
  });

  it("rejeita números inválidos", () => {
    expect(() => buildPositionCode({ corridor: 0, level: 1, position: 1 })).toThrow(RangeError);
    expect(() => formatPositionLabel(1.5)).toThrow(RangeError);
  });
});

describe("parsePositionCode", () => {
  it("é o inverso de buildPositionCode", () => {
    expect(parsePositionCode("c4-a2-p06")).toEqual({
      prefix: null,
      corridor: 4,
      level: 2,
      position: 6,
    });
    expect(parsePositionCode("RF-C1-A3-P08")?.prefix).toBe("RF");
  });

  it("retorna null para códigos malformados", () => {
    expect(parsePositionCode("C4-A2")).toBeNull();
    expect(parsePositionCode("C0-A1-P01")).toBeNull();
    expect(parsePositionCode("Paracetamol")).toBeNull();
  });
});
