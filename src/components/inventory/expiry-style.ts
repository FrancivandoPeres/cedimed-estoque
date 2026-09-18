import {
  EXPIRY_LABELS,
  EXPIRY_RANGE_LABELS,
  type ExpiryAlertState,
} from "@/modules/inventory/expiry";

/**
 * Escala visual dos níveis de validade. Cada nível é mais forte que o anterior:
 * amarelo (atenção) → laranja (alerta) → vermelho (crítico) → vinho (vencido).
 * Classes completas (e não montadas por string) para o Tailwind encontrá-las.
 */
export const EXPIRY_STYLE: Record<
  ExpiryAlertState,
  { label: string; range: string; fill: string; onFill: string; ink: string; soft: string }
> = {
  ATTENTION: {
    label: EXPIRY_LABELS.ATTENTION,
    range: EXPIRY_RANGE_LABELS.ATTENTION,
    fill: "bg-attention",
    onFill: "text-ink",
    ink: "text-attention-ink",
    soft: "bg-attention-soft",
  },
  WARNING: {
    label: EXPIRY_LABELS.WARNING,
    range: EXPIRY_RANGE_LABELS.WARNING,
    fill: "bg-warning",
    onFill: "text-ink",
    ink: "text-warning-ink",
    soft: "bg-warning-soft",
  },
  CRITICAL: {
    label: EXPIRY_LABELS.CRITICAL,
    range: EXPIRY_RANGE_LABELS.CRITICAL,
    fill: "bg-critical",
    onFill: "text-white",
    ink: "text-critical-ink",
    soft: "bg-critical-soft",
  },
  EXPIRED: {
    label: EXPIRY_LABELS.EXPIRED,
    range: EXPIRY_RANGE_LABELS.EXPIRED,
    fill: "bg-expired",
    onFill: "text-white",
    ink: "text-expired-ink",
    soft: "bg-expired-soft",
  },
};
