/** Endereços do mapa. O nível de zoom vive na URL: voltar/avançar e links diretos funcionam. */

export const mapUrl = {
  overview: () => "/mapa",
  corridor: (corridor: number) => `/mapa?corredor=${corridor}`,
  level: (corridor: number, level: number) => `/mapa?corredor=${corridor}&andar=${level}`,
  position: (code: string) => `/mapa?posicao=${encodeURIComponent(code)}`,
  /**
   * Mapa geral logo depois de remover um corredor. O número viaja no endereço
   * só para o aviso saber o que confirmar; a tela do corredor removido não
   * chega a existir no caminho.
   */
  afterRemoval: (corridor: number) => `/mapa?removido=${corridor}`,
};

export function parseMapParams(params: Record<string, string | string[] | undefined>) {
  const one = (key: string) => {
    const value = params[key];
    return typeof value === "string" ? value : undefined;
  };
  const int = (key: string) => {
    const n = Number(one(key));
    return Number.isInteger(n) && n > 0 ? n : undefined;
  };
  return {
    corridor: int("corredor"),
    level: int("andar"),
    positionCode: one("posicao")?.trim().toUpperCase() || undefined,
    registeredItemId: one("registrado"),
    removedCorridor: int("removido"),
  };
}
