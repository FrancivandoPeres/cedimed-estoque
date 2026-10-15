const integer = new Intl.NumberFormat("pt-BR");

export function formatNumber(value: number) {
  return integer.format(value);
}

/** AAAA-MM-DD → DD/MM/AAAA, sem conversão de fuso horário. */
export function formatIsoDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

/** Dia e hora lado a lado (14/10/2026, 20:58) — quando "quando" é a pergunta. */
export function formatDateTime(date: Date) {
  return dateTime.format(date);
}

export function formatLongToday(now: Date = new Date()) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "full" }).format(now);
}

export function plural(count: number, singular: string, pluralForm: string) {
  return `${formatNumber(count)} ${count === 1 ? singular : pluralForm}`;
}
