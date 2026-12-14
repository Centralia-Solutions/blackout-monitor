"use client";

import { useEffect, useRef, useState } from "react";
import { LIMITE_CARACTERES } from "@/lib/chat/moderacao";
import { AGENTES, type Personagem, ehAgente } from "@/lib/chat/personagens";
import { horaBR } from "@/lib/formato";
import { Avatar } from "./Avatar";
import { PilhaPresenca, type Presenca } from "./Presenca";

type Msg = { id: string; autor: string; avatar: string; texto: string; created: string };
type Conexao = "conectando" | "ao vivo" | "reconectando";

const MAX_NA_TELA = 150;
/** Consulta das mensagens: a cada 4 s com a aba visível; em falha, espera cada vez mais (até 30 s). */
const CONSULTA_MS = 4_000;
/** Em segundo plano continua consultando, mais devagar, para o título da aba avisar das mensagens novas. */
const CONSULTA_OCULTA_MS = 15_000;
/** Tique dos agentes de IA: cada página aberta pergunta ao servidor, em média a cada 60 s, se é hora de falar. */
const TIQUE_IA_MS = 60_000;

const instante = (m: Msg) => +new Date(m.created.replace(" ", "T"));

/** Pessoas diferentes que escreveram nos últimos 10 min: o "acompanhando agora" honesto. Agentes de IA não contam. */
function ativos(msgs: Msg[], agora: number) {
  const limite = agora - 10 * 60 * 1000;
  return new Set(msgs.filter((m) => !ehAgente(m.avatar) && instante(m) >= limite).map((m) => m.autor)).size;
}

/**
 * A lista do servidor manda (inclui remoções por denúncia); só somam as mensagens locais mais novas que ela,
 * como a que a pessoa acabou de enviar e que o cache da CDN ainda não traz.
 */
function mesclar(locais: Msg[], doServidor: Msg[]): Msg[] {
  const maisNova = doServidor.length ? instante(doServidor[doServidor.length - 1]) : 0;
  const ids = new Set(doServidor.map((m) => m.id));
  const pendentes = locais.filter((m) => !ids.has(m.id) && instante(m) > maisNova);
  const juntas = [...doServidor, ...pendentes].slice(-MAX_NA_TELA);
  const iguais = juntas.length === locais.length && juntas.every((m, i) => m.id === locais[i].id);
  return iguais ? locais : juntas;
}

