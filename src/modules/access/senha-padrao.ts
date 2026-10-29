/**
 * O padrão de senha da casa: `Nome` + `ano` + `#` + sorteio.
 *
 * Ex.: `Bruno2026#K7X`.
 *
 * A forma veio da T.I., e a razão dela é o balcão: a senha é ditada em voz
 * alta ou escrita num papel para quem esqueceu a sua. Uma senha sorteada do
 * começo ao fim é segura e impossível de passar adiante sem erro.
 *
 * O final sorteado não é enfeite. Sem ele, o padrão seria inteiro
 * adivinhável — o nome está na tela de logins e em toda movimentação, e o ano
 * qualquer um sabe. Qualquer pessoa entraria como qualquer outra, e o
 * livro-razão pararia de provar quem mexeu, que é a única coisa que ele faz.
 *
 * Este arquivo não importa nada do Node de propósito: a tela precisa montar o
 * exemplo ("fica Bruno2026#···") e a tela roda no navegador. O sorteio em si
 * mora em `credenciais.ts`, do lado do servidor.
 */

/** Separa a parte que se sabe de cor da parte que ninguém adivinha. */
export const SEPARADOR = "#";

/** Três sorteados dão ~185 mil combinações. Com a trava do login, inviável. */
export const SORTEIO_NA_SENHA = 3;

/**
 * A primeira palavra do nome, sem acento e começando em maiúscula.
 *
 * Sem acento porque a senha é digitada por quem a recebeu, às vezes num
 * teclado de celular: um `é` que vira `e` custa uma segunda ida até a T.I.
 */
export function baseDaSenha(nome: string): string {
  const primeira = nome.trim().split(/\s+/)[0] ?? "";
  const semAcento = primeira.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const soLetras = semAcento.replace(/[^A-Za-z]/g, "");
  if (!soLetras) return "Acesso";
  return soLetras[0].toUpperCase() + soLetras.slice(1).toLowerCase();
}

/** O começo fixo da senha — o que a tela consegue mostrar antes de existir. */
export function comecoDaSenha(nome: string, hoje = new Date()): string {
  return `${baseDaSenha(nome)}${hoje.getFullYear()}${SEPARADOR}`;
}
