"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { horaBR } from "@/lib/formato";

const L = 960;
const A = 120;
const M = { t: 8, r: 4, b: 22, l: 4 };
const PASSO = 15 * 60 * 1000;
const DURACAO_REPRISE = 18_000; // a noite inteira em 18 s

/**
 * Ritmo da cobertura que também é a barra de reprise (como num VOD):
 * arraste, use as setas ou dê play para ver a noite acontecer. "Ao vivo" volta ao presente.
 */
export function Reprise({
  datas,
  inicio,
  fim,
  ate,
  onAte,
}: {
  datas: string[];
  inicio: string;
  fim: string;
  ate: number | null;
  onAte: (t: number | null) => void;
}) {
  const [tocando, setTocando] = useState(false);
  const t0 = Math.floor(+new Date(inicio) / PASSO) * PASSO;
  const t1 = Math.max(+new Date(fim), t0 + PASSO);
  const atual = ate ?? t1;

  const { caixas, max } = useMemo(() => {
    const n = Math.max(1, Math.ceil((t1 - t0) / PASSO));
    const caixas = Array.from({ length: n }, (_, i) => ({ ini: t0 + i * PASSO, n: 0 }));
    for (const d of datas) {
      const i = Math.floor((+new Date(d) - t0) / PASSO);
      if (i >= 0 && i < n) caixas[i].n++;
    }
    return { caixas, max: Math.max(4, ...caixas.map((c) => c.n)) };
  }, [datas, t0, t1]);

  // Play: avança o ponteiro até o presente e então volta ao vivo.
  const ref = useRef({ atual, onAte });
  useEffect(() => {
    ref.current = { atual, onAte };
  });
  useEffect(() => {
    if (!tocando) return;
    const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let ultimo = performance.now();
    let pos = ref.current.atual >= t1 ? t0 : ref.current.atual;
    let id = 0;
    const passo = (agora: number) => {
      const dt = reduzido ? 0 : agora - ultimo;
      ultimo = agora;
      pos += reduzido ? PASSO : ((t1 - t0) * dt) / DURACAO_REPRISE;
      if (pos >= t1) {
        ref.current.onAte(null);
        setTocando(false);
        return;
      }
      ref.current.onAte(pos);
      id = reduzido ? window.setTimeout(() => passo(performance.now()), 400) : requestAnimationFrame(passo);
    };
    id = reduzido ? window.setTimeout(() => passo(performance.now()), 0) : requestAnimationFrame(passo);
    return () => (reduzido ? clearTimeout(id) : cancelAnimationFrame(id));
  }, [tocando, t0, t1]);

  const w = (L - M.l - M.r) / caixas.length;
  const base = A - M.b;
  const y = (v: number) => M.t + (base - M.t) * (1 - v / max);
  const x = (t: number) => M.l + ((t - t0) / (t1 - t0)) * (L - M.l - M.r);
  const aoVivo = ate === null;
  const pct = ((atual - t0) / (t1 - t0)) * 100;
  const ateAgora = datas.filter((d) => +new Date(d) <= atual).length;

  return (
    <div className="reprise">
      <div className="reprise-controles">
        <button
          className="reprise-play"
          onClick={() => setTocando((v) => !v)}
          aria-label={tocando ? "Pausar reprise" : "Rever a noite desde o início"}
          title={tocando ? "Pausar" : "Rever a noite"}
        >
          {tocando ? "❚❚" : "▶"}
        </button>
        <div className="reprise-info">
          <strong className="mono">{horaBR(atual)}</strong>
          <span>
            {aoVivo ? "agora" : "reprise"} · {ateAgora} {ateAgora === 1 ? "notícia" : "notícias"}
          </span>
        </div>
        <button
          className={aoVivo ? "selo-vivo ativo" : "selo-vivo"}
          onClick={() => {
            setTocando(false);
            onAte(null);
          }}
          aria-pressed={aoVivo}
        >
          <span className="pulso" aria-hidden /> Ao vivo
        </button>
      </div>

      <div className="reprise-trilha">
        <svg viewBox={`0 0 ${L} ${A}`} preserveAspectRatio="none" aria-hidden>
          {caixas.map((c, i) => {
            const bx = M.l + i * w + 1;
            const bw = Math.max(1, w - 2);
            const passou = c.ini < atual;
            return (
              <g key={c.ini}>
                {c.n > 0 && <rect x={bx} y={y(c.n)} width={bw} height={base - y(c.n)} rx={2} className={passou ? "barra" : "barra futura"} />}
                {new Date(c.ini).getUTCMinutes() === 0 && (
                  <text x={bx} y={A - 6} className="eixo">
                    {horaBR(c.ini)}
                  </text>
                )}
              </g>
            );
          })}
          <line x1={M.l} x2={L - M.r} y1={base} y2={base} className="base" />
          <line x1={x(atual)} x2={x(atual)} y1={M.t - 4} y2={base} className="cabeca" />
        </svg>
        <span className="cabeca-ponto" style={{ left: `${pct}%` }} aria-hidden />
        <input
          type="range"
          className="reprise-range"
          min={t0}
          max={t1}
          step={60_000}
          value={atual}
          aria-label="Linha do tempo da cobertura"
          aria-valuetext={`${horaBR(atual)}, ${ateAgora} notícias até aqui`}
          onChange={(e) => {
            setTocando(false);
            const v = Number(e.target.value);
            onAte(v >= t1 - 60_000 ? null : v);
          }}
        />
      </div>
      <p className="reprise-legenda">Notícias novas a cada 15 min (hora de Brasília). Arraste ou dê play para rever a noite.</p>
    </div>
  );
}