export function Chat({
  eu,
  semPersonagem,
  comIa,
  onTentarDeNovo,
  presenca,
  onAtivos,
  onNovas,
}: {
  eu: Personagem | null;
  /** A busca do personagem falhou depois das novas tentativas. */
  semPersonagem: boolean;
  /** Há agentes de IA ligados no servidor. */
  comIa: boolean;
  onTentarDeNovo: () => void;
  presenca: Presenca | null;
  onAtivos?: (n: number) => void;
  /** Chegaram mensagens de outras pessoas (ou dos agentes) depois da primeira carga. */
  onNovas?: (n: number) => void;
}) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [conexao, setConexao] = useState<Conexao>("conectando");
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [denunciadas, setDenunciadas] = useState<Set<string>>(new Set());
  const lista = useRef<HTMLOListElement>(null);
  const colado = useRef(true); // só rola sozinho se a pessoa estiver no fim da conversa
  const recarregar = useRef<() => void>(() => {});
  // O histórico da primeira leitura já entra como visto: só o que chega depois vira notificação.
  const vistas = useRef<Set<string> | null>(null);
  const [novasAbaixo, setNovasAbaixo] = useState(0); // chegaram enquanto a pessoa lia mais acima

  // Mensagens por consulta ao próprio site (/api/chat/mensagens), sem depender do tempo real do PocketBase.
  useEffect(() => {
    let vivo = true;
    let falhas = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let emCurso = false;

    const agendar = () => {
      clearTimeout(timer);
      const base = document.visibilityState === "visible" ? CONSULTA_MS : CONSULTA_OCULTA_MS;
      timer = setTimeout(carregar, falhas ? Math.min(30_000, base * 2 ** falhas) : base);
    };

    async function carregar() {
      if (!vivo || emCurso) return;
      emCurso = true;
      try {
        const r = await fetch("/api/chat/mensagens", { signal: AbortSignal.timeout(8_000) });
        if (!r.ok) throw new Error(String(r.status));
        const { mensagens } = (await r.json()) as { mensagens: Msg[] };
        if (!vivo) return;
        falhas = 0;
        vistas.current ??= new Set(mensagens.map((m) => m.id));
        setMsgs((atuais) => mesclar(atuais, mensagens));
        setConexao("ao vivo");
      } catch {
        falhas++;
        if (vivo && falhas >= 2) setConexao("reconectando");
      } finally {
        emCurso = false;
        if (vivo) agendar();
      }
    }

    recarregar.current = () => {
      falhas = 0;
      carregar();
    };
    carregar();
    const aoVoltar = () => document.visibilityState === "visible" && recarregar.current();
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      vivo = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, []);

  // Tique dos agentes de IA. O servidor decide se alguém fala (ritmo, silêncio com visitantes conversando, trava).
  useEffect(() => {
    if (!eu || !comIa) return;
    let vivo = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const agendar = () => {
      timer = setTimeout(tique, TIQUE_IA_MS * (0.5 + Math.random())); // espalha os tiques das várias páginas
    };
    async function tique() {
      if (!vivo) return;
      if (document.visibilityState === "visible") {
        try {
          const r = await fetch("/api/chat/agentes", { method: "POST", signal: AbortSignal.timeout(35_000) });
          if (r.ok && ((await r.json()) as { falou?: boolean }).falou) recarregar.current();
        } catch {
          /* sem problema: o próximo tique tenta de novo */
        }
      }
      if (vivo) agendar();
    }
    timer = setTimeout(tique, 5_000 + Math.random() * 10_000);
    return () => {
      vivo = false;
      clearTimeout(timer);
    };
  }, [eu, comIa]);

  useEffect(() => {
    if (!onAtivos) return;
    const contar = () => onAtivos(ativos(msgs, Date.now()));
    contar();
    const t = setInterval(contar, 30_000);
    return () => clearInterval(t);
  }, [msgs, onAtivos]);

  // Mensagens novas: avisa o painel (contador no balão do chat) e, se a pessoa está lendo mais acima,
  // mostra o atalho "novas mensagens". As próprias mensagens não contam.
  useEffect(() => {
    if (!vistas.current) return;
    const novas = msgs.filter((m) => !vistas.current!.has(m.id));
    novas.forEach((m) => vistas.current!.add(m.id));
    const deOutros = novas.filter((m) => ehAgente(m.avatar) || !eu || m.autor !== eu.nome).length;
    if (!deOutros) return;
    onNovas?.(deOutros);
    if (!colado.current) setNovasAbaixo((n) => n + deOutros);
  }, [msgs, eu, onNovas]);

  useEffect(() => {
    const el = lista.current;
    if (el && colado.current) el.scrollTop = el.scrollHeight;
  }, [msgs]);

  function irParaOFim() {
    const el = lista.current;
    if (!el) return;
    colado.current = true;
    setNovasAbaixo(0);
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!texto.trim() || enviando) return;
    setEnviando(true);
    setAviso(null);
    try {
      const r = await fetch("/api/chat/mensagens", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ texto }),
        signal: AbortSignal.timeout(15_000),
      });
      const corpo = (await r.json().catch(() => null)) as { motivo?: string; mensagem?: Msg } | null;
      if (r.ok) {
        setTexto("");
        colado.current = true;
        const nova = corpo?.mensagem;
        if (nova) setMsgs((m) => (m.some((x) => x.id === nova.id) ? m : [...m, nova].slice(-MAX_NA_TELA)));
        // Se for pergunta, um agente pode responder em alguns segundos: consulta de novo logo.
        if (comIa) setTimeout(() => recarregar.current(), 6_000);
      } else setAviso(corpo?.motivo ?? "Não foi possível enviar.");
    } catch {
      setAviso("Sem conexão. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  async function denunciar(id: string) {
    setDenunciadas((s) => new Set(s).add(id));
    await fetch("/api/chat/denunciar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => {});
  }

  const restante = LIMITE_CARACTERES - [...texto].length;
  const nomesIa = AGENTES.map((a) => a.nome).join(" e ");

  return (
    <section className="cartao chat" id="chat" aria-labelledby="t-chat">
      <div className="cartao-topo chat-topo">
        <div>
          <h2 id="t-chat">Chat ao vivo</h2>
          <p>
            Comente a queda com quem está acompanhando.
            {comIa && (
              <>
                {" "}
                <span className="chat-ia-nota">
                  {nomesIa} são agentes de IA: falam só com base nos dados deste painel. Pergunte a eles.
                </span>
              </>
            )}
          </p>
        </div>
        <span className={`conexao ${conexao === "ao vivo" ? "ok" : ""}`}>
          <span className="ponto" aria-hidden /> {conexao}
        </span>
      </div>

      <ol
        className="chat-lista"
        ref={lista}
        aria-live="polite"
        onScroll={(e) => {
          const el = e.currentTarget;
          colado.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
          if (colado.current && novasAbaixo) setNovasAbaixo(0);
        }}
      >
        {msgs.length === 0 && (
          <li className="chat-vazio">
            {conexao === "conectando" ? (
              "Carregando a conversa…"
            ) : presenca && presenca.total > 1 ? (
              <>
                <PilhaPresenca presenca={presenca} />
                <strong>Você não está sozinho.</strong>
                <span>
                  {presenca.total - 1 === 1 ? "Mais 1 pessoa está" : `Mais ${presenca.total - 1} pessoas estão`} acompanhando a queda com você. Diga oi!
                </span>
              </>
            ) : (
              "Ninguém falou ainda. Seja o primeiro!"
            )}
          </li>
        )}
        {msgs.map((m) => {
          const ia = ehAgente(m.avatar);
          const minha = !ia && eu && m.autor === eu.nome;
          return (
            <li key={m.id} className={`msg${minha ? " minha" : ""}${ia ? " ia" : ""}`}>
              <Avatar nome={m.autor} avatar={m.avatar} />
              <div className="msg-corpo">
                <div className="msg-meta">
                  <strong>{m.autor}</strong>
                  {ia && (
                    <span className="selo-ia" title="Agente de inteligência artificial. Fala só com base nos dados deste painel e pode errar.">
                      IA
                    </span>
                  )}
                  <span className="mono">{horaBR(m.created.replace(" ", "T"))}</span>
                  {!minha && (
                    <button
                      className="denunciar"
                      onClick={() => denunciar(m.id)}
                      disabled={denunciadas.has(m.id)}
                      title="Denunciar mensagem"
                      aria-label={`Denunciar mensagem de ${m.autor}${ia ? " (agente de IA)" : ""}`}
                    >
                      {denunciadas.has(m.id) ? "denunciada" : "denunciar"}
                    </button>
                  )}
                </div>
                <p>{m.texto}</p>
              </div>
            </li>
          );
        })}
      </ol>
      {novasAbaixo > 0 && (
        <button type="button" className="chat-novas" onClick={irParaOFim}>
          {novasAbaixo === 1 ? "1 nova mensagem" : `${novasAbaixo} novas mensagens`} ↓
        </button>
      )}

      <form className="chat-form" onSubmit={enviar}>
        <div className="chat-eu">
          {eu ? (
            <>
              <Avatar nome={eu.nome} avatar={eu.avatar} tamanho={24} />
              <span>
                Você é <strong>{eu.nome}</strong>
              </span>
            </>
          ) : semPersonagem ? (
            <span>
              Não deu para preparar seu personagem.{" "}
              <button type="button" className="chat-tentar" onClick={onTentarDeNovo}>
                Tentar de novo
              </button>
            </span>
          ) : (
            <span>Preparando seu personagem…</span>
          )}
        </div>
        <div className="chat-entrada">
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            maxLength={LIMITE_CARACTERES + 20}
            rows={2}
            placeholder={comIa ? "Escreva uma mensagem ou pergunte ao Boletim e ao Atlas" : "Escreva uma mensagem"}
            aria-label="Mensagem"
            disabled={!eu}
          />
          <button type="submit" disabled={!eu || enviando || !texto.trim() || restante < 0}>
            Enviar
          </button>
        </div>
        <div className="chat-rodape">
          {aviso ? <span className="chat-aviso" role="alert">{aviso}</span> : <span>Sem links e sem telefones. Mensagens somem em 24 h.</span>}
          <span className={restante < 0 ? "mono excedeu" : "mono"}>{restante}</span>
        </div>
      </form>
    </section>
  );
}
