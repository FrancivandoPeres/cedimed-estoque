import type { StockItemStatus } from "@/db/schema";
import { type ExpiryState, getExpiryState } from "./expiry";

/**
 * A ordem da tela de lotes retidos: prioridade de saída primeiro, situação
 * depois.
 *
 * **Urgência da validade** manda, porque é o único relógio da tela que não
 * para. Um lote retido que vence semana que vem precisa de decisão antes de
 * um que vence em 2029, esteja ele em quarentena ou bloqueado.
 *
 * **Dentro da mesma urgência**, quarentena vem antes: é o lote que ainda pode
 * ser liberado e voltar a circular, e uma decisão o salva. Bloqueado é avaria
 * ou recall — não vai sair pela porta da frente, vai para descarte, e
 * adiantar o descarte não devolve mercadoria ao estoque.
 *
 * A urgência vem em faixas, não na data crua, justamente para a situação
 * valer alguma coisa: entre dois lotes que vencem no mesmo mês, o que dá para
 * salvar aparece primeiro.
 */

export interface RetidoOrdenavel {
  medicationName: string;
  expiryDate: string;
  quantity: number;
  status: StockItemStatus;
}

/** Quanto mais perto do vencimento, menor o peso — e mais acima na lista. */
const PESO_VALIDADE: Record<ExpiryState, number> = {
  EXPIRED: 0,
  CRITICAL: 1,
  WARNING: 2,
  ATTENTION: 3,
  OK: 4,
};

/** Quarentena na frente: é a que ainda tem volta. */
const PESO_SITUACAO: Record<StockItemStatus, number> = {
  QUARANTINE: 0,
  BLOCKED: 1,
  AVAILABLE: 2,
};

export function ordenarRetidos<T extends RetidoOrdenavel>(itens: T[], agora = new Date()): T[] {
  const urgencia = new Map(
    itens.map((item) => [item, PESO_VALIDADE[getExpiryState(item.expiryDate, agora)]]),
  );

  // Cópia: ordenar a lista de quem chamou seria efeito colateral escondido.
  return [...itens].sort(
    (a, b) =>
      urgencia.get(a)! - urgencia.get(b)! ||
      PESO_SITUACAO[a.status] - PESO_SITUACAO[b.status] ||
      a.expiryDate.localeCompare(b.expiryDate) ||
      b.quantity - a.quantity ||
      // Último critério para a ordem nunca ser sorteio: duas telas abertas
      // lado a lado precisam mostrar a mesma coisa na mesma sequência.
      a.medicationName.localeCompare(b.medicationName, "pt-BR"),
  );
}
