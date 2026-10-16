/**
 * A saudação de quem chega.
 *
 * A mesma pessoa vê a mesma frase o dia inteiro, e outra no dia seguinte;
 * pessoas diferentes veem frases diferentes no mesmo dia. Isso sai de uma
 * conta sobre o nome de quem entra e a data — não de sorteio. Sorteio trocaria
 * a frase a cada recarga da tela, e aí ela vira enfeite piscando: ninguém lê.
 *
 * Nada disso vai ao banco.
 */

const TIMEZONE = "America/Sao_Paulo";

const partes = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hour12: false,
});

/** Dia e hora no relógio do galpão, não no do servidor. */
function noGalpao(now: Date) {
  const campos = Object.fromEntries(
    partes.formatToParts(now).map((p) => [p.type, p.value]),
  ) as Record<string, string>;
  return {
    dia: `${campos.year}-${campos.month}-${campos.day}`,
    // Meia-noite sai como "24" em algumas plataformas.
    hora: Number(campos.hour) % 24,
  };
}

export function greetingFor(now: Date): "Bom dia" | "Boa tarde" | "Boa noite" {
  const { hora } = noGalpao(now);
  if (hora >= 5 && hora < 12) return "Bom dia";
  if (hora >= 12 && hora < 18) return "Boa tarde";
  return "Boa noite";
}

/**
 * Frases sobre o trabalho, não sobre a pessoa.
 *
 * Elogio ao funcionário — "você é incrível" — soa falso em galpão e a equipe
 * percebe na primeira semana. O que é verdade aqui dispensa enfeite: o que se
 * faz nesta prateleira termina em alguém tomando o remédio certo, na hora.
 */
export const PHRASES = [
  "Cada caixa no lugar certo é alguém que recebe o remédio na hora.",
  "Estoque organizado é tempo que ninguém perde procurando.",
  "O que você confere hoje, alguém agradece amanhã sem nem saber.",
  "Trabalho bem feito aqui quase não aparece — porque nada deu errado.",
  "Um lote no lugar certo vale por dez procurados às pressas.",
  "Conferir com calma agora evita correria depois.",
  "Quem organiza o estoque cuida de gente, mesmo sem ver quem.",
  "Validade em dia é remédio que chega bom na mão de alguém.",
  "O endereço certo na prateleira é o que faz a entrega sair no prazo.",
  "Aqui ninguém mexe com caixa: mexe com o tratamento de alguém.",
  "Dia bom é aquele em que cada coisa está onde deveria estar.",
  "A pressa some quando o estoque está em ordem.",
  "Anotar direito agora é não precisar lembrar depois.",
  "Atenção na entrada poupa dor de cabeça na saída.",
  "O sistema confere os números; você confere a realidade.",
  "Quem guarda bem, acha rápido.",
  "Remédio no lugar certo é cuidado que chega inteiro.",
  "Capricho de hoje é prateleira em ordem a semana toda.",
  "Cada conferência evita um susto lá na frente.",
  "Ninguém quer ouvir que o remédio acabou. É disso que o estoque cuida.",
  "Não existe caixa pequena quando é remédio de alguém.",
  "Melhor olhar duas vezes do que procurar o dia inteiro.",
  "Quem registra protege a si e à equipe.",
  "Validade conferida é prejuízo que não acontece.",
  "A ordem na prateleira é o que deixa o dia leve.",
  "Lote conferido na entrada não vira problema na saída.",
  "Seu cuidado aqui vira alívio na casa de alguém.",
  "Lote bem endereçado é problema que nunca vai existir.",
  "Corredor arrumado de manhã é entrega saindo no prazo à tarde.",
  "Quem confere a nota segura o estoque inteiro.",
  "Prateleira certa poupa passo, e passo poupado é dia mais curto.",
  "Nada aqui é só caixa empilhada: é remédio esperando a hora.",
] as const;

/** Espalha as frases de forma estável — mesma entrada, mesma saída, sempre. */
function embaralhar(chave: string): number {
  let soma = 5381;
  for (let i = 0; i < chave.length; i++) {
    soma = ((soma << 5) + soma + chave.charCodeAt(i)) | 0;
  }
  return Math.abs(soma);
}

/** A frase desta pessoa, neste dia. */
export function phraseFor(userId: string, now: Date = new Date()): string {
  const { dia } = noGalpao(now);
  return PHRASES[embaralhar(`${userId}:${dia}`) % PHRASES.length];
}
