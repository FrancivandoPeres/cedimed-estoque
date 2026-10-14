import { describe, expect, it } from "vitest";
import { cleanSupplierName, supplierSearchName } from "./name";

describe("cleanSupplierName", () => {
  it("tira espaços sobrando sem mexer no resto", () => {
    expect(cleanSupplierName("  Dimed   S/A  Distribuidora ")).toBe("Dimed S/A Distribuidora");
  });
});

describe("supplierSearchName", () => {
  it("ignora acento, caixa e espaço — quem digita no galpão não acentua", () => {
    expect(supplierSearchName("Farmácia Comercial LTDA")).toBe("farmacia comercial ltda");
    expect(supplierSearchName("FARMACIA  COMERCIAL LTDA")).toBe("farmacia comercial ltda");
  });
});
