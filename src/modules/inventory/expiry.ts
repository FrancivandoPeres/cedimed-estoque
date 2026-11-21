import { INVENTORY_RULES } from "@/modules/inventory/inventory-rules";

/**
 * Situação da validade, da mais tranquila à mais grave:
 * OK → ATTENTION (≤120 dias) → WARNING (≤60) → CRITICAL (≤30) → EXPIRED (já venceu).
 */
export const EXPIRY_STATES = ["OK", "ATTENTION", "WARNING", "CRITICAL", "EXPIRED"] as const;
export type ExpiryState = (typeof EXPIRY_STATES)[number];
export type ExpiryAlertState = Exclude<ExpiryState, "OK">;

export const EXPIRY_ALERT_STATES: ExpiryAlertState[] = ["ATTENTION", "WARNING", "CRITICAL", "EXPIRED"];

const { attentionDays, warningDays, criticalDays } = INVENTORY_RULES.expiryLevels;

export const EXPIRY_LABELS: Record<ExpiryAlertState, string> = {
  ATTENTION: "Atenção",
  WARNING: "Alerta",
  CRITICAL: "Crítico",
  EXPIRED: "Vencido",
};

export const EXPIRY_RANGE_LABELS: Record<ExpiryAlertState, string> = {
  ATTENTION: `${warningDays + 1} a ${attentionDays} dias`,
  WARNING: `${criticalDays + 1} a ${warningDays} dias`,
  CRITICAL: `até ${criticalDays} dias`,
  EXPIRED: "validade ultrapassada",
};

/** Data de hoje como AAAA-MM-DD no fuso local (validade não tem hora). */
export function todayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function isoToUtc(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDaysIso(iso: string, days: number): string {
  return new Date(isoToUtc(iso) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Dias até o vencimento: 0 = vence hoje; negativo = já venceu. */
export function daysUntilExpiry(expiryDate: string, now: Date = new Date()): number {
  return Math.round((isoToUtc(expiryDate) - isoToUtc(todayIso(now))) / 86_400_000);
}

export function getExpiryState(expiryDate: string, now: Date = new Date()): ExpiryState {
  const days = daysUntilExpiry(expiryDate, now);
  if (days < 0) return "EXPIRED";
  if (days <= criticalDays) return "CRITICAL";
  if (days <= warningDays) return "WARNING";
  if (days <= attentionDays) return "ATTENTION";
  return "OK";
}

/** Situação mais grave entre várias (ex.: lotes de uma mesma posição). */
export function worstExpiryState(states: ExpiryState[]): ExpiryState {
  return states.reduce<ExpiryState>(
    (worst, s) => (EXPIRY_STATES.indexOf(s) > EXPIRY_STATES.indexOf(worst) ? s : worst),
    "OK",
  );
}

/** Datas-limite de cada faixa, para filtrar direto no banco (datas ISO comparam como texto). */
export function expiryThresholds(now: Date = new Date()) {
  const today = todayIso(now);
  return {
    today,
    criticalLimit: addDaysIso(today, criticalDays),
    warningLimit: addDaysIso(today, warningDays),
    attentionLimit: addDaysIso(today, attentionDays),
  };
}

/** Texto curto para o usuário: "faltam 12 dias", "vence hoje", "venceu há 3 dias". */
export function describeDaysUntilExpiry(expiryDate: string, now: Date = new Date()): string {
  const days = daysUntilExpiry(expiryDate, now);
  if (days === 0) return "vence hoje";
  if (days === 1) return "vence amanhã";
  if (days > 0) return `faltam ${days} dias`;
  if (days === -1) return "venceu ontem";
  return `venceu há ${-days} dias`;
}
