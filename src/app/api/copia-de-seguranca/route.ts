import { timingSafeEqual } from "node:crypto";
import { dumpDatabase } from "@/db/backup";
import { db } from "@/db/client";
import {
  ArmazenamentoNaoConfigurado,
  enviarCopia,
  limparAntigas,
} from "@/modules/backup/copia-remota";

/**
 * A cópia de segurança diária.
 *
 * Quem chama é o agendador da Vercel, uma vez por dia (`vercel.json`). Ele não
 * tem cookie de sessão, então esta rota se autoriza por um segredo combinado:
 * `CRON_SECRET`. O proxy deixa a rota passar justamente porque a conferência
 * acontece aqui dentro — sem o segredo, nada é lido do banco.
 *
 * O trabalho tem um efeito de lado que vale tanto quanto o backup: a leitura
 * diária conta como atividade para o Supabase, e projeto com atividade não é
 * suspenso por inatividade. A mesma rotina guarda os dados e mantém o sistema
 * de pé.
 */

export const dynamic = "force-dynamic";

/**
 * Compara o segredo sem entregar o tamanho nem o ponto onde as letras passaram
 * a diferir. Uma comparação comum (`===`) para na primeira diferença, e o
 * tempo de resposta vira uma pista de quanto do segredo já foi acertado.
 */
function segredoConfere(recebido: string, esperado: string) {
  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  if (a.length !== b.length) {
    // Compara mesmo assim, contra si próprio, para o tempo não denunciar que
    // o que estava errado era o tamanho.
    timingSafeEqual(a, a);
    return false;
  }
  return timingSafeEqual(a, b);
}

function autorizado(request: Request) {
  const esperado = process.env.CRON_SECRET;
  // Sem segredo configurado a rota fica fechada, nunca aberta: um descuido na
  // configuração não pode virar uma porta para o banco inteiro.
  if (!esperado) return false;

  const cabecalho = request.headers.get("authorization") ?? "";
  const prefixo = "Bearer ";
  if (!cabecalho.startsWith(prefixo)) return false;
  return segredoConfere(cabecalho.slice(prefixo.length), esperado);
}

export async function GET(request: Request) {
  if (!autorizado(request)) {
    return Response.json({ erro: "Não autorizado." }, { status: 401 });
  }

  try {
    const dump = await dumpDatabase(db);
    const linhas = Object.values(dump.tabelas).reduce((total, t) => total + t.length, 0);

    const enviada = await enviarCopia(dump);
    // Só depois de a cópia de hoje estar guardada é que as velhas saem.
    const apagadas = await limparAntigas();

    return Response.json(
      {
        ok: true,
        caminho: enviada.caminho,
        linhas,
        bytes: enviada.tamanho,
        bytesOriginais: enviada.tamanhoOriginal,
        migracao: dump.migracao,
        apagadas: apagadas.map((copia) => copia.caminho),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (erro) {
    // O registro da Vercel é o único lugar onde alguém vai procurar depois.
    console.error("[copia-de-seguranca] falhou:", erro);

    if (erro instanceof ArmazenamentoNaoConfigurado) {
      return Response.json({ ok: false, erro: erro.message }, { status: 503 });
    }
    return Response.json({ ok: false, erro: "A cópia de segurança falhou." }, { status: 500 });
  }
}
