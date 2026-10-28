import { gzipSync } from "node:zlib";
import { del, list, put } from "@vercel/blob";
import type { DatabaseDump } from "@/db/backup";
import { type CopiaRemota, planejarRetencao } from "./retencao";

/**
 * A cópia de segurança guardada fora do banco.
 *
 * O arquivo vai para o Blob da Vercel — outro fornecedor, outra conta, outro
 * jeito de quebrar. Guardar a cópia no mesmo Supabase que ela existe para
 * socorrer seria guardar a chave reserva dentro do carro trancado.
 *
 * O arquivo é **privado**. Ele carrega nome, e-mail e o hash da senha de todo
 * mundo: cópia de segurança publicada na internet é vazamento com outro nome.
 */

/** Pasta das cópias dentro do armazenamento. */
export const PASTA = "copias";

/** O armazenamento ainda não foi ligado ao projeto na Vercel. */
export class ArmazenamentoNaoConfigurado extends Error {
  constructor() {
    super(
      "O armazenamento das cópias não está configurado: falta BLOB_READ_WRITE_TOKEN. " +
        "Crie o Blob na Vercel e ligue ao projeto.",
    );
    this.name = "ArmazenamentoNaoConfigurado";
  }
}

/**
 * Sem token, o trabalho para aqui com nome e sobrenome.
 *
 * O contrário — seguir em frente e falhar lá dentro, na biblioteca — devolve
 * um erro de rede qualquer, e quem lê o registro às três da manhã não descobre
 * que o que faltava era um botão apertado no painel da Vercel.
 */
function token() {
  const valor = process.env.BLOB_READ_WRITE_TOKEN;
  if (!valor) throw new ArmazenamentoNaoConfigurado();
  return valor;
}

/**
 * O nome carrega a data e a hora, em ordem que ordena sozinha: a lista
 * alfabética do painel já sai em ordem cronológica, sem ninguém explicar.
 */
export function nomeDaCopia(geradoEm: string) {
  return `${PASTA}/cedimed-${geradoEm.slice(0, 19).replace(/[:T]/g, "-")}.json.gz`;
}

export interface CopiaEnviada {
  caminho: string;
  /** Bytes do arquivo compactado, que é o que ocupa lugar. */
  tamanho: number;
  /** Bytes do arquivo antes de compactar, para saber o quanto rendeu. */
  tamanhoOriginal: number;
}

/**
 * Compacta e envia.
 *
 * O arquivo vai compactado porque o banco é texto repetitivo e encolhe cinco
 * ou seis vezes — o que estica muito o que cabe no plano gratuito, e deixa o
 * envio mais rápido num horário em que ninguém está olhando para consertar.
 */
export async function enviarCopia(dump: DatabaseDump): Promise<CopiaEnviada> {
  const credencial = token();
  const texto = Buffer.from(JSON.stringify(dump), "utf8");
  const compactado = gzipSync(texto);
  const caminho = nomeDaCopia(dump.geradoEm);

  await put(caminho, compactado, {
    access: "private",
    token: credencial,
    contentType: "application/gzip",
    // O nome já é único pela data e hora; sufixo ao acaso só atrapalharia
    // quem procura o arquivo de um dia específico.
    addRandomSuffix: false,
  });

  return { caminho, tamanho: compactado.byteLength, tamanhoOriginal: texto.byteLength };
}

/** Todas as cópias guardadas, da mais nova para a mais velha. */
export async function listarCopias(): Promise<CopiaRemota[]> {
  const credencial = token();
  const copias: CopiaRemota[] = [];
  let cursor: string | undefined;

  // A listagem vem em páginas. Hoje cabe tudo numa só, mas o laço custa três
  // linhas e evita que, no ano que vem, a conta passe a ignorar as mais antigas.
  do {
    const pagina = await list({ prefix: `${PASTA}/`, token: credencial, cursor });
    for (const blob of pagina.blobs) {
      copias.push({ caminho: blob.pathname, criadaEm: blob.uploadedAt, tamanho: blob.size });
    }
    cursor = pagina.hasMore ? pagina.cursor : undefined;
  } while (cursor);

  return copias.sort((a, b) => b.criadaEm.getTime() - a.criadaEm.getTime());
}

/** A cópia mais recente, ou `null` quando ainda não existe nenhuma. */
export async function ultimaCopia(): Promise<CopiaRemota | null> {
  const copias = await listarCopias();
  return copias[0] ?? null;
}

/**
 * Apaga o que a regra de retenção dispensou.
 *
 * Roda depois do envio, nunca antes: se o envio de hoje falhar, as cópias
 * antigas continuam todas lá. Limpar primeiro seria abrir mão do que se tem
 * confiando no que ainda não chegou.
 */
export async function limparAntigas(hoje: Date = new Date()): Promise<CopiaRemota[]> {
  const { apagar } = planejarRetencao(await listarCopias(), hoje);
  if (apagar.length === 0) return [];

  await del(
    apagar.map((copia) => copia.caminho),
    { token: token() },
  );
  return apagar;
}
