"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CAMADA } from "@/components/ui/camadas";
import { inputClasses } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { medicationSearchName } from "@/modules/inventory/medication-name";
import { mapUrl } from "@/modules/warehouse/map-url";
import type { MedicationSuggestion } from "@/modules/inventory/medication-suggestions";

interface Props {
  defaultName?: string;
  error?: string;
  /** Chamado quando um produto cadastrado é escolhido (ou deixa de estar escolhido). */
  onSelectedChange: (product: MedicationSuggestion | null) => void;
  /** Id do campo, para o rótulo apontar para ele. Padrão: "name" (cadastro). */
  inputId?: string;
  placeholder?: string;
  /**
   * Escolha para um pedido: produto sem nada liberado (retido, vencido ou sem
   * estoque) aparece com o motivo, mas não pode ser escolhido.
   */
  paraPedido?: boolean;
}

const MIN_CHARS = 2;

/** Por que o produto não pode ir para pedido; null quando pode. */
function bloqueioParaPedido(p: MedicationSuggestion): string | null {
  if (p.liberadas > 0) return null;
  if (p.retidas > 0 && p.vencidas > 0) return "Retido e vencido";
  if (p.retidas > 0) return "Retido";
  if (p.vencidas > 0) return "Vencido";
  return "Sem estoque";
}

/** A linha de baixo da sugestão, no pedido: o que pode ir e o que fica de fora. */
function resumoParaPedido(p: MedicationSuggestion): string {
  const fora = [
    p.retidas > 0 && `${formatNumber(p.retidas)} retidas`,
    p.vencidas > 0 && `${formatNumber(p.vencidas)} vencidas`,
  ].filter(Boolean);
  if (p.liberadas === 0) {
    return fora.length > 0
      ? `${fora.join(" e ")} — não pode ir para pedido`
      : "Sem estoque no momento";
  }
  const base = `${formatNumber(p.liberadas)} liberadas`;
  return fora.length > 0 ? `${base} · ${fora.join(" e ")} não contam` : base;
}
const DEBOUNCE_MS = 200;

/**
 * Campo de nome com busca nos produtos já cadastrados (padrão ARIA combobox).
 * Escolher uma sugestão reaproveita o produto e o seu código; um nome igual ao de
 * um produto existente (sem acento/caixa) é reconhecido automaticamente.
 */
