import { describe, expect, it } from "vitest";
import { baseDaSenha, comecoDaSenha, SEPARADOR } from "./senha-padrao";

/**
 * A senha da casa é ditada no balcão para quem esqueceu a sua. Tudo que este
 * arquivo testa existe para que ela chegue inteira do outro lado.
 */

describe("baseDaSenha", () => {
  it("usa a primeira palavra do nome", () => {
    expect(baseDaSenha("Francivando Souza Peres")).toBe("Francivando");
  });

  it("tira o acento — a senha é digitada, às vezes no celular", () => {
    // Um "é" que o teclado não oferece custa uma segunda ida até a T.I.
    expect(baseDaSenha("José")).toBe("Jose");
    expect(baseDaSenha("Conceição Alves")).toBe("Conceicao");
  });

  it("começa em maiúscula, venha como vier do cadastro", () => {
    expect(baseDaSenha("bruno")).toBe("Bruno");
    expect(baseDaSenha("BRUNO")).toBe("Bruno");
  });

  it("descarta o que não é letra, e só a primeira fica maiúscula", () => {
    // "Anamaria" em vez de "AnaMaria" de propósito: uma maiúscula no meio
    // vira mais uma coisa para explicar ao ditar a senha no balcão.
    expect(baseDaSenha("Ana-Maria")).toBe("Anamaria");
    expect(baseDaSenha("J.P. Santos")).toBe("Jp");
  });

  it("não devolve vazio quando o nome não tem letra nenhuma", () => {
    // Sem isto a senha começaria pelo ano, e o padrão se perderia em silêncio.
    expect(baseDaSenha("")).toBe("Acesso");
    expect(baseDaSenha("123")).toBe("Acesso");
  });
});

describe("comecoDaSenha", () => {
  it("é o nome, o ano e o separador", () => {
    const em2026 = new Date("2026-03-10T12:00:00.000Z");
    expect(comecoDaSenha("Bruno", em2026)).toBe(`Bruno2026${SEPARADOR}`);
  });

  it("acompanha o ano — a senha de 2027 não diz 2026", () => {
    const em2027 = new Date("2027-01-02T12:00:00.000Z");
    expect(comecoDaSenha("Bruno", em2027)).toBe(`Bruno2027${SEPARADOR}`);
  });
});
