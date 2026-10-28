/**
 * Quais cópias ficam guardadas e quais podem ir embora.
 *
 * Guardar tudo para sempre parece prudente e não é: a pasta cresce sem fim e,
 * no dia do aperto, quem procura tem trezentos arquivos parecidos pela frente.
 * Guardar só a última é pior ainda — se o estrago entrou ontem e ninguém viu,
 * a única cópia já está contaminada.
 *
 * Então a regra tem dois degraus: **todo dia do último mês**, para desfazer um
 * erro recente escolhendo o dia certo, e **uma de cada mês do último ano**,
 * para alcançar um estrago antigo sem carregar o ano inteiro de arquivos.
 *
 * A decisão vive aqui, separada do envio, porque é a parte que precisa de
 * teste: apagar a cópia errada é um defeito que só aparece quando já não há
 * como voltar atrás.
 */

export interface CopiaRemota {
  /** Caminho do arquivo no armazenamento. */
  caminho: string;
  criadaEm: Date;
  /** Bytes do arquivo já compactado. */
  tamanho: number;
}

export interface Retencao {
  manter: CopiaRemota[];
  apagar: CopiaRemota[];
}

/** Dias em que toda cópia é guardada, sem escolher. */
export const DIAS_INTEIROS = 30;

/**
 * Até onde vai a guarda mensal, em dias.
 *
 * É contado em dias, e não em meses, de propósito: subtrair mês de data
 * esbarra em fevereiro e nos meses de 31 dias, e a conta passa a depender do
 * dia em que o agendador rodou. Dia é dia em qualquer mês.
 */
export const DIAS_MENSAIS = 365;

function chaveDoMes(data: Date) {
  return `${data.getUTCFullYear()}-${String(data.getUTCMonth() + 1).padStart(2, "0")}`;
}

function diasAntes(data: Date, dias: number) {
  const limite = new Date(data);
  limite.setUTCDate(limite.getUTCDate() - dias);
  return limite;
}

/**
 * Separa as cópias entre as que ficam e as que saem.
 *
 * `hoje` entra como argumento em vez de ser lido do relógio para que o teste
 * possa envelhecer as cópias sem esperar um ano.
 */
export function planejarRetencao(copias: CopiaRemota[], hoje: Date): Retencao {
  const limiteDiario = diasAntes(hoje, DIAS_INTEIROS);
  const limiteMensal = diasAntes(hoje, DIAS_MENSAIS);

  // Da mais nova para a mais velha: assim, a primeira de cada mês que aparece
  // é a mais recente daquele mês, que é justamente a que vale a pena guardar.
  const ordenadas = [...copias].sort((a, b) => b.criadaEm.getTime() - a.criadaEm.getTime());

  const mesesGuardados = new Set<string>();
  const manter: CopiaRemota[] = [];
  const apagar: CopiaRemota[] = [];

  for (const copia of ordenadas) {
    if (copia.criadaEm >= limiteDiario) {
      // Dentro do mês corrente de guarda: fica, e o mês dela já está coberto.
      mesesGuardados.add(chaveDoMes(copia.criadaEm));
      manter.push(copia);
      continue;
    }

    const mes = chaveDoMes(copia.criadaEm);
    if (copia.criadaEm >= limiteMensal && !mesesGuardados.has(mes)) {
      mesesGuardados.add(mes);
      manter.push(copia);
      continue;
    }

    apagar.push(copia);
  }

  return { manter, apagar };
}
