// Escala sequencial (um tom, cobalto), validada contra o fundo #071324 com o validador do dataviz (--ordinal --mode dark).
export const RAMPA = ["#24479A", "#2F5CC4", "#4A7FE6", "#7DADFF", "#BCD5FF"] as const;
export const SEM_DADO = "#12223A";
export const FAIXAS = [
  { min: 1, max: 1, rotulo: "1" },
  { min: 2, max: 4, rotulo: "2–4" },
  { min: 5, max: 14, rotulo: "5–14" },
  { min: 15, max: 49, rotulo: "15–49" },
  { min: 50, max: Infinity, rotulo: "50+" },
];
export function corDe(n: number) {
  if (!n) return SEM_DADO;
  const i = FAIXAS.findIndex((f) => n >= f.min && n <= f.max);
  return RAMPA[i < 0 ? RAMPA.length - 1 : i];
}
