import { describe, expect, it } from "vitest";
import { ACCOUNT_NAME_MAX_LENGTH, AccountNameValue } from "./account-name";

/**
 * Duas telas escrevem o nome do cadastro: a pessoa, em Meu perfil, e a T.I.,
 * quando corrige. Estes testes são o contrato que as duas cumprem — sem eles,
 * a mesma digitação poderia passar num caminho e ser recusada no outro.
 */

function valida(entrada: unknown) {
  return AccountNameValue.safeParse(entrada);
}

describe("AccountNameValue", () => {
  it("aceita um nome completo brasileiro", () => {
    const r = valida("Francivando Souza Peres");
    expect(r.success && r.data).toBe("Francivando Souza Peres");
  });

  it("junta os espaços sobrando em vez de recusar", () => {
    // Quem cola de outro lugar traz espaço duplo; recusar por isso seria
    // devolver trabalho de digitação a quem só quer preencher o cadastro.
    const r = valida("  Ana   Maria   Souza  ");
    expect(r.success && r.data).toBe("Ana Maria Souza");
  });

  it("recusa o campo vazio", () => {
    expect(valida("").success).toBe(false);
    expect(valida("   ").success).toBe(false);
  });

  it("recusa o que não tem letra nenhuma", () => {
    // É o nome que assina uma movimentação: "123" não aponta para ninguém.
    expect(valida("123").success).toBe(false);
    expect(valida("---").success).toBe(false);
  });

  it("aceita acento e hífen, que nome de gente tem", () => {
    expect(valida("Conceição D'Ávila-Santos").success).toBe(true);
  });

  it("recusa o que não cabe, em vez de cortar escondido", () => {
    // Cortar calado gravaria um nome que a pessoa não escreveu.
    const longo = "a".repeat(ACCOUNT_NAME_MAX_LENGTH + 1);
    const r = valida(longo);
    expect(r.success).toBe(false);
    expect(valida("a".repeat(ACCOUNT_NAME_MAX_LENGTH)).success).toBe(true);
  });
});
