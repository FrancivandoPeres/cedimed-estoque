import { describe, expect, it } from "vitest";
import * as z from "zod";
import { RegisterStockSchema } from "./register-schema";

const valid = {
  name: " Paracetamol 500mg ",
  invoiceNumber: " 128449 ",
  invoiceSeries: " 1 ",
  supplierName: " Dimed S/A Distribuidora ",
  supplierCnpj: "92.665.611/0001-77",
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
      invoiceNumber: "128449",
      invoiceSeries: "1",
      supplierName: "Dimed S/A Distribuidora",
      supplierCnpj: "92665611000177",
      batchNumber: "L2401",
      quantity: 120,
      expiryDate: "2027-05-10",
      positionId: "pos-1",
      status: "AVAILABLE",
      notes: null,
    });
  });

  it("exige a nota fiscal: sem ela não entra remessa", () => {
    expect(errorsFor({ ...valid, invoiceNumber: "" }).invoiceNumber).toEqual([
      "Informe o número.",
    ]);
    expect(errorsFor({ ...valid, invoiceSeries: "" }).invoiceSeries).toEqual([
      "Informe a série.",
    ]);
  });

  /**
   * Campo removido do formulário chega como `undefined`, não como texto vazio.
   * Sem mensagem própria, o Zod responde em inglês na cara de quem cadastra.
   */
  it("fala português quando o campo nem chega", () => {
    const semNada = {
      ...valid,
      invoiceNumber: undefined,
      invoiceSeries: undefined,
      supplierName: undefined,
      supplierCnpj: undefined,
    };
    expect(errorsFor(semNada)).toMatchObject({
      invoiceNumber: ["Informe o número."],
      invoiceSeries: ["Informe a série."],
      supplierName: ["Informe o nome do fornecedor."],
      supplierCnpj: ["Informe o CNPJ do fornecedor."],
    });
  });

  it("aceita só dígitos no número e na série", () => {
    expect(errorsFor({ ...valid, invoiceNumber: "12A449" }).invoiceNumber).toEqual([
      "Use só números, como está impresso na nota.",
    ]);
    expect(errorsFor({ ...valid, invoiceSeries: "s1" }).invoiceSeries).toEqual([
      "Use só números, como está impresso na nota.",
    ]);
  });

  it("tira os zeros à esquerda: 000128449 e 128449 são a mesma nota", () => {
    const parsed = RegisterStockSchema.parse({
      ...valid,
      invoiceNumber: "000128449",
      invoiceSeries: "001",
    });
    expect(parsed.invoiceNumber).toBe("128449");
    expect(parsed.invoiceSeries).toBe("1");
  });

  it("exige o fornecedor: sem ele não entra remessa", () => {
    expect(errorsFor({ ...valid, supplierName: "" }).supplierName).toEqual([
      "Informe o nome do fornecedor.",
    ]);
    expect(errorsFor({ ...valid, supplierCnpj: "" }).supplierCnpj).toEqual([
      "Informe o CNPJ do fornecedor.",
    ]);
  });

  it("recusa CNPJ que não fecha os dígitos verificadores", () => {
    expect(errorsFor({ ...valid, supplierCnpj: "92.665.611/0001-78" }).supplierCnpj).toEqual([
      "CNPJ inválido. Confira os dígitos impressos na nota.",
    ]);
    expect(errorsFor({ ...valid, supplierCnpj: "00.000.000/0000-00" }).supplierCnpj).toEqual([
      "CNPJ inválido. Confira os dígitos impressos na nota.",
    ]);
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
