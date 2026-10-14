import { describe, expect, it } from "vitest";
import { cnpjDigits, formatCnpj, isValidCnpj } from "./cnpj";

describe("cnpjDigits", () => {
  it("fica só com os números, venha com máscara ou sem", () => {
    expect(cnpjDigits("92.665.611/0001-77")).toBe("92665611000177");
    expect(cnpjDigits("92665611000177")).toBe("92665611000177");
    expect(cnpjDigits(" 11.222.333/0001-81 ")).toBe("11222333000181");
  });
});

describe("formatCnpj", () => {
  it("escreve no formato da nota fiscal", () => {
    expect(formatCnpj("92665611000177")).toBe("92.665.611/0001-77");
    expect(formatCnpj("11.222.333/0001-81")).toBe("11.222.333/0001-81");
  });

  it("devolve o que recebeu quando não dá para formatar", () => {
    expect(formatCnpj("123")).toBe("123");
  });
});

describe("isValidCnpj", () => {
  it("aceita CNPJ real, com máscara ou sem", () => {
    expect(isValidCnpj("92.665.611/0001-77")).toBe(true);
    expect(isValidCnpj("92665611000177")).toBe(true);
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
  });

  it("recusa quando um dígito é trocado", () => {
    expect(isValidCnpj("92.665.611/0001-78")).toBe(false);
    expect(isValidCnpj("11.222.334/0001-81")).toBe(false);
  });

  /**
   * Catorze zeros passam na conta dos dígitos verificadores e não existem na
   * vida real: é o erro que mais aparece quando alguém só quer sair da tela.
   */
  it("recusa os catorze dígitos repetidos", () => {
    expect(isValidCnpj("00000000000000")).toBe(false);
    expect(isValidCnpj("11111111111111")).toBe(false);
  });

  it("recusa quando não são catorze dígitos", () => {
    expect(isValidCnpj("9266561100017")).toBe(false);
    expect(isValidCnpj("926656110001777")).toBe(false);
    expect(isValidCnpj("")).toBe(false);
  });
});
