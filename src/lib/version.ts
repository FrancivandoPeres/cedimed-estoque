/**
 * Versão publicada do sistema.
 *
 * O identificador é o commit que a Vercel publicou. A página carrega com a
 * versão do servidor que a serviu; quando a T.I. publica um ajuste, o servidor
 * passa a responder outra, e a diferença é o que dispara o aviso.
 */

/**
 * Versão desta publicação. Nula fora da Vercel — em desenvolvimento não existe.
 *
 * O identificador do deploy vem primeiro porque muda a cada publicação; o
 * commit só muda quando há commit novo, e republicar o mesmo commit (ao trocar
 * uma variável de ambiente, por exemplo) também entrega um sistema diferente.
 * As duas pontas — a página e a consulta — leem isto na mesma requisição, então
 * não há risco de uma ver um valor e a outra ver outro.
 */
export function currentVersion(): string | null {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || null;
}

/**
 * Só avisa quando as duas versões existem e são diferentes.
 *
 * Versão ausente acontece em desenvolvimento e quando a consulta falha. Avisar
 * nesses casos treinaria a equipe a ignorar o aviso — e aí ele não serve para
 * o dia em que importa.
 */
export function shouldNotifyUpdate(carregada: string | null, atual: string | null): boolean {
  if (!carregada || !atual) return false;
  return carregada !== atual;
}
