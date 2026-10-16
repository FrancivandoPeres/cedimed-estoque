import { cn } from "@/lib/cn";

/**
 * O cadeado que avisa: tem coisa aqui que não pode sair.
 *
 * Fica por cima da cor da posição, num disco claro, porque a cor embaixo muda
 * conforme a validade — de verde a vinho — e a marca precisa ser legível em
 * todas. É o mesmo cadeado de "Lotes retidos" no menu, para quem já conhece o
 * símbolo reconhecer de primeira.
 *
 * Decorativo de propósito: quem usa leitor de tela recebe a mesma informação
 * por escrito, na descrição da posição (ver describePosition).
 */
export function HeldMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none inline-flex items-center justify-center rounded-full bg-surface text-ink shadow-[0_1px_3px_rgb(21_33_44/0.35)] ring-1 ring-ink/15",
        className,
      )}
    >
      <svg viewBox="0 0 16 16" fill="none" className="h-[62%] w-[62%]">
        <rect
          x="3.2"
          y="7"
          width="9.6"
          height="6.4"
          rx="1.4"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <path d="M5.6 7V5.2a2.4 2.4 0 0 1 4.8 0V7" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    </span>
  );
}
