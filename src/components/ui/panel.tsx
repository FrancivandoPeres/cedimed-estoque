import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

export function Panel({
  id,
  title,
  titleHref,
  count,
  action,
  footer,
  children,
  className,
}: {
  /** Âncora, para um link poder trazer o leitor de volta a este painel. */
  id?: string;
  title?: string;
  /** Torna o título um link para a tela própria do assunto do painel. */
  titleHref?: string;
  /** Total do assunto, ao lado do título — mostra de cara se há mais do que a lista. */
  count?: number;
  action?: ReactNode;
  /** Rodapé destacado, normalmente o "ver todos" quando a lista foi cortada. */
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const heading = (
    <>
      {title}
      {count !== undefined && (
        <span className="tabular rounded-full bg-floor-deep px-2 py-0.5 text-sm font-semibold text-ink-soft">
          {formatNumber(count)}
        </span>
      )}
    </>
  );

  return (
    <section
      id={id}
      className={cn("rounded-[var(--radius-panel)] border border-line bg-surface", className)}
      aria-label={title}
      /* Com âncora, o navegador para um respiro acima em vez de colar o
         painel no topo da janela. */
      style={id ? { scrollMarginTop: "1.5rem" } : undefined}
    >
      {title && (
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <h2 className="font-signage flex min-w-0 items-center gap-2 text-lg font-semibold">
            {titleHref ? (
              <Link
                href={titleHref}
                className="group flex min-w-0 items-center gap-2 rounded-[var(--radius-slot)] underline-offset-4 outline-offset-4 hover:underline"
              >
                {heading}
                <Arrow className="shrink-0 text-steel transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
              </Link>
            ) : (
              heading
            )}
          </h2>
          {action}
        </div>
      )}
      {children}
      {footer && <div className="border-t border-line">{footer}</div>}
    </section>
  );
}

/**
 * Rodapé de lista cortada. Diz quantas linhas ficaram de fora — quem olha o
 * painel sabe na hora que a lista continua, e o alvo ocupa a largura toda.
 */
export function PanelMore({
  href,
  hidden,
  label,
}: {
  href: string;
  /** Quantos itens não couberam na lista do painel. */
  hidden: number;
  /** O que a tela de destino mostra, ex.: "os 23 lotes". */
  label: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center justify-between gap-3 px-5 py-3 text-sm font-semibold text-ink hover:bg-signal-soft"
    >
      <span>Ver {label}</span>
      <span className="flex items-center gap-1.5 font-normal text-steel">
        <span className="tabular">+{formatNumber(hidden)} na lista</span>
        <Arrow className="transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

function Arrow({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("size-4", className)}
    >
      <path d="M5 12h13M13 6l6 6-6 6" />
    </svg>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-5 py-8 text-center">
      <p className="font-semibold text-ink">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-sm text-sm text-steel">{children}</p>}
    </div>
  );
}
