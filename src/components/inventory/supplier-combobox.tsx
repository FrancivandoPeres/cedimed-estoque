"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CAMADA } from "@/components/ui/camadas";
import { inputClasses } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { CNPJ_LENGTH, cnpjDigits, formatCnpj } from "@/modules/suppliers/cnpj";
import { supplierSearchName } from "@/modules/suppliers/name";
import type { SupplierSuggestion } from "@/modules/suppliers/suggestions";

interface Props {
  defaultName?: string;
  defaultCnpj?: string;
  nameError?: string;
  cnpjError?: string;
}

const MIN_CHARS = 2;
const DEBOUNCE_MS = 200;

/** Vai mostrando a máscara enquanto a pessoa digita, para ela ver se faltou dígito. */
function maskCnpj(value: string): string {
  const d = cnpjDigits(value).slice(0, CNPJ_LENGTH);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return formatCnpj(d);
}

/**
 * De quem veio a remessa (padrão ARIA combobox, igual ao campo de produto).
 *
 * O CNPJ é a identidade do fornecedor: escolher uma sugestão preenche o
 * documento e o tranca, porque quem já está cadastrado não se redigita. Para
 * fornecedor novo, os dois campos ficam abertos e o cadastro acontece ao salvar
 * a entrada — sem sair desta tela e sem perder o que já foi preenchido.
 */
export function SupplierCombobox({
  defaultName = "",
  defaultCnpj = "",
  nameError,
  cnpjError,
}: Props) {
  const [query, setQuery] = useState(defaultName);
  const [cnpj, setCnpj] = useState(maskCnpj(defaultCnpj));
  const [selected, setSelected] = useState<SupplierSuggestion | null>(null);
  const [results, setResults] = useState<SupplierSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const listId = useId();
  const blurTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const selectedRef = useRef<SupplierSuggestion | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const searchController = useRef<AbortController>(undefined);

  useEffect(
    () => () => {
      clearTimeout(searchTimer.current);
      searchController.current?.abort();
    },
    [],
  );

  function select(supplier: SupplierSuggestion | null) {
    selectedRef.current = supplier;
    setSelected(supplier);
  }

  function choose(supplier: SupplierSuggestion) {
    select(supplier);
    setQuery(supplier.name);
    setCnpj(formatCnpj(supplier.cnpj));
    setResults([]);
    setOpen(false);
    setActiveIndex(-1);
  }

  /** Volta a tratar como fornecedor novo: os dois campos destravam. */
  function clearSelection() {
    select(null);
    setCnpj("");
    setQuery("");
  }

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
        const response = await fetch(`/api/fornecedores/sugestoes?q=${encodeURIComponent(term)}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(String(response.status));
        const data: { suggestions: SupplierSuggestion[] } = await response.json();
        setResults(data.suggestions);
        setFailed(false);
        setActiveIndex(-1);

        // Nome digitado igual ao de um fornecedor existente: é esse fornecedor.
        const key = supplierSearchName(term);
        const exact = data.suggestions.find((s) => supplierSearchName(s.name) === key);
        if (exact && !selectedRef.current) choose(exact);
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
    if (current && supplierSearchName(value) !== supplierSearchName(current.name)) {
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
    } else if (event.key === "Enter" && open && activeIndex >= 0 && results[activeIndex]) {
      event.preventDefault();
      choose(results[activeIndex]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  const showList =
    open && query.trim().length >= MIN_CHARS && results.length > 0 && selected?.name !== query;

  return (
    <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_16rem]">
      <div className="relative">
        <label htmlFor="supplierName" className="mb-1.5 block text-sm font-semibold text-ink">
          Fornecedor
        </label>
        <input
          id="supplierName"
          name="supplierName"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
          aria-invalid={Boolean(nameError)}
          aria-describedby={nameError ? "supplierName-erro" : "supplierName-dica"}
          autoComplete="off"
          placeholder="Digite para buscar ou cadastrar um fornecedor"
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
            className="pointer-events-none absolute right-3 top-9 text-xs text-steel"
            aria-live="polite"
          >
            Buscando…
          </span>
        )}

        {showList && (
          <ul
            id={listId}
            role="listbox"
            aria-label="Fornecedores já cadastrados"
            className={cn(
              CAMADA.conteudoFlutuante,
              "absolute inset-x-0 top-full mt-1 max-h-80 overflow-y-auto rounded-[var(--radius-panel)] border border-line bg-surface py-1 shadow-[0_12px_32px_-12px_rgb(21_33_44/0.35)]",
            )}
            onMouseDown={() => clearTimeout(blurTimer.current)}
          >
            {results.map((supplier, index) => (
              <li
                key={supplier.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(supplier)}
                onMouseEnter={() => setActiveIndex(index)}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-4 px-3 py-2.5",
                  index === activeIndex && "bg-signal-soft",
                )}
              >
                <span className="min-w-0 truncate font-semibold text-ink">{supplier.name}</span>
                <span className="tabular shrink-0 rounded-[var(--radius-slot)] bg-floor px-2 py-0.5 text-sm">
                  {formatCnpj(supplier.cnpj)}
                </span>
              </li>
            ))}
          </ul>
        )}

        {failed && (
          <p className="mt-1 text-xs text-steel">
            Não foi possível buscar fornecedores agora. O cadastro continua funcionando.
          </p>
        )}
        {nameError ? (
          <p id="supplierName-erro" className="mt-1 text-sm text-danger">
            {nameError}
          </p>
        ) : (
          <p id="supplierName-dica" className="mt-1 text-xs text-steel">
            {selected
              ? "Fornecedor já cadastrado."
              : "De quem veio esta remessa, como está na nota fiscal."}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="supplierCnpj" className="mb-1.5 block text-sm font-semibold text-ink">
          CNPJ
        </label>
        <input
          id="supplierCnpj"
          name="supplierCnpj"
          inputMode="numeric"
          autoComplete="off"
          placeholder="00.000.000/0000-00"
          value={cnpj}
          readOnly={Boolean(selected)}
          aria-invalid={Boolean(cnpjError)}
          aria-describedby={cnpjError ? "supplierCnpj-erro" : "supplierCnpj-dica"}
          onChange={(e) => setCnpj(maskCnpj(e.target.value))}
          className={cn(inputClasses, "tabular", selected && "bg-floor text-steel")}
        />
        {cnpjError ? (
          <p id="supplierCnpj-erro" className="mt-1 text-sm text-danger">
            {cnpjError}
          </p>
        ) : (
          <p id="supplierCnpj-dica" className="mt-1 text-xs text-steel">
            {selected ? (
              <button
                type="button"
                onClick={clearSelection}
                className="font-semibold text-ink underline underline-offset-4"
              >
                Trocar de fornecedor
              </button>
            ) : (
              "Catorze dígitos, conferidos ao salvar."
            )}
          </p>
        )}
      </div>
    </div>
  );
}
