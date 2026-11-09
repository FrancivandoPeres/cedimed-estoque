import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/lib/cn";

function IconePdf({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden="true"
      className={className}
    >
      <path
        d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"
        strokeLinejoin="round"
      />
      <path
        d="M14 3v5h5M9 13h6M9 17h4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Abre o pedido em PDF numa aba nova — no celular, no leitor de PDF, de onde
 * se compartilha ou imprime. É um link para um arquivo, não uma tela.
 */
export function BotaoPdfDoPedido({
  orderId,
  numero,
  discreto = false,
  className,
}: {
  orderId: string;
  numero: number;
  /** Link pequeno, para listas; o padrão é botão. */
  discreto?: boolean;
  className?: string;
}) {
  return (
    <a
      href={`/pedidos/${orderId}/pdf`}
      target="_blank"
      rel="noopener"
      aria-label={`Ver o pedido nº ${numero} em PDF`}
      className={
        discreto
          ? cn(
              "inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink underline-offset-4 hover:underline lg:min-h-0",
              className,
            )
          : buttonClasses("secondary", className)
      }
    >
      <IconePdf className="size-4" />
      Ver PDF
    </a>
  );
}
