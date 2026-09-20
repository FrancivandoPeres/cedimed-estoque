import { cn } from "@/lib/cn";

export function Brand({
  tone = "light",
  className,
}: {
  tone?: "light" | "dark";
  className?: string;
}) {
  const text = tone === "light" ? "text-rail-ink" : "text-ink";
  return (
    <span className={cn("flex items-center gap-2.5", text, className)}>
      {/* Marca: módulo de estante com uma posição sinalizada. */}
      <svg viewBox="0 0 28 28" className="size-7 shrink-0" aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="4" fill="currentColor" opacity="0.12" />
        <path d="M6 5v18M22 5v18M6 11h16M6 17h16M6 23h16" stroke="currentColor" strokeWidth="2" />
        <rect x="13" y="12.5" width="6" height="3.5" fill="#f2b400" />
      </svg>
      <span className="leading-none">
        <span className="font-signage block text-lg font-bold">CEDIMED</span>
        <span className="block text-xs opacity-70">Estoque</span>
      </span>
    </span>
  );
}
