import { NavIcon } from "@/components/shell/nav-icon";
import { cn } from "@/lib/cn";

/** Formulário GET: a busca fica na URL e pode ser compartilhada ou recarregada. */
export function SearchForm({
  action,
  defaultValue,
  placeholder = "Nome, código, lote ou posição",
  label = "Pesquisar medicamento",
  tone = "light",
  autoFocus,
}: {
  action: string;
  defaultValue?: string;
  placeholder?: string;
  label?: string;
  tone?: "light" | "dark";
  autoFocus?: boolean;
}) {
  const dark = tone === "dark";
  return (
    <form action={action} role="search" className="relative">
      <label htmlFor={`busca-${action}`} className="sr-only">
        {label}
      </label>
      <NavIcon
        name="search"
        className={cn(
          "pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2",
          dark ? "text-white/60" : "text-steel",
        )}
      />
      <input
        id={`busca-${action}`}
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete="off"
        className={cn(
          "block w-full rounded-[var(--radius-panel)] pl-9 pr-3",
          dark
            ? "h-10 border border-white/15 bg-white/5 text-sm text-white placeholder:text-white/50 hover:border-white/30"
            : "h-12 border border-line bg-surface text-base text-ink placeholder:text-steel/70 hover:border-steel",
        )}
      />
    </form>
  );
}
