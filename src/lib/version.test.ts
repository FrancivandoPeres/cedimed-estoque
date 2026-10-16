import { describe, expect, it } from "vitest";
import { shouldNotifyUpdate } from "./version";

describe("shouldNotifyUpdate", () => {
  it("avisa quando a versão no servidor mudou", () => {
    expect(shouldNotifyUpdate("abc123", "def456")).toBe(true);
  });

  it("fica quieto quando é a mesma versão", () => {
    expect(shouldNotifyUpdate("abc123", "abc123")).toBe(false);
  });

  /**
   * Em desenvolvimento não existe versão de deploy. Sem esta regra, o aviso
   * apareceria o tempo todo na máquina de quem está programando — e aí ninguém
   * confia nele quando aparecer de verdade.
   */
  it("fica quieto quando alguma das versões não existe", () => {
    expect(shouldNotifyUpdate(null, "def456")).toBe(false);
    expect(shouldNotifyUpdate("abc123", null)).toBe(false);
    expect(shouldNotifyUpdate(null, null)).toBe(false);
    expect(shouldNotifyUpdate("", "def456")).toBe(false);
    expect(shouldNotifyUpdate("abc123", "")).toBe(false);
  });
});
