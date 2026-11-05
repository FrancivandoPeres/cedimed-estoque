import { cn } from "@/lib/cn";

/**
 * As janelas de ação — dar saída, mudar a situação do lote, Meu perfil, as do
 * mapa e as da Gestão da T.I.
 *
 * No celular viram gaveta: sobem do pé da tela e ocupam a largura toda. É
 * onde o polegar já está, e o botão de confirmar, que mora no pé da janela,
 * fica a um movimento curto em vez de no meio da tela. Do tablet para cima
 * (`sm`), voltam a ser o cartão no centro de sempre.
 *
 * Os avisos (boas-vindas, recado, corredor removido) não usam isto de
 * propósito: aviso é para ler, não para agir, e no centro chama mais atenção.
 *
 * `pb-[env(safe-area-inset-bottom)]`: encostada no pé da tela, a gaveta
 * precisa deixar livre a faixa do gesto do iPhone, ou o botão de confirmar
 * ficaria embaixo do traço.
 */

const LARGURA = {
  md: "sm:max-w-md",
  lg: "sm:max-w-lg",
  "2xl": "sm:max-w-2xl",
  "3xl": "sm:max-w-3xl",
} as const;

export function janela(largura: keyof typeof LARGURA) {
  return cn(
    "border-line bg-surface p-0 text-left text-ink backdrop:bg-scrim/60",
    // Celular: gaveta presa ao pé da tela.
    "mx-0 mb-0 mt-auto max-h-[calc(100dvh-2rem)] w-full max-w-none rounded-t-[var(--radius-panel)] border-0 border-t pb-[env(safe-area-inset-bottom)] motion-safe:animate-subir",
    // Tablet e computador: o cartão no centro.
    "sm:m-auto sm:w-[calc(100%-2rem)] sm:rounded-[var(--radius-panel)] sm:border sm:pb-0 sm:animate-none",
    LARGURA[largura],
  );
}

/**
 * Para o formulário que rola por dentro da janela, com o rodapé de botões
 * preso. Desconta a faixa do gesto, que no celular a janela já reserva — sem
 * isso o formulário passaria da janela e ela ganharia uma segunda rolagem.
 */
export const JANELA_CONTEUDO_ROLAVEL =
  "max-h-[calc(100dvh-2rem-env(safe-area-inset-bottom))] sm:max-h-[calc(100dvh-2rem)]";
