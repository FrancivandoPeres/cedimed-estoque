/**
 * Quem fica por cima de quem.
 *
 * Esta lista existe porque o empate é silencioso: dois elementos no mesmo
 * nível não dão erro em lugar nenhum — ganha quem vier depois no HTML. Foi
 * assim que o cabeçalho "Pessoa" da matriz de acessos passou por cima do menu
 * lateral: os dois estavam em 30, e o conteúdo vem depois do menu.
 *
 * Quem for criar algo que flutua escolhe um degrau daqui em vez de inventar um
 * número. Se precisar de um degrau novo, acrescente aqui — assim o próximo a
 * mexer vê a escada inteira de uma vez.
 */
export const CAMADA = {
  /** Linha fixa de tabela, coluna travada: flutua dentro da própria tela. */
  conteudo: "z-10",

  /** Cabeçalho fixo e listas que abrem (busca, seleção): flutuam sobre a tela. */
  conteudoFlutuante: "z-20",

  /**
   * A barra de atalhos presa no pé da tela, só no celular. Acima do
   * cabeçalho fixo da matriz de acessos, que rola por baixo dela; abaixo dos
   * avisos, que precisam aparecer por cima de tudo.
   */
  barraInferior: "z-30",

  /** O menu lateral, que no computador passa por cima da tela ao abrir. */
  menu: "lg:z-40",

  /**
   * Avisos que não podem ser cobertos por nada: a chamada de nova versão e o
   * atalho de pular para o conteúdo, que é a porta de entrada de quem usa
   * teclado.
   */
  aviso: "z-50",
} as const;
