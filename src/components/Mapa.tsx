"use client";

import { geoNaturalEarth1, geoPath } from "d3-geo";
import { useState } from "react";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import mundo from "world-atlas/countries-110m.json";
import { nomePais, numericoParaIso2 } from "@/lib/formato";
import { FAIXAS, RAMPA, SEM_DADO, corDe } from "./escala";

const L = 960;
const A = 470;

type Pais = { iso: string | null; nome: string; d: string };

function montarPaises(): Pais[] {
  const topo = mundo as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
  const fc = feature(topo, topo.objects.countries);
  const semAntartida = { ...fc, features: fc.features.filter((f) => f.id !== "010") };
  const proj = geoNaturalEarth1().fitExtent([[4, 4], [L - 4, A - 4]], semAntartida);
  const path = geoPath(proj);
  return semAntartida.features.map((f) => {
    const iso = f.id ? numericoParaIso2(String(f.id)) : null;
    return { iso, nome: iso ? nomePais(iso) : (f.properties?.name ?? ""), d: path(f) ?? "" };
  });
}

// Calculado uma vez por carregamento: as fronteiras não mudam.
const paises = montarPaises();

export function Mapa({
  porPais,
  selecionado,
  onSelecionar,
}: {
  porPais: Record<string, number>;
  selecionado: string | null;
  onSelecionar: (iso: string | null) => void;
}) {
  const [dica, setDica] = useState<{ x: number; y: number; nome: string; n: number } | null>(null);

  return (
    <div className="mapa" onMouseLeave={() => setDica(null)}>
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label="Mapa: quantas notícias sobre a queda cada país publicou">
        {paises.map((p, i) => {
          const n = p.iso ? (porPais[p.iso] ?? 0) : 0;
          const ativo = !!p.iso && p.iso === selecionado;
          return (
            <path
              key={p.iso ?? `x${i}`}
              d={p.d}
              fill={corDe(n)}
              stroke={ativo ? "#F5F8FF" : "#071324"}
              strokeWidth={ativo ? 1.6 : 0.6}
              className={n ? "pais com-dado" : "pais"}
              onMouseMove={(e) => {
                const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                setDica({ x: e.clientX - r.left, y: e.clientY - r.top, nome: p.nome, n });
              }}
              onClick={() => p.iso && n && onSelecionar(ativo ? null : p.iso)}
            />
          );
        })}
      </svg>
      {dica && (
        <div className="dica" style={{ left: dica.x, top: dica.y }}>
          <strong>{dica.nome}</strong>
          <span>{dica.n ? `${dica.n} ${dica.n === 1 ? "notícia" : "notícias"} de veículos locais` : "nenhuma notícia encontrada"}</span>
        </div>
      )}
      <div className="legenda-mapa" aria-label="Legenda do mapa">
        <span className="legenda-titulo">Notícias por país do veículo</span>
        <span className="faixa">
          <i style={{ background: SEM_DADO }} />0
        </span>
        {FAIXAS.map((f, i) => (
          <span className="faixa" key={f.rotulo}>
            <i style={{ background: RAMPA[i] }} />
            {f.rotulo}
          </span>
        ))}
      </div>
    </div>
  );
}
