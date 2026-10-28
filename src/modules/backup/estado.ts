import { ArmazenamentoNaoConfigurado, listarCopias } from "./copia-remota";
import type { CopiaRemota } from "./retencao";

/**
 * Em que pé está a cópia de segurança.
 *
 * Isto existe por um motivo só: **falha silenciosa é pior que não ter backup.**
 * Se o agendador quebrar numa terça e ninguém souber, o sistema segue parecendo
 * protegido enquanto a última cópia envelhece. Quem confia numa cópia de três
 * meses atrás está pior do que quem sabe que não tem nenhuma — porque o
 * segundo toma cuidado, e o primeiro não.
 *
 * Por isso a resposta não é "deu certo" ou "deu errado", e sim **há quanto
 * tempo** foi a última. É a idade que denuncia; o erro do dia pode nem ter
 * sido registrado.
 */

export type Situacao = "em-dia" | "atrasada" | "parada" | "sem-copia" | "sem-armazenamento" | "erro";

/** Até aqui, está no ritmo: o agendador roda uma vez por dia. */
export const DIAS_EM_DIA = 2;

/**
 * Daqui para cima, alguma coisa quebrou e ninguém viu.
 *
 * Sete dias não é um número redondo escolhido à toa: é o prazo em que o
 * Supabase suspende projeto parado. Cópia com mais de uma semana costuma
 * significar que o agendador parou — e que o banco está a caminho de hibernar.
 */
export const DIAS_PARADA = 7;

export function diasDesde(data: Date, agora: Date): number {
  const umDia = 24 * 60 * 60 * 1000;
  return Math.floor((agora.getTime() - data.getTime()) / umDia);
}

export function classificarIdade(dias: number): Extract<Situacao, "em-dia" | "atrasada" | "parada"> {
  if (dias <= DIAS_EM_DIA) return "em-dia";
  if (dias < DIAS_PARADA) return "atrasada";
  return "parada";
}

export interface EstadoDasCopias {
  situacao: Situacao;
  ultima?: CopiaRemota;
  /** Dias desde a última cópia. */
  dias?: number;
  /** Quantas cópias estão guardadas agora. */
  total?: number;
  /** Soma dos arquivos, para acompanhar o consumo do plano. */
  bytes?: number;
  /** Explicação curta quando não deu para saber. */
  mensagem?: string;
}

/**
 * Lê o armazenamento e diz o que encontrou.
 *
 * Nunca lança: esta informação aparece dentro da tela de Gestão da T.I., e
 * derrubar a tela inteira porque o armazenamento não respondeu seria trocar um
 * aviso por um apagão.
 */
export async function estadoDasCopias(agora: Date = new Date()): Promise<EstadoDasCopias> {
  try {
    const copias = await listarCopias();
    const ultima = copias[0];
    if (!ultima) return { situacao: "sem-copia", total: 0, bytes: 0 };

    const dias = diasDesde(ultima.criadaEm, agora);
    return {
      situacao: classificarIdade(dias),
      ultima,
      dias,
      total: copias.length,
      bytes: copias.reduce((soma, copia) => soma + copia.tamanho, 0),
    };
  } catch (erro) {
    if (erro instanceof ArmazenamentoNaoConfigurado) return { situacao: "sem-armazenamento" };
    return { situacao: "erro", mensagem: (erro as Error).message };
  }
}
