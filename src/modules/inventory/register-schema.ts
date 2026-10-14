import * as z from "zod";
import { STOCK_ITEM_STATUSES } from "@/db/schema";
import { cnpjDigits, isValidCnpj } from "@/modules/suppliers/cnpj";

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

function isRealDate(value: string) {
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/**
 * Campo da nota fiscal: obrigatório, só dígitos, guardado sem zero à esquerda.
 * O zero à esquerda é o que mais cria nota duplicada — a mesma nota digitada
 * como `0001` numa vez e `1` na outra viraria duas.
 */
function invoiceField(ausente: string, maximo: number) {
  return z
    // A mensagem no construtor cobre o campo que nem chega (`undefined`), e não
    // só o campo vazio: sem ela o Zod responde em inglês a quem cadastra.
    .string({ error: ausente })
    .trim()
    .min(1, { error: ausente })
    // Campo vazio já é cobrado acima; conferir o formato aqui repetiria o aviso.
    .refine((value) => value === "" || /^\d+$/.test(value), {
      error: "Use só números, como está impresso na nota.",
    })
    .refine((value) => value.length <= maximo, {
      error: `Use no máximo ${maximo} dígitos.`,
    })
    .transform((value) => value.replace(/^0+(?=\d)/, ""));
}

/** Cadastro de medicamento em uma posição: catálogo + lote + quantidade + localização. */
export const RegisterStockSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { error: "Informe o nome do medicamento." })
    .max(120, { error: "Use no máximo 120 caracteres." }),
  /** Produto já cadastrado escolhido na busca. Vazio = produto novo (código gerado ao salvar). */
  medicationId: z
    .string()
    .optional()
    .transform((value) => value || undefined),
  /**
   * A nota que trouxe a remessa. Número e série são só dígitos, sem zeros à
   * esquerda: assim `000128449` e `128449` são reconhecidos como a mesma nota,
   * em vez de virarem duas.
   */
  invoiceNumber: invoiceField("Informe o número.", 12),
  invoiceSeries: invoiceField("Informe a série.", 4),
  /**
   * De quem veio a remessa. O CNPJ é a identidade do fornecedor — ao salvar,
   * ele encontra o cadastro existente ou cria um novo; por isso não há campo de
   * id aqui. Obrigatório: entrada sem origem não fecha a rastreabilidade.
   */
  supplierName: z
    .string({ error: "Informe o nome do fornecedor." })
    .trim()
    .min(2, { error: "Informe o nome do fornecedor." })
    .max(120, { error: "Use no máximo 120 caracteres." }),
  supplierCnpj: z
    .string({ error: "Informe o CNPJ do fornecedor." })
    .trim()
    .min(1, { error: "Informe o CNPJ do fornecedor." })
    // Campo vazio já é cobrado acima; conferir os dígitos aqui repetiria o aviso.
    .refine((value) => value === "" || isValidCnpj(value), {
      error: "CNPJ inválido. Confira os dígitos impressos na nota.",
    })
    .transform(cnpjDigits),
  batchNumber: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, { error: "Informe o lote." })
    .max(40, { error: "Use no máximo 40 caracteres." }),
  quantity: z.preprocess(
    (value) => (value === "" || value == null ? undefined : value),
    z.coerce
      .number({ error: "Informe a quantidade." })
      .int({ error: "A quantidade deve ser um número inteiro." })
      .positive({ error: "A quantidade deve ser maior que zero." })
      .max(1_000_000, { error: "Quantidade acima do permitido." }),
  ),
  expiryDate: z
    .string()
    .regex(isoDate, { error: "Informe a data de validade." })
    .refine(isRealDate, { error: "Data de validade inválida." }),
  positionId: z.string().min(1, { error: "Escolha corredor, andar e posição." }),
  status: z.enum(STOCK_ITEM_STATUSES, { error: "Escolha o status." }),
  notes: z
    .string()
    .trim()
    .max(500, { error: "Use no máximo 500 caracteres." })
    .transform((value) => value || null),
});

export type RegisterStockInput = z.infer<typeof RegisterStockSchema>;
export type RegisterStockField = keyof RegisterStockInput;
