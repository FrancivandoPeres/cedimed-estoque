/**
 * Aumenta a área que aceita o toque sem mudar o desenho do elemento.
 *
 * Feito para as etiquetas pequenas que são link — o código da posição nos
 * cartões, que leva ao mapa. Desenhada, a etiqueta tem uns 24px de altura,
 * e o dedo precisa de 44: no galpão, com luva ou com pressa, alvo pequeno
 * vira toque errado. Crescer a etiqueta de verdade engordaria todos os
 * cartões; isto estende só a área de toque, por um pseudo-elemento invisível
 * em volta dela.
 *
 * Só no celular. No computador o ponteiro é preciso, e a área maior faria o
 * clique "pegar" num vizinho.
 */
export const ALVO_DE_TOQUE =
  "relative after:absolute after:-inset-x-1.5 after:-inset-y-2.5 after:content-[''] lg:after:hidden";