export function MedicationCombobox({
  defaultName = "",
  error,
  onSelectedChange,
  inputId = "name",
  placeholder = "Digite para buscar ou cadastrar um produto",
  paraPedido = false,
}: Props) {
  const [query, setQuery] = useState(defaultName);
  const [selected, setSelected] = useState<MedicationSuggestion | null>(null);
  const [results, setResults] = useState<MedicationSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const listId = useId();
  const blurTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const selectedRef = useRef<MedicationSuggestion | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const searchController = useRef<AbortController>(undefined);

  // Cancela busca pendente se o formulário sair da tela.
  useEffect(
    () => () => {
      clearTimeout(searchTimer.current);
      searchController.current?.abort();
    },
    [],
  );

  function select(product: MedicationSuggestion | null) {
    selectedRef.current = product;
    setSelected(product);
    onSelectedChange(product);
  }

  const bloqueio = (product: MedicationSuggestion) =>
    paraPedido ? bloqueioParaPedido(product) : null;

  function choose(product: MedicationSuggestion) {
    if (bloqueio(product)) return;
    select(product);
    setQuery(product.name);
    setResults([]);
    setOpen(false);
    setActiveIndex(-1);
  }

  /** Busca com espera curta entre teclas; cada nova tecla cancela a busca anterior. */
  function search(value: string) {
    clearTimeout(searchTimer.current);
    searchController.current?.abort();
    const term = value.trim();
    if (term.length < MIN_CHARS) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    searchTimer.current = setTimeout(async () => {
      const controller = new AbortController();
      searchController.current = controller;
      try {
        const response = await fetch(
          `/api/medicamentos/sugestoes?q=${encodeURIComponent(term)}`,
          {
            signal: controller.signal,
          },
        );
        if (!response.ok) throw new Error(String(response.status));
        const data: { suggestions: MedicationSuggestion[] } =
          await response.json();
        setResults(data.suggestions);
        setFailed(false);
        setActiveIndex(-1);

        // Nome digitado igual ao de um produto existente: é esse produto.
        const key = medicationSearchName(term);
        const exact = data.suggestions.find(
          (s) => medicationSearchName(s.name) === key,
        );
        if (
          exact &&
          !selectedRef.current &&
          !(paraPedido && bloqueioParaPedido(exact))
        )
          select(exact);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, DEBOUNCE_MS);
  }

  function handleChange(value: string) {
    setQuery(value);
    setOpen(true);
    const current = selectedRef.current;
    if (
      current &&
      medicationSearchName(value) !== medicationSearchName(current.name)
    ) {
      select(null);
    }
    search(value);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (
      event.key === "Enter" &&
      open &&
      activeIndex >= 0 &&
      results[activeIndex]
    ) {
      event.preventDefault();
      choose(results[activeIndex]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  const showList =
    open &&
    query.trim().length >= MIN_CHARS &&
    results.length > 0 &&
    selected?.name !== query;

  return (
    <div className="relative">
      <input type="hidden" name="medicationId" value={selected?.id ?? ""} />
      <input
        id={inputId}
        name="name"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined
        }
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${inputId}-erro` : undefined}
        autoComplete="off"
        placeholder={placeholder}
        value={query}
        onChange={(e) => handleChange(e.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          blurTimer.current = setTimeout(() => setOpen(false), 120);
        }}
        className={inputClasses}
      />
      {loading && (
        <span
          className="pointer-events-none absolute right-3 top-3 text-xs text-steel"
          aria-live="polite"
        >
          Buscando…
        </span>
      )}

      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Produtos já cadastrados"
          className={cn(
            CAMADA.conteudoFlutuante,
            "absolute inset-x-0 top-full mt-1 max-h-80 overflow-y-auto rounded-[var(--radius-panel)] border border-line bg-surface py-1 shadow-[0_12px_32px_-12px_rgb(21_33_44/0.35)]",
          )}
          onMouseDown={() => clearTimeout(blurTimer.current)}
        >
          {results.map((product, index) => {
            const motivo = bloqueio(product);
            return (
              <li
                key={product.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                aria-disabled={motivo ? true : undefined}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(product)}
                onMouseEnter={() => setActiveIndex(index)}
                className={cn(
                  "flex items-center justify-between gap-4 px-3 py-2.5",
                  motivo ? "cursor-not-allowed" : "cursor-pointer",
                  index === activeIndex &&
                    (motivo ? "bg-floor" : "bg-signal-soft"),
                )}
              >
                <span className="min-w-0">
                  <span
                    className={cn(
                      "block truncate font-semibold",
                      motivo ? "text-ink-soft" : "text-ink",
                    )}
                  >
                    {product.name}
                  </span>
                  <span
                    className={cn(
                      "block text-xs",
                      motivo ? "text-danger" : "text-steel",
                    )}
                  >
                    {paraPedido
                      ? resumoParaPedido(product)
                      : product.units > 0
                        ? `${formatNumber(product.units)} unidades em ${product.positions.map((p) => p.code).join(", ")}`
                        : "Sem estoque no momento"}
                  </span>
                  {/*
                    Onde está no mapa. É um link de verdade, em outra aba, para
                    não perder o pedido que está sendo montado. O clique não
                    pode escolher o medicamento: por isso para aqui.
                  */}
                  {product.positions.length > 0 && (
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      {product.positions.map((position) => (
                        <a
                          key={position.id}
                          href={mapUrl.position(position.code)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Ver ${position.code} no mapa, em outra aba`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 rounded-[var(--radius-slot)] border border-line bg-floor px-2 py-0.5 text-xs font-semibold text-ink hover:bg-signal-soft"
                        >
                          <span aria-hidden="true">Mapa ·</span>
                          <span className="font-signage tabular">{position.code}</span>
                          <span aria-hidden="true">↗</span>
                        </a>
                      ))}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {motivo && (
                    <span className="inline-flex h-6 items-center whitespace-nowrap rounded-full bg-danger-soft px-2.5 text-xs font-semibold text-danger">
                      {motivo}
                    </span>
                  )}
                  <span className="font-signage tabular rounded-[var(--radius-slot)] bg-floor px-2 py-0.5 text-sm font-bold">
                    {product.code}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {failed && (
        <p className="mt-1 text-xs text-steel">
          Não foi possível buscar produtos agora. O cadastro continua
          funcionando.
        </p>
      )}
      {error && (
        <p id={`${inputId}-erro`} className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
