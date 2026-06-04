export const brl = (n: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n || 0);

export const pct = (n: number) =>
  `${(n || 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
