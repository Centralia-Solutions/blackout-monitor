"use client";

import { useEffect, useState } from "react";
import type { Personagem } from "@/lib/chat/personagens";
import { Avatar } from "./Avatar";

const BATIDA = 60_000; // cada aba avisa o PocketBase a cada 1 min, direto do navegador (sem passar pela Vercel)
const JANELA = 150_000; // conta quem deu sinal nos últimos 2,5 min (aguenta uma batida perdida)
// Todos os aparelhos contam a cada 15 s, com o corte da janela arredondado a 15 s e medido no relógio do
// servidor: quem olha no mesmo intervalo vê o mesmo número, mesmo com o relógio do aparelho errado.
const PASSO = 15_000;
const NA_PILHA = 5;
const LIDOS = 100; // registros lidos por contagem, para descontar o mesmo personagem repetido

export type Presenca = { total: number; recentes: Personagem[] };

const dataPB = (d: Date) => d.toISOString().replace("T", " ");

// O id do registro fica no navegador, não só na aba: recarregar a página ou abrir outra aba reaproveita o
// mesmo registro, e a pessoa conta uma vez só (antes cada carregamento criava um registro novo, que seguia
// contando por até 2,5 min ao lado do antigo).
const GUARDA = "blackout-presenca";
type Guardado = { id: string; nome: string; avatar: string };

function lerGuardado(eu: Personagem): string | null {
  try {
    const g = JSON.parse(localStorage.getItem(GUARDA) ?? "null") as Guardado | null;
    return g && g.nome === eu.nome && g.avatar === eu.avatar && typeof g.id === "string" ? g.id : null;
  } catch {
    return null; // modo privado ou armazenamento bloqueado: segue só com o id da aba
  }
}

function guardar(eu: Personagem, id: string | null) {
  try {
    if (id) localStorage.setItem(GUARDA, JSON.stringify({ id, nome: eu.nome, avatar: eu.avatar } satisfies Guardado));
    else localStorage.removeItem(GUARDA);
  } catch {}
}

/**
 * Quem está com a página aberta agora, como os avatares no topo do Google Sheets.
 * Cada aba visível cria um registro com o personagem sorteado (nada de IP ou dado pessoal) e o renova a cada
 * minuto; aba escondida para de renovar e sai da contagem. Sem a coleção `presencas`, devolve null e nada aparece.
 */
export function usePresenca(urlPb: string | null, eu: Personagem | null): Presenca | null {
  const [presenca, setPresenca] = useState<Presenca | null>(null);

  useEffect(() => {
    if (!urlPb || !eu) return;
    const base = `${urlPb}/api/collections/presencas/records`;
    const corpo = JSON.stringify({ nome: eu.nome, avatar: eu.avatar });
    const cabecalho = { "content-type": "application/json" };
    let id: string | null = lerGuardado(eu);
    let vivo = true;
    let desligado = false;
    let desvio = 0; // ms: relógio do servidor menos o do aparelho, medido no `updated` que o PocketBase devolve

    function acertarRelogio(updated: unknown) {
      const t = typeof updated === "string" ? Date.parse(updated.replace(" ", "T")) : NaN;
      if (!Number.isNaN(t)) desvio = t - Date.now();
    }

    async function contar() {
      const corte = Math.floor((Date.now() + desvio - JANELA) / PASSO) * PASSO;
      const filtro = encodeURIComponent(`updated >= "${dataPB(new Date(corte))}"`);
      const r = await fetch(`${base}?perPage=${LIDOS}&sort=-updated&fields=id,nome,avatar&filter=${filtro}`);
      if (!r.ok) throw new Error(String(r.status));
      const d = (await r.json()) as { totalItems: number; items: { id: string; nome: string; avatar: string }[] };
      // eu primeiro na pilha, como no Sheets
      // Sem repetir rosto: registros antigos do mesmo personagem (de antes desta versão) não duplicam a pilha.
      const vistos = new Set([`${eu!.nome}|${eu!.avatar}`]);
      const outros: Personagem[] = [];
      for (const { nome, avatar } of d.items) {
        const chave = `${nome}|${avatar}`;
        if (vistos.has(chave)) continue;
        vistos.add(chave);
        outros.push({ nome, avatar });
      }
      // Total em pessoas, não em registros: tira as repetições vistas entre os registros lidos.
      const repetidos = d.items.length - new Set(d.items.map((x) => `${x.nome}|${x.avatar}`)).size;
      if (vivo) setPresenca({ total: Math.max(1, d.totalItems - repetidos), recentes: [eu!, ...outros].slice(0, NA_PILHA) });
    }

    async function batida() {
      if (desligado || document.visibilityState !== "visible") return;
      try {
        // Outra aba pode ter criado o registro do navegador depois desta: passa a usar o mesmo.
        id = lerGuardado(eu!) ?? id;
        let r = id ? await fetch(`${base}/${id}`, { method: "PATCH", headers: cabecalho, body: corpo }) : null;
        if (r?.ok) acertarRelogio(((await r.json()) as { updated?: string }).updated);
        if (!r || r.status === 404) {
          if (r) guardar(eu!, null); // a faxina apagou o registro guardado
          r = await fetch(base, { method: "POST", headers: cabecalho, body: corpo });
          if (r.ok) {
            const novo = (await r.json()) as { id: string; updated?: string };
            id = novo.id;
            guardar(eu!, id);
            acertarRelogio(novo.updated);
          }
        }
        if (r.status === 404 || r.status === 403) {
          desligado = true; // coleção ainda não criada ou regras fechadas: o recurso some sem incomodar
          if (vivo) setPresenca(null);
          return;
        }
        await contar();
      } catch {
        /* rede instável: tenta na próxima batida */
      }
    }

    batida();
    const t = setInterval(batida, BATIDA);
    // Entre uma batida e outra, só recontar (leitura barata), para os aparelhos não ficarem com números diferentes.
    const c = setInterval(() => {
      if (!desligado && document.visibilityState === "visible") contar().catch(() => {});
    }, PASSO);
    const aoVoltar = () => document.visibilityState === "visible" && batida();
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      vivo = false;
      clearInterval(t);
      clearInterval(c);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [urlPb, eu]);

  return presenca;
}

/** Pilha de avatares + total, no estilo do Google Sheets. */
export function PilhaPresenca({ presenca, compacta = false }: { presenca: Presenca; compacta?: boolean }) {
  const { total, recentes } = presenca;
  const extra = total - recentes.length;
  const frase = total === 1 ? "só você por aqui agora" : `${total} pessoas acompanhando agora`;
  return (
    <div className={compacta ? "presenca compacta" : "presenca"} title={recentes.map((p) => p.nome).join(", ") + (extra > 0 ? ` e mais ${extra}` : "")}>
      <span className="presenca-pilha" aria-hidden>
        {recentes.map((p, i) => (
          <span key={`${p.nome}-${i}`} className="presenca-item" style={{ zIndex: NA_PILHA - i }}>
            <Avatar nome={p.nome} avatar={p.avatar} tamanho={compacta ? 24 : 28} />
          </span>
        ))}
        {extra > 0 && <span className="presenca-mais mono">+{extra > 999 ? "999" : extra}</span>}
      </span>
      <span className="presenca-texto">
        {compacta ? (
          <>
            <b className="mono">{total}</b> agora
          </>
        ) : (
          frase
        )}
      </span>
    </div>
  );
}
