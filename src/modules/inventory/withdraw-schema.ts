import * as z from "zod";

const quantity = z.preprocess(
  (value) => (value === "" || value == null ? undefined : value),
  z.coerce
    .number({ error: "Informe a quantidade a retirar." })
    .int({ error: "A quantidade deve ser um número inteiro." })
    .positive({ error: "A quantidade deve ser maior que zero." })
    .max(1_000_000, { error: "Quantidade acima do permitido." }),
);

/**
 * Saída de estoque: uma ou mais posições do mesmo medicamento em uma operação.
 * A posição é sempre escolhida pelo usuário — o sistema nunca decide sozinho.
 */
export const WithdrawStockSchema = z.object({
  lines: z
    .array(z.object({ stockItemId: z.string().min(1), quantity }))
    .min(1, { error: "Informe a quantidade em pelo menos uma posição." })
    .max(50, { error: "Selecione no máximo 50 posições por operação." })
    .refine(
      (lines) => new Set(lines.map((l) => l.stockItemId)).size === lines.length,
      { error: "A mesma posição foi informada duas vezes." },
    ),
  reason: z
    .string()
    .trim()
    .max(200, { error: "Use no máximo 200 caracteres." })
    .optional()
    .transform((value) => value || undefined),
});

export interface WithdrawStockLine {
  stockItemId: string;
  quantity: number;
}

/** Observação é opcional; o schema entrega exatamente este formato. */
export interface WithdrawStockInput {
  lines: WithdrawStockLine[];
  reason?: string;
}
