/**
 * Quanto tempo a pessoa pode ficar fora da tela antes de o sistema pedir a
 * senha de novo.
 *
 * O sistema é usado sobretudo no celular, e celular largado no balcão com o
 * estoque aberto é a porta mais fácil que existe: qualquer um pega e dá
 * saída em nome do dono do aparelho. Cinco minutos foi a escolha da empresa —
 * uma olhada no WhatsApp ou uma ligação não derrubam ninguém; o celular
 * esquecido no bolso, sim.
 *
 * Vale nos dois lados com o mesmo número: a tela aberta avisa o servidor a
 * cada minuto que continua ali, e o servidor recusa a sessão que ficou mais
 * que isso sem aviso. A decisão é do servidor — a tela só antecipa a ida
 * para o login, para a pessoa não voltar para uma página que já não vale.
 *
 * Este arquivo não importa nada de propósito: roda no navegador também.
 */
export const AUSENCIA_MAXIMA_MS = 5 * 60 * 1000;

/**
 * De quanto em quanto tempo a tela aberta avisa que continua ali. Bem abaixo
 * do limite: um aviso que se perde na rede não basta para derrubar ninguém.
 */
export const INTERVALO_DO_SINAL_MS = 60 * 1000;

/** O endereço do login quando a sessão caiu por ausência — a tela diz o porquê. */
export const LOGIN_POR_AUSENCIA = "/login?ausente=1";
