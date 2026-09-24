import { cn } from "@/lib/cn";

/**
 * Iniciais da pessoa em um círculo. O sistema não guarda foto de ninguém, e
 * inventar uma seria mentira — as iniciais identificam a linha na matriz de
 * acessos sem fingir um dado que não existe.
 */

const TONES = [
  "bg-stock-soft text-stock",
  "bg-signal-soft text-attention-ink",
  "bg-danger-soft text-danger",
  "bg-floor-deep text-ink-soft",
  "bg-warning-soft text-warning-ink",
];

/** Mesmo nome, mesma cor, sempre — a pessoa não muda de cor a cada recarga. */
function toneFor(seed: string) {
  let sum = 0;
  for (const char of seed) sum = (sum + char.charCodeAt(0)) % 9973;
  return TONES[sum % TONES.length];
}

/**
 * Duas letras. Com sobrenome, a inicial de cada um. Só com o primeiro nome,
 * a primeira e a última letra dele — "Francivando" e "Francivalter" moram na
 * mesma empresa, e dois círculos "F" idênticos não ajudariam ninguém.
 */
export function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length > 1) {
    return ((parts[0][0] ?? "") + (parts[parts.length - 1][0] ?? "")).toUpperCase();
  }
  const word = parts[0];
  return (word[0] + (word.length > 1 ? word[word.length - 1] : "")).toUpperCase();
}

export function Avatar({
  name,
  size = "md",
  muted = false,
  className,
}: {
  name: string;
  size?: "sm" | "md";
  /** Acesso desativado: o círculo perde a cor, como a linha inteira. */
  muted?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "font-signage inline-flex shrink-0 items-center justify-center rounded-full font-bold",
        size === "sm" ? "size-8 text-xs" : "size-10 text-sm",
        muted ? "bg-floor-deep text-steel" : toneFor(name),
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}
