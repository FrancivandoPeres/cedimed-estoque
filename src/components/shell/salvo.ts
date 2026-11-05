/**
 * Confirmação de que deu certo — o "salvou" que o operador sente na mão.
 *
 * No galpão a pessoa confirma uma saída com a caixa na outra mão e já vira
 * para a próxima. Se a janela só fecha, sem dizer nada, fica a dúvida "entrou
 * ou não?" — e a dúvida vira um segundo toque, que num estoque de remédio é
 * uma saída em dobro.
 *
 * Duas formas, conforme a tela:
 *
 * - `avisarQueSalvou(texto)`: para as ações cuja janela fecha sozinha (excluir,
 *   criar corredor, nomes dos setores…). Sobe a faixa verde de
 *   aviso-salvo.tsx e o celular vibra.
 * - `vibrarQueSalvou()`: para as que já escrevem o sucesso na própria janela
 *   (a saída, a mudança de situação). Uma faixa a mais ali seria repetir o que
 *   está escrito; só a vibração soma.
 *
 * A vibração é curta e única — a de erro (sem-internet.tsx) é longa, para as
 * duas não se confundirem no bolso. iPhone não vibra por página da web: lá
 * fica só a faixa, que é o que vale.
 */
export const EVENTO_SALVO = "cedimed:salvo";

export function vibrarQueSalvou() {
  try {
    navigator.vibrate?.(40);
  } catch {
    // Navegador que recusa a vibração não muda nada no que foi salvo.
  }
}

/** Só a faixa, sem vibrar: para confirmar o que não é gravação (ex.: "Tela atualizada"). */
export function mostrarAviso(texto: string) {
  window.dispatchEvent(new CustomEvent<string>(EVENTO_SALVO, { detail: texto }));
}

export function avisarQueSalvou(texto: string) {
  vibrarQueSalvou();
  mostrarAviso(texto);
}
