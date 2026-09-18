import { describe, expect, it } from "vitest";
import {
  addDaysIso,
  daysUntilExpiry,
  describeDaysUntilExpiry,
  expiryThresholds,
  getExpiryState,
  todayIso,
  worstExpiryState,
} from "./expiry";

const now = new Date(2026, 8, 16); // 16/09/2026, horário local
const inDays = (days: number) => addDaysIso("2026-09-16", days);

describe("getExpiryState", () => {
  it.each([
    [-1, "EXPIRED"],
    [0, "CRITICAL"],
    [30, "CRITICAL"],
    [31, "WARNING"],
    [60, "WARNING"],
    [61, "ATTENTION"],
    [120, "ATTENTION"],
    [121, "OK"],
  ])("com %i dias até o vencimento é %s", (days, state) => {
    expect(getExpiryState(inDays(days), now)).toBe(state);
  });
});

describe("worstExpiryState", () => {
  it("escolhe a situação mais grave", () => {
    expect(worstExpiryState(["OK", "WARNING", "ATTENTION"])).toBe("WARNING");
    expect(worstExpiryState(["CRITICAL", "EXPIRED"])).toBe("EXPIRED");
    expect(worstExpiryState([])).toBe("OK");
  });
});

describe("datas ISO", () => {
  it("atravessa meses e anos", () => {
    expect(todayIso(now)).toBe("2026-09-16");
    expect(addDaysIso("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysUntilExpiry("2027-09-16", now)).toBe(365);
  });

  it("calcula os limites de cada faixa", () => {
    expect(expiryThresholds(now)).toEqual({
      today: "2026-09-16",
      criticalLimit: "2026-10-16",
      warningLimit: "2026-11-15",
      attentionLimit: "2027-01-14",
    });
  });

  it("descreve o prazo em linguagem simples", () => {
    expect(describeDaysUntilExpiry(inDays(12), now)).toBe("faltam 12 dias");
    expect(describeDaysUntilExpiry(inDays(0), now)).toBe("vence hoje");
    expect(describeDaysUntilExpiry(inDays(-3), now)).toBe("venceu há 3 dias");
  });
});
