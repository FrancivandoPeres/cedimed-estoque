import { describe, expect, it } from "vitest";
import { paginaHref } from "./paginacao";

describe("paginaHref", () => {
  it("guarda os filtros que já estavam no endereço", () => {
    const href = paginaHref({ tipo: "ENTRY", usuario: "u1" }, 3, { base: "/movimentacoes" });

    expect(href).toContain("tipo=ENTRY");
    expect(href).toContain("usuario=u1");
    expect(href).toContain("pagina=3");
  });

  /** Senão o endereço acumularia `pagina=1&pagina=2` a cada clique. */
  it("troca a página em vez de empilhar", () => {
    const href = paginaHref({ pagina: "2", tipo: "EXIT" }, 3, { base: "/movimentacoes" });

    expect(href.match(/pagina=/g)).toHaveLength(1);
    expect(href).toContain("pagina=3");
  });

  it("ignora filtro vazio, que só sujaria o endereço", () => {
    const href = paginaHref({ tipo: "", usuario: "  ", medicamento: "m1" }, 2, { base: "/x" });

    expect(href).not.toContain("tipo=");
    expect(href).not.toContain("usuario=");
    expect(href).toContain("medicamento=m1");
  });

  it("leva de volta ao bloco quando a tela tem vários assuntos", () => {
    const href = paginaHref({}, 2, { base: "/usuarios/auditoria", ancora: "historico-dos-nomes" });

    expect(href).toBe("/usuarios/auditoria?pagina=2#historico-dos-nomes");
  });

  it("aceita outra chave, para duas listas na mesma tela não brigarem", () => {
    expect(paginaHref({ pagina: "4" }, 2, { chave: "p2", base: "/x" })).toBe("/x?pagina=4&p2=2");
  });
});
