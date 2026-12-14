"use client";

import { useEffect, useState } from "react";
import type { Personagem } from "@/lib/chat/personagens";
import { Avatar } from "./Avatar";

const BATIDA = 60_000; // cada aba avisa o PocketBase a cada 1 min, direto do navegador (sem passar pela Vercel)
const JANELA = 150_000; // conta quem deu sinal nos últimos 2,5 min (aguenta uma batida perdida)
const NA_PILHA = 5;

export type Presenca = { total: number; recentes: Personagem[] };

const dataPB = (d: Date) => d.toISOString().replace("T", " ");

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
    let id: string | null = null;
    let vivo = true;
    let desligado = false;

    async function contar() {
      const filtro = encodeURIComponent(`updated >= "${dataPB(new Date(Date.now() - JANELA))}"`);
      const r = await fetch(`${base}?perPage=${NA_PILHA + 1}&sort=-updated&fields=id,nome,avatar&filter=${filtro}`);
      if (!r.ok) throw new Error(String(r.status));
      const d = (await r.json()) as { totalItems: number; items: { id: string; nome: string; avatar: string }[] };
      // eu primeiro na pilha, como no Sheets
      const outros = d.items.filter((x) => x.id !== id).map(({ nome, avatar }) => ({ nome, avatar }));
      if (vivo) setPresenca({ total: Math.max(1, d.totalItems), recentes: [eu!, ...outros].slice(0, NA_PILHA) });
    }

    async function batida() {
      if (desligado || document.visibilityState !== "visible") return;
      try {
        let r = id ? await fetch(`${base}/${id}`, { method: "PATCH", headers: cabecalho, body: corpo }) : null;
        if (!r || r.status === 404) {
          r = await fetch(base, { method: "POST", headers: cabecalho, body: corpo });
          if (r.ok) id = ((await r.json()) as { id: string }).id;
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
    const aoVoltar = () => document.visibilityState === "visible" && batida();
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      vivo = false;
      clearInterval(t);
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
