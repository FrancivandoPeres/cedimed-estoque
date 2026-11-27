import * as z from "zod";
import { formatCnpj, isValidCnpj } from "@/modules/suppliers/cnpj";

/** Só os dígitos. */
export const digits = (value: string) => value.replace(/\D/g, "");

/** CPF com os dois dígitos verificadores conferidos. */
export function isValidCpf(value: string): boolean {
  const d = digits(value);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

/** CPF ou CNPJ com a máscara de sempre. */
export function formatDocument(value: string): string {
  const d = digits(value);
  if (d.length === 11) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  if (d.length === 14) return formatCnpj(d);
  return value;
}

/** Telefone com DDD: (51) 99999-9999 ou (51) 3333-4444. */
export function formatPhone(value: string): string {
  const d = digits(value);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return value;
}

const opcional = (value: unknown) => (typeof value === "string" && value.trim() === "" ? undefined : value);

export const NOTES_MAX = 500;
export const REASON_MAX = 300;

export const NovoPedidoSchema = z.object({
  customerName: z
    .string({ error: "Informe o nome do cliente." })
    .trim()
    .min(2, { error: "Informe o nome do cliente." })
    .max(120, { error: "Use no máximo 120 caracteres." }),
  // Obrigatórios: quem é o cliente e como localizá-lo precisam estar no pedido.
  customerDocument: z.preprocess(
    opcional,
    z
      .string({ error: "Informe o CPF ou CNPJ do cliente." })
      .transform(digits)
      .refine((d) => (d.length === 11 ? isValidCpf(d) : d.length === 14 ? isValidCnpj(d) : false), {
        error: "CPF ou CNPJ inválido. Confira os números.",
      }),
  ),
  customerPhone: z.preprocess(
    opcional,
    z
      .string({ error: "Informe o telefone com DDD." })
      .transform(digits)
      .refine((d) => d.length === 10 || d.length === 11, {
        error: "Telefone com DDD: 10 ou 11 números.",
      }),
  ),
  notes: z.preprocess(
    opcional,
    z.string().trim().max(NOTES_MAX, { error: `Use no máximo ${NOTES_MAX} caracteres.` }).optional(),
  ),
});
export type NovoPedidoInput = z.infer<typeof NovoPedidoSchema>;
export type NovoPedidoField = keyof NovoPedidoInput;

export const ItemSchema = z.object({
  medicationId: z.string({ error: "Escolha um medicamento da lista." }).min(1, {
    error: "Escolha um medicamento da lista.",
  }),
  quantity: z.preprocess(
    (value) => (value === "" || value == null ? undefined : value),
    z.coerce
      .number({ error: "Informe a quantidade." })
      .int({ error: "A quantidade deve ser um número inteiro." })
      .positive({ error: "A quantidade deve ser maior que zero." })
      .max(1_000_000, { error: "Quantidade acima do permitido." }),
  ),
});

export const CancelarSchema = z.object({
  reason: z
    .string({ error: "Escreva o motivo do cancelamento." })
    .trim()
    .min(3, { error: "Escreva o motivo do cancelamento." })
    .max(REASON_MAX, { error: `Use no máximo ${REASON_MAX} caracteres.` }),
});
