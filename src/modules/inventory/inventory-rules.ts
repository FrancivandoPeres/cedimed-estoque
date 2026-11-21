/** Regras de negócio parametrizáveis do controle de estoque. */
export const INVENTORY_RULES = {
  /**
   * Níveis de atenção da validade, em dias até o vencimento (inclusive).
   * O alerta começa em `attentionDays` (padrão de mercado: 120 dias) e fica mais
   * forte a cada faixa. Lotes com validade anterior a hoje são "vencidos".
   */
  expiryLevels: {
    attentionDays: 120,
    warningDays: 60,
    criticalDays: 30,
  },
  /** Código gerado automaticamente no primeiro cadastro de um produto (ex.: MED-05). */
  medicationCode: {
    prefix: "MED-",
    minDigits: 2,
  },
  /** Estoque mínimo usado quando o medicamento não define o seu próprio. */
  defaultMinStock: 100,
} as const;
