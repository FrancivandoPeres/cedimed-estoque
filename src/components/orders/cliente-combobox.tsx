"use client";

import { useId, useRef, useState } from "react";
import { CAMADA } from "@/components/ui/camadas";
import { inputClasses } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { formatDocument } from "@/modules/orders/order-schema";

export interface ClienteConhecido {
  name: string;
  document: string | null;
  phone: string | null;
}

/** Sem acento, sem caixa: "clinica" acha "Clínica". */
export const chave = (texto: string) =>
  texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

const MAXIMO = 8;

/**
 * Campo do cliente com os que já pediram antes, no padrão ARIA de combobox.
 *
 * Substitui a lista nativa do navegador (`datalist`): cada navegador a desenha
 * do seu jeito, fora do tema e às vezes longe do campo. Esta abre logo abaixo,
 * na mesma largura, e funciona igual no toque e no teclado.
 *
 * Nome que não está na lista é cliente novo — nada obriga a escolher.
 */
export function ClienteCombobox({
  id,
  defaultValue = "",
  clientes,
  invalido,
  descricao,
  onEscolher,
  onTextoMudar,
}: {
  id: string;
  defaultValue?: string;
  clientes: ClienteConhecido[];
  invalido?: boolean;
  descricao?: string;
  /** Escolheu um da lista: quem chama completa CPF/CNPJ e telefone. */
  onEscolher: (cliente: ClienteConhecido) => void;
  /** A cada letra: quem chama confere se o nome bate com um cliente cadastrado. */
  onTextoMudar?: (texto: string) => void;
}) {
  const [texto, setTexto] = useState(defaultValue);
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(-1);
  const listaId = useId();
  const fechar = useRef<ReturnType<typeof setTimeout>>(undefined);

  const busca = chave(texto);
  // Campo vazio não sugere nada: a lista só aparece quando o que foi escrito
  // bate com o nome de alguém.
  const opcoes = busca ? clientes.filter((c) => chave(c.name).includes(busca)).slice(0, MAXIMO) : [];
  // Já escrito igual a um da lista: não há o que sugerir.
  const igual = opcoes.length === 1 && chave(opcoes[0].name) === busca;
  const mostrar = aberto && opcoes.length > 0 && !igual;

  function escolher(cliente: ClienteConhecido) {
    setTexto(cliente.name);
    setAberto(false);
    setAtivo(-1);
    onEscolher(cliente);
  }

  return (
    <div className="relative">
      <input
        id={id}
        name={id}
        role="combobox"
        aria-expanded={mostrar}
        aria-controls={listaId}
        aria-autocomplete="list"
        aria-activedescendant={mostrar && ativo >= 0 ? `${listaId}-${ativo}` : undefined}
        aria-invalid={invalido || undefined}
        aria-describedby={descricao}
        autoComplete="off"
        maxLength={120}
        placeholder="Ex.: CEDIMED"
        autoFocus
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          setAberto(true);
          setAtivo(-1);
          onTextoMudar?.(e.target.value);
        }}
        onFocus={() => setAberto(true)}
        // Volta a mostrar as sugestões do que já está escrito.
        onClick={() => setAberto(true)}
        onBlur={() => {
          fechar.current = setTimeout(() => setAberto(false), 120);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setAberto(true);
            setAtivo((i) => Math.min(i + 1, opcoes.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setAtivo((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter" && mostrar && ativo >= 0 && opcoes[ativo]) {
            e.preventDefault();
            escolher(opcoes[ativo]);
          } else if (e.key === "Escape") {
            setAberto(false);
          }
        }}
        className={inputClasses}
      />

      {mostrar && (
        <ul
          id={listaId}
          role="listbox"
          aria-label="Clientes que já pediram"
          onMouseDown={() => clearTimeout(fechar.current)}
          className={cn(
            CAMADA.conteudoFlutuante,
            "absolute inset-x-0 top-full mt-1 max-h-72 overflow-y-auto rounded-[var(--radius-panel)] border border-line bg-surface py-1 shadow-[0_12px_32px_-12px_rgb(21_33_44/0.35)]",
          )}
        >
          {opcoes.map((cliente, i) => (
            <li
              key={`${cliente.name}-${cliente.document ?? i}`}
              id={`${listaId}-${i}`}
              role="option"
              aria-selected={i === ativo}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => escolher(cliente)}
              onMouseEnter={() => setAtivo(i)}
              className={cn(
                // 44px de altura: no celular, cada cliente é um alvo de dedo.
                "flex min-h-11 cursor-pointer flex-col justify-center px-3 py-2",
                i === ativo && "bg-signal-soft",
              )}
            >
              <span className="truncate font-semibold text-ink">{cliente.name}</span>
              {cliente.document && (
                <span className="tabular text-xs text-steel">
                  {cliente.document.length === 14 ? "CNPJ" : "CPF"} {formatDocument(cliente.document)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
