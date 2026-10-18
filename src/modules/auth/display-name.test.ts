import { describe, expect, it } from "vitest";
import {
  cleanDisplayName,
  DISPLAY_NAME_MAX_LENGTH,
  DisplayNameSchema,
  treatmentName,
} from "./display-name";

describe("cleanDisplayName", () => {
  it("tira espaço sobrando", () => {
    expect(cleanDisplayName("  Bruno  ")).toBe("Bruno");
    expect(cleanDisplayName("Ana   Paula")).toBe("Ana Paula");
  });

  it("campo vazio devolve nulo — é assim que a pessoa volta ao nome da conta", () => {
    expect(cleanDisplayName("")).toBeNull();
    expect(cleanDisplayName("    ")).toBeNull();
  });

  it("corta no limite que cabe no menu", () => {
    const longo = "a".repeat(DISPLAY_NAME_MAX_LENGTH + 10);
    expect(cleanDisplayName(longo)?.length).toBe(DISPLAY_NAME_MAX_LENGTH);
  });
});

describe("treatmentName", () => {
  /**
   * É esta função que decide o nome que o galpão inteiro vê. Sem ela, quem
   * nunca escolheu um nome apareceria em branco.
   */
  it("usa o nome escolhido quando existe", () => {
    expect(treatmentName({ name: "Bruno Alves", displayName: "Gugu" })).toBe("Gugu");
  });

  it("cai no nome da conta quando a pessoa ainda não escolheu", () => {
    expect(treatmentName({ name: "Bruno Alves", displayName: null })).toBe("Bruno Alves");
  });
});

describe("DisplayNameSchema", () => {
  it("aceita um nome comum", () => {
    const parsed = DisplayNameSchema.safeParse({ displayName: " Francivando " });
    expect(parsed.success && parsed.data.displayName).toBe("Francivando");
  });

  it("aceita vazio: é como se tira o apelido", () => {
    const parsed = DisplayNameSchema.safeParse({ displayName: "" });
    expect(parsed.success && parsed.data.displayName).toBeNull();
  });

  it("recusa uma letra só — ninguém chama ninguém assim", () => {
    const parsed = DisplayNameSchema.safeParse({ displayName: "F" });
    expect(parsed.success).toBe(false);
  });

  it("recusa sinais sem letra nenhuma", () => {
    const parsed = DisplayNameSchema.safeParse({ displayName: "--" });
    expect(parsed.success).toBe(false);
  });

  it("recusa nome maior que o limite em vez de cortar escondido", () => {
    const parsed = DisplayNameSchema.safeParse({
      displayName: "a".repeat(DISPLAY_NAME_MAX_LENGTH + 1),
    });
    expect(parsed.success).toBe(false);
  });
});
