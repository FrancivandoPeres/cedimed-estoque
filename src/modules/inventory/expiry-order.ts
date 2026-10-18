import { getExpiryState } from "./expiry";

/**
 * A ordem da tela de vencimentos: primeiro o que ainda dá para salvar.
 *
 * A lista nasceu ordenada pela data, só isso — e o resultado foi que o topo
 * ficou ocupado por lotes vencidos há três meses, enquanto "faltam 2 dias"
 * aparecia lá embaixo, fora da primeira tela.
 *
 * Vencido já é perda registrada: o que se faz com ele é tirar da prateleira e
 * descartar, e isso não fica mais urgente por esperar mais um dia. O que ainda
 * tem validade, não — ali o relógio está correndo contra a empresa, e cada dia
 * perdido é mercadoria que vira prejuízo.
 *
 * Por isso a lista quebra em duas: o que dá tempo, do mais apertado ao mais
 * folgado; depois o que venceu, do que está parado há mais tempo ao mais
 * recente. Os vencidos não somem — continuam na tela, com a etiqueta vermelha,
 * logo abaixo de quem ainda pode ser salvo.
 */

export interface VencimentoOrdenavel {
  medicationName: string;
  expiryDate: string;
  quantity: number;
}

export function ordenarPorUrgencia<T extends VencimentoOrdenavel>(
  itens: T[],
  agora = new Date(),
): T[] {
  const vencido = new Map(
    itens.map((item) => [item, getExpiryState(item.expiryDate, agora) === "EXPIRED"]),
  );

  // Cópia: ordenar a lista de quem chamou seria efeito colateral escondido.
  return [...itens].sort(
    (a, b) =>
      Number(vencido.get(a)) - Number(vencido.get(b)) ||
      a.expiryDate.localeCompare(b.expiryDate) ||
      // Vencendo no mesmo dia, perder 800 unidades dói mais do que perder 9.
      b.quantity - a.quantity ||
      // Último critério para a ordem nunca ser sorteio: duas telas abertas
      // lado a lado precisam mostrar a mesma coisa na mesma sequência.
      a.medicationName.localeCompare(b.medicationName, "pt-BR"),
  );
}
