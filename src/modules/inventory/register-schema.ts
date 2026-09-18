import * as z from "zod";
import { STOCK_ITEM_STATUSES } from "@/db/schema";

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

function isRealDate(value: string) {
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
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
