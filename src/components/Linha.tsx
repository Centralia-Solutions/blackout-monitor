"use client";

import { useMemo, useState } from "react";
import { horaBR } from "@/lib/formato";

const L = 960;
const A = 190;
const M = { t: 14, r: 8, b: 26, l: 34 };
const PASSO = 15 * 60 * 1000;

/** Barras de 15 min: quantas manchetes novas apareceram em cada intervalo (hora de Brasília). */
export function Linha({ datas, inicio, fim }: { datas: string[]; inicio: string; fim: string }) {
  const [foco, setFoco] = useState<number | null>(null);
  const { caixas, max } = useMemo(() => {
    const t0 = Math.floor(+new Date(inicio) / PASSO) * PASSO;
    const n = Math.max(1, Math.ceil((+new Date(fim) - t0) / PASSO));
    const caixas = Array.from({ length: n }, (_, i) => ({ ini: t0 + i * PASSO, n: 0 }));
    for (const d of datas) {
      const i = Math.floor((+new Date(d) - t0) / PASSO);
      if (i >= 0 && i < n) caixas[i].n++;
    }
    return { caixas, max: Math.max(4, ...caixas.map((c) => c.n)) };
  }, [datas, inicio, fim]);

  const w = (L - M.l - M.r) / caixas.length;
  // Teto "redondo" (1, 2 ou 5 × 10ⁿ) para as marcas do eixo ficarem legíveis.
  const passoBruto = max / 2;
  const mag = 10 ** Math.floor(Math.log10(passoBruto));
  const passo = [1, 2, 5, 10].map((k) => k * mag).find((v) => v >= passoBruto)!;
  const yMax = passo * 2;
  const y = (v: number) => M.t + (A - M.t - M.b) * (1 - v / yMax);
  const base = y(0);
  const ticks = [0, yMax / 2, yMax];

  return (
    <div className="linha">
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label="Notícias novas a cada 15 minutos" onMouseLeave={() => setFoco(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.l} x2={L - M.r} y1={y(t)} y2={y(t)} className="grade" />
            <text x={M.l - 8} y={y(t) + 4} className="eixo" textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        {caixas.map((c, i) => {
          const x = M.l + i * w + 1;
          const bw = Math.max(1, w - 2); // 2px de respiro entre barras
          const h = base - y(c.n);
          const r = Math.min(4, bw / 2, h);
          const d = h > 0 ? `M${x},${base}V${base - h + r}Q${x},${base - h} ${x + r},${base - h}H${x + bw - r}Q${x + bw},${base - h} ${x + bw},${base - h + r}V${base}Z` : "";
          const hora = new Date(c.ini).getUTCMinutes() === 0;
          return (
            <g key={c.ini}>
              {d && <path d={d} className={foco === i ? "barra foco" : "barra"} />}
              {hora && (
                <text x={x} y={A - 6} className="eixo">
                  {horaBR(c.ini)}
                </text>
              )}
              {/* alvo de hover maior que a barra */}
              <rect x={M.l + i * w} y={M.t} width={w} height={base - M.t} fill="transparent" onMouseEnter={() => setFoco(i)} />
            </g>
          );
        })}
        <line x1={M.l} x2={L - M.r} y1={base} y2={base} className="base" />
      </svg>
      {foco !== null && (
        <div className="dica dica-linha" style={{ left: `${((M.l + (foco + 0.5) * w) / L) * 100}%` }}>
          <strong>
            {horaBR(caixas[foco].ini)}–{horaBR(caixas[foco].ini + PASSO)}
          </strong>
          <span>
            {caixas[foco].n} {caixas[foco].n === 1 ? "notícia nova" : "notícias novas"}
          </span>
        </div>
      )}
    </div>
  );
}
