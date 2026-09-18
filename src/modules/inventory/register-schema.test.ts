import { describe, expect, it } from "vitest";
import * as z from "zod";
import { RegisterStockSchema } from "./register-schema";

const valid = {
  name: " Paracetamol 500mg ",
  batchNumber: "l2401",
  quantity: "120",
  expiryDate: "2027-05-10",
  positionId: "pos-1",
  status: "AVAILABLE",
  notes: "",
};

const errorsFor = (input: Record<string, unknown>) => {
  const result = RegisterStockSchema.safeParse(input);
  return result.success ? {} : z.flattenError(result.error).fieldErrors;
};

describe("RegisterStockSchema", () => {
  it("normaliza os valores do formulário", () => {
    expect(RegisterStockSchema.parse(valid)).toEqual({
      name: "Paracetamol 500mg",
      medicationId: undefined,
      batchNumber: "L2401",
      quantity: 120,
      expiryDate: "2027-05-10",
      positionId: "pos-1",
      status: "AVAILABLE",
      notes: null,
    });
  });

  it("pede a quantidade quando o campo está vazio", () => {
    expect(errorsFor({ ...valid, quantity: "" }).quantity).toEqual(["Informe a quantidade."]);
    expect(errorsFor({ ...valid, quantity: "0" }).quantity).toEqual([
      "A quantidade deve ser maior que zero.",
    ]);
    expect(errorsFor({ ...valid, quantity: "2.5" }).quantity).toEqual([
      "A quantidade deve ser um número inteiro.",
    ]);
  });

  it("recusa datas inexistentes e localização ausente", () => {
    expect(errorsFor({ ...valid, expiryDate: "2027-02-30" }).expiryDate).toEqual([
      "Data de validade inválida.",
    ]);
    expect(errorsFor({ ...valid, positionId: "" }).positionId).toEqual([
      "Escolha corredor, andar e posição.",
    ]);
  });
});
