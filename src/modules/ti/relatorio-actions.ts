"use server";

import { db } from "@/db/client";
import { requireUser } from "@/modules/auth/dal";
import { can } from "@/modules/auth/permissions";
import type {
  ClienteRanking,
  FornecedorRanking,
  SaidaRanking,
} from "./queries";
import {
  isPeriodo,
  type Periodo,
  topClientes,
  topEntradas,
  topFornecedores,
  topSaidas,
} from "./queries";

export interface DadosDoRelatorio {
  entradas: SaidaRanking[];
  saidas: SaidaRanking[];
  fornecedores: FornecedorRanking[];
  clientes: ClienteRanking[];
  dias: Periodo;
}

/**
 * Os números do relatório, buscados na hora de gerar o PDF.
 *
 * O botão mora no "Meu perfil", que abre em qualquer tela — então os dados
 * não podem vir prontos pela página, como vinham quando o botão ficava na
 * Gestão da T.I. Buscar aqui também garante que o papel saia com o que está
 * no banco agora, e não com o que a aba carregou faz meia hora.
 *
 * A porta é a mesma do botão: sem `reports:export`, não há resposta. Esconder
 * o botão não protege nada — quem souber o nome da ação chamaria direto.
 */
export async function dadosDoRelatorio(
  dias: number,
): Promise<DadosDoRelatorio | null> {
  const user = await requireUser();
  if (!can(user, "reports:export")) return null;

  const janela: Periodo = isPeriodo(dias) ? (dias as Periodo) : 90;

  const [entradas, saidas, fornecedores, clientes] = await Promise.all([
    topEntradas(db, janela),
    topSaidas(db, janela),
    topFornecedores(db, janela),
    topClientes(db, janela),
  ]);

  return { entradas, saidas, fornecedores, clientes, dias: janela };
}
