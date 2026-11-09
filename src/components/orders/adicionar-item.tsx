"use client";

import { useActionState, useEffect, useState } from "react";
import { MedicationCombobox } from "@/components/inventory/medication-combobox";
import { avisarQueSalvou } from "@/components/shell/salvo";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { adicionarItemAction, type ItemState } from "@/modules/orders/actions";
import type { Disponibilidade } from "@/modules/orders/orders";

/**
 * Colocar um medicamento no pedido: escolhe da lista e diz quanto. Ao escolher,
 * aparece quanto pode ir para cliente — só lote liberado e dentro da validade,
 * menos o que outros pedidos abertos já reservaram — e a quantidade não passa
 * disso. O servidor confere de novo ao salvar.
 *
 * Deu certo, o formulário se limpa para o próximo item: montar um pedido é
 * colocar vários seguidos.
 */
export function AdicionarItem({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState<ItemState, FormData>(
    async (anterior, dados) => {
      const resultado = await adicionarItemAction(anterior, dados);
      if (resultado?.adicionado !== anterior?.adicionado && !resultado?.error)
        avisarQueSalvou("Item colocado no pedido.");
      return resultado;
    },
    undefined,
  );

  return (
    <form
      action={action}
      className="rounded-[var(--radius-panel)] border border-dashed border-steel/50 bg-floor/40 p-4"
    >
      <input type="hidden" name="orderId" value={orderId} />
      <p className="mb-3 text-sm font-semibold text-ink">Colocar item</p>
      {/* A chave nova a cada item limpa os campos. */}
      <Campos
        key={state?.adicionado ?? 0}
        orderId={orderId}
        pending={pending}
      />
      {state?.error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}

type Consulta = {
  medicamento: string;
  dados: Disponibilidade | null;
  falhou: boolean;
};

function Campos({ orderId, pending }: { orderId: string; pending: boolean }) {
  const [escolhido, setEscolhido] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [consulta, setConsulta] = useState<Consulta | null>(null);
  const [quantidade, setQuantidade] = useState("");

  useEffect(() => {
    if (!escolhido) return;
    const controle = new AbortController();
    fetch(
      `/api/pedidos/disponivel?medicamento=${encodeURIComponent(escolhido.id)}&pedido=${encodeURIComponent(orderId)}`,
      {
        signal: controle.signal,
      },
    )
      .then((r) =>
        r.ok ? r.json() : Promise.reject(new Error(String(r.status))),
      )
      .then((dados: Disponibilidade) =>
        setConsulta({ medicamento: escolhido.id, dados, falhou: false }),
      )
      .catch((e) => {
        if ((e as Error).name !== "AbortError")
          setConsulta({ medicamento: escolhido.id, dados: null, falhou: true });
      });
    return () => controle.abort();
  }, [escolhido, orderId]);

  // Só vale a resposta do medicamento escolhido agora (a troca rápida não mistura).
  const atual =
    escolhido && consulta?.medicamento === escolhido.id ? consulta : null;
  const disp = atual?.dados ?? null;
  const pedida = Number(quantidade);
  const passou =
    disp !== null &&
    quantidade !== "" &&
    Number.isFinite(pedida) &&
    pedida > disp.disponivel;
  const semNada = disp !== null && disp.disponivel === 0;

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem_auto] sm:items-end">
        <div>
          <label
            htmlFor="item-medicamento"
            className="mb-1.5 block text-sm text-steel"
          >
            Medicamento
          </label>
          <MedicationCombobox
            inputId="item-medicamento"
            placeholder="Digite o nome do medicamento"
            paraPedido
            onSelectedChange={(p) =>
              setEscolhido(p ? { id: p.id, name: p.name } : null)
            }
          />
        </div>
        {/* No celular, quantidade e botão dividem a linha: o polegar vai de um ao outro. */}
        <div className="grid grid-cols-2 gap-3 sm:contents">
          <div>
            <label
              htmlFor="item-quantidade"
              className="mb-1.5 block text-sm text-steel"
            >
              Quantidade
            </label>
            <input
              id="item-quantidade"
              name="quantity"
              type="number"
              inputMode="numeric"
              min={1}
              max={disp?.disponivel || undefined}
              step={1}
              placeholder="0"
              value={quantidade}
              onChange={(e) => setQuantidade(e.target.value)}
              aria-invalid={passou || undefined}
              aria-describedby="item-disponivel"
              className={`${inputClasses} tabular`}
            />
          </div>
          <div className="flex items-end">
            <Button
              type="submit"
              disabled={pending || passou || semNada}
              className="w-full"
            >
              {pending ? "Colocando…" : "Colocar"}
            </Button>
          </div>
        </div>
      </div>

      <div id="item-disponivel" aria-live="polite" className="mt-2 text-sm">
        {escolhido && !atual && (
          <p className="text-steel">Conferindo o estoque…</p>
        )}
        {atual?.falhou && (
          <p className="text-steel">
            Não foi possível conferir o estoque agora. O sistema confere ao
            salvar.
          </p>
        )}
        {disp && (
          <div
            className={cn(
              "rounded-[var(--radius-slot)] px-3 py-2",
              semNada || passou
                ? "bg-danger-soft text-danger"
                : "bg-stock-soft text-stock",
            )}
          >
            <p className="font-semibold">
              {semNada
                ? "Nada disponível para pedido agora."
                : passou
                  ? `Passou do disponível: o máximo é ${formatNumber(disp.disponivel)} unidades.`
                  : `Disponível para pedido: ${formatNumber(disp.disponivel)} unidades.`}
            </p>
            <Detalhe d={disp} />
          </div>
        )}
      </div>
    </>
  );
}

/** O que não entra na conta, quando há: para ninguém achar que o estoque "sumiu". */
function Detalhe({ d }: { d: Disponibilidade }) {
  const partes = [
    d.vencidas > 0 && `${formatNumber(d.vencidas)} vencidas`,
    d.retidas > 0 && `${formatNumber(d.retidas)} retidas`,
    d.reservadas > 0 &&
      `${formatNumber(d.reservadas)} reservadas para outros pedidos abertos`,
  ].filter(Boolean);
  if (partes.length === 0) return null;
  return (
    <p className="mt-0.5 text-xs text-ink-soft">
      Não contam: {partes.join(" · ")}.
    </p>
  );
}
