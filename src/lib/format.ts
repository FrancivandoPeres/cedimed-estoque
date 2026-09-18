const integer = new Intl.NumberFormat("pt-BR");

export function formatNumber(value: number) {
  return integer.format(value);
}

/** AAAA-MM-DD → DD/MM/AAAA, sem conversão de fuso horário. */
export function formatIsoDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function formatLongToday(now: Date = new Date()) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "full" }).format(now);
}

export function plural(count: number, singular: string, pluralForm: string) {
  return `${formatNumber(count)} ${count === 1 ? singular : pluralForm}`;
}
