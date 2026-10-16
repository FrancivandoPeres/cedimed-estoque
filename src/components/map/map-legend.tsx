import { EXPIRY_STYLE } from "@/components/inventory/expiry-style";
import { cn } from "@/lib/cn";
import { EXPIRY_ALERT_STATES } from "@/modules/inventory/expiry";
import { HeldMark } from "./held-mark";
import { SLOT_TONE_CLASSES, SLOT_TONE_LABEL, type SlotTone } from "./slot-state";

const OCCUPANCY: SlotTone[] = ["empty", "stocked", "blocked"];

function Swatch({ className }: { className: string }) {
  return <span aria-hidden="true" className={cn("h-3.5 w-5 shrink-0 rounded-[var(--radius-slot)]", className)} />;
}

export function MapLegend({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-x-8 gap-y-3 text-sm", className)}>
      <ul aria-label="Ocupação" className="flex flex-wrap gap-x-5 gap-y-2">
        {OCCUPANCY.map((tone) => (
          <li key={tone} className="flex items-center gap-2 text-ink-soft">
            <Swatch className={SLOT_TONE_CLASSES[tone]} />
            {SLOT_TONE_LABEL[tone]}
          </li>
        ))}
        {/* A retenção não é cor: é marca por cima, e a legenda precisa dizer. */}
        <li className="flex items-center gap-2 text-ink-soft">
          <HeldMark className="h-4 w-4 shrink-0" />
          <span>
            <span className="font-semibold text-ink">Retido</span>{" "}
            <span className="text-steel">(não pode sair)</span>
          </span>
        </li>
      </ul>
      <ul aria-label="Níveis de validade" className="flex flex-wrap gap-x-5 gap-y-2">
        {EXPIRY_ALERT_STATES.map((state) => (
          <li key={state} className="flex items-center gap-2 text-ink-soft">
            <Swatch className={EXPIRY_STYLE[state].fill} />
            <span>
              <span className="font-semibold text-ink">{EXPIRY_STYLE[state].label}</span>{" "}
              <span className="text-steel">({EXPIRY_STYLE[state].range})</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
