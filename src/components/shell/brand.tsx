import { cn } from "@/lib/cn";

export function Brand({
  tone = "light",
  recolhivel = false,
  className,
}: {
  tone?: "light" | "dark";
  /**
   * Dentro do menu lateral do computador, que encolhe para uma faixa de
   * ícones: aí o nome por escrito some e sobra o símbolo. Fora dele — na tela
   * de login, por exemplo — não há menu para recolher, e a marca é inteira.
   */
  recolhivel?: boolean;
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
      {/*
        Com o menu recolhido sobra só o símbolo — o nome por escrito seria
        cortado no meio da palavra, que é pior do que não aparecer. Some por
        opacidade para não mexer na altura da faixa ao abrir e fechar.
      */}
      <span
        className={cn(
          "leading-none",
          recolhivel &&
            "lg:opacity-0 lg:transition-opacity lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 motion-reduce:lg:transition-none",
        )}
      >
        <span className="font-signage block text-lg font-bold">CEDIMED</span>
        <span className="block text-xs opacity-70">Estoque</span>
      </span>
    </span>
  );
}
