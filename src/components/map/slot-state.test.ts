import { describe, expect, it } from "vitest";
import type { MapPosition } from "@/modules/warehouse/map-types";
import { describePosition, isHeld, slotTone } from "./slot-state";

const posicao = (extra: Partial<MapPosition> = {}): MapPosition => ({
  id: "p1",
  number: 1,
  code: "C1-A1-P01",
  sector: "Analgésicos",
  status: "ACTIVE",
  itemCount: 1,
  medicationCount: 1,
  units: 200,
  heldUnits: 0,
  expiry: "OK",
  ...extra,
});

describe("isHeld", () => {
  it("é retida quando há unidades que não podem sair", () => {
    expect(isHeld(posicao({ heldUnits: 50 }))).toBe(true);
    expect(isHeld(posicao({ heldUnits: 0 }))).toBe(false);
  });

  it("posição vazia nunca é retida", () => {
    expect(isHeld(posicao({ itemCount: 0, units: 0, heldUnits: 0 }))).toBe(false);
  });
});

describe("describePosition", () => {
  /**
   * Esta frase é o que o leitor de tela anuncia e o que aparece ao passar o
   * mouse. Sem a retenção escrita aqui, quem não enxerga a marca não tem como
   * saber que o lote não pode sair.
   */
  it("avisa quando parte do estoque não pode sair", () => {
    const texto = describePosition(posicao({ units: 200, heldUnits: 50 }));
    expect(texto).toContain("50");
    expect(texto).toMatch(/n[ãa]o podem? sair/i);
  });

  it("avisa quando a posição inteira está retida", () => {
    const texto = describePosition(posicao({ units: 200, heldUnits: 200 }));
    expect(texto).toMatch(/tudo retido/i);
  });

  it("não fala de retenção quando tudo está liberado", () => {
    expect(describePosition(posicao({ heldUnits: 0 }))).not.toMatch(/retid|não pode sair/i);
  });

  it("a cor continua sendo a da validade, não a da retenção", () => {
    // Um lote retido e perto de vencer segue mostrando a urgência da validade:
    // retenção é motivo para não tirar, validade é motivo para agir.
    expect(slotTone(posicao({ heldUnits: 200, expiry: "CRITICAL" }))).toBe("CRITICAL");
    expect(slotTone(posicao({ heldUnits: 200, expiry: "OK" }))).toBe("stocked");
  });
});
