import { EXPIRY_STYLE } from "@/components/inventory/expiry-style";
import { formatNumber, plural } from "@/lib/format";
import type { ExpiryAlertState } from "@/modules/inventory/expiry";
import type { MapPosition } from "@/modules/warehouse/map-types";

export type SlotTone = "empty" | "stocked" | ExpiryAlertState | "blocked";

/** A cor da posição segue o lote mais próximo de vencer guardado nela. */
export function slotTone(position: MapPosition): SlotTone {
  if (position.status !== "ACTIVE") return "blocked";
  if (position.itemCount === 0) return "empty";
  if (!position.expiry || position.expiry === "OK") return "stocked";
  return position.expiry;
}

export function isExpiryTone(tone: SlotTone): tone is ExpiryAlertState {
  return tone in EXPIRY_STYLE;
}

/**
 * A posição guarda algo que não pode sair (quarentena ou bloqueio).
 *
 * Não vira cor: a cor do mapa é da validade, e as duas coisas são perguntas
 * diferentes — validade é "preciso agir", retenção é "não leve". Misturar as
 * duas numa escala só esconderia uma das duas.
 */
export function isHeld(position: MapPosition): boolean {
  return position.heldUnits > 0;
}

export const SLOT_TONE_LABEL: Record<SlotTone, string> = {
  empty: "Livre",
  stocked: "Ocupada",
  ATTENTION: `Validade: ${EXPIRY_STYLE.ATTENTION.label.toLowerCase()}`,
  WARNING: `Validade: ${EXPIRY_STYLE.WARNING.label.toLowerCase()}`,
  CRITICAL: `Validade: ${EXPIRY_STYLE.CRITICAL.label.toLowerCase()}`,
  EXPIRED: "Lote vencido",
  blocked: "Bloqueada",
};

export const SLOT_TONE_CLASSES: Record<SlotTone, string> = {
  empty: "border border-dashed border-line bg-surface",
  stocked: "bg-stock",
  ATTENTION: EXPIRY_STYLE.ATTENTION.fill,
  WARNING: EXPIRY_STYLE.WARNING.fill,
  CRITICAL: EXPIRY_STYLE.CRITICAL.fill,
  EXPIRED: EXPIRY_STYLE.EXPIRED.fill,
  blocked: "slot-blocked border border-line",
};

/** Cor do texto sobre a posição preenchida (garante contraste em cada nível). */
export const SLOT_TONE_TEXT: Record<SlotTone, string> = {
  empty: "text-steel",
  stocked: "text-white",
  ATTENTION: EXPIRY_STYLE.ATTENTION.onFill,
  WARNING: EXPIRY_STYLE.WARNING.onFill,
  CRITICAL: EXPIRY_STYLE.CRITICAL.onFill,
  EXPIRED: EXPIRY_STYLE.EXPIRED.onFill,
  blocked: "text-steel",
};

export function describePosition(position: MapPosition): string {
  const tone = slotTone(position);
  if (tone === "empty" || tone === "blocked") {
    return `${position.code}: ${SLOT_TONE_LABEL[tone].toLowerCase()}`;
  }
  const parts = [
    plural(position.medicationCount, "medicamento", "medicamentos"),
    `${formatNumber(position.units)} unidades`,
  ];
  if (isExpiryTone(tone)) parts.push(SLOT_TONE_LABEL[tone].toLowerCase());
  if (isHeld(position)) {
    parts.push(
      position.heldUnits >= position.units
        ? "tudo retido, não pode sair"
        : `${formatNumber(position.heldUnits)} unidades retidas, não podem sair`,
    );
  }
  return `${position.code}: ${parts.join(", ")}`;
}
