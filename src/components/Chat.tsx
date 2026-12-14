"use client";

import PocketBase, { type RecordModel } from "pocketbase";
import { useEffect, useRef, useState } from "react";
import { LIMITE_CARACTERES } from "@/lib/chat/moderacao";
import { AVATARES_PRONTOS, type Personagem, corDoAvatar, iniciais } from "@/lib/chat/personagens";
import { horaBR } from "@/lib/formato";

type Msg = { id: string; autor: string; avatar: string; texto: string; created: string };
type Conexao = "conectando" | "ao vivo" | "reconectando" | "desligado";
const MAX_NA_TELA = 150;

const paraMsg = (r: RecordModel): Msg => ({ id: r.id, autor: r.autor, avatar: r.avatar, texto: r.texto, created: r.created });

export function Avatar({ nome, avatar, tamanho = 36 }: { nome: string; avatar: string; tamanho?: number }) {
  return AVATARES_PRONTOS ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="avatar" src={`/avatares/avatar-${avatar}.png`} alt="" width={tamanho} height={tamanho} />
  ) : (
    <span className="avatar" style={{ width: tamanho, height: tamanho, background: corDoAvatar(avatar), fontSize: tamanho * 0.38 }} aria-hidden>
      {iniciais(nome)}
    </span>
  );
}

/** Pessoas diferentes que escreveram nos últimos 10 min: o "acompanhando agora" honesto, sem rastrear ninguém. */
function ativos(msgs: Msg[], agora: number) {
  const limite = agora - 10 * 60 * 1000;
  return new Set(msgs.filter((m) => +new Date(m.created.replace(" ", "T")) >= limite).map((m) => m.autor)).size;
}

export function Chat({ onAtivos }: { onAtivos?: (n: number) => void }) {
  const [eu, setEu] = useState<Personagem | null>(null);
  const [urlPb, setUrlPb] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [conexao, setConexao] = useState<Conexao>("conectando");
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [denunciadas, setDenunciadas] = useState<Set<string>>(new Set());
  const lista = useRef<HTMLOListElement>(null);
  const colado = useRef(true); // só rola sozinho se a pessoa estiver no fim da conversa

  useEffect(() => {
    fetch("/api/chat/eu")
      .then((r) => (r.ok ? (r.json() as Promise<Personagem & { pb: string }>) : Promise.reject(r.status)))
      .then(({ pb, ...p }) => {
        setEu(p);
        setUrlPb(pb);
      })
      .catch(() => setConexao("desligado"));
  }, []);

  useEffect(() => {
    if (!urlPb) return;
    const cliente = new PocketBase(urlPb);
    cliente.autoCancellation(false);
    let vivo = true;
    const col = cliente.collection("mensagens");

    const carregar = () =>
      col
        .getList(1, 60, { sort: "-created" })
        .then((r) => vivo && setMsgs(r.items.map(paraMsg).reverse()))
        .catch(() => vivo && setConexao("reconectando"));

    carregar();
    col
      .subscribe("*", (e) => {
        if (!vivo) return;
        if (e.action === "create") setMsgs((m) => (m.some((x) => x.id === e.record.id) ? m : [...m, paraMsg(e.record)].slice(-MAX_NA_TELA)));
        if (e.action === "delete") setMsgs((m) => m.filter((x) => x.id !== e.record.id));
      })
      .then(() => vivo && setConexao("ao vivo"))
      .catch(() => vivo && setConexao("reconectando"));
    // Ao reconectar (rede caiu, aba dormiu), recarrega o que perdeu.
    cliente.realtime.onDisconnect = () => vivo && setConexao("reconectando");
    const aoVoltar = () => document.visibilityState === "visible" && carregar().then(() => vivo && setConexao("ao vivo"));
    document.addEventListener("visibilitychange", aoVoltar);

    return () => {
      vivo = false;
      document.removeEventListener("visibilitychange", aoVoltar);
      col.unsubscribe("*").catch(() => {});
    };
  }, [urlPb]);

  useEffect(() => {
    if (!onAtivos) return;
    const contar = () => onAtivos(ativos(msgs, Date.now()));
    contar();
    const t = setInterval(contar, 30_000);
    return () => clearInterval(t);
  }, [msgs, onAtivos]);

  useEffect(() => {
    const el = lista.current;
    if (el && colado.current) el.scrollTop = el.scrollHeight;
  }, [msgs]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!texto.trim() || enviando) return;
    setEnviando(true);
    setAviso(null);
    try {
      const r = await fetch("/api/chat/mensagens", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ texto }) });
      if (r.ok) {
        setTexto("");
        colado.current = true;
      } else setAviso(((await r.json().catch(() => null)) as { motivo?: string } | null)?.motivo ?? "Não foi possível enviar.");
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

  return (
    <section className="cartao chat" id="chat" aria-labelledby="t-chat">
      <div className="cartao-topo chat-topo">
        <div>
          <h2 id="t-chat">Chat ao vivo</h2>
          <p>Comente a queda com quem está acompanhando.</p>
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
        }}
      >
        {msgs.length === 0 && <li className="chat-vazio">{conexao === "desligado" ? "Chat indisponível." : "Ninguém falou ainda. Seja o primeiro!"}</li>}
        {msgs.map((m) => (
          <li key={m.id} className={eu && m.autor === eu.nome ? "msg minha" : "msg"}>
            <Avatar nome={m.autor} avatar={m.avatar} />
            <div className="msg-corpo">
              <div className="msg-meta">
                <strong>{m.autor}</strong>
                <span className="mono">{horaBR(m.created.replace(" ", "T"))}</span>
                {!(eu && m.autor === eu.nome) && (
                  <button
                    className="denunciar"
                    onClick={() => denunciar(m.id)}
                    disabled={denunciadas.has(m.id)}
                    title="Denunciar mensagem"
                    aria-label={`Denunciar mensagem de ${m.autor}`}
                  >
                    {denunciadas.has(m.id) ? "denunciada" : "denunciar"}
                  </button>
                )}
              </div>
              <p>{m.texto}</p>
            </div>
          </li>
        ))}
      </ol>

      <form className="chat-form" onSubmit={enviar}>
        <div className="chat-eu">
          {eu ? (
            <>
              <Avatar nome={eu.nome} avatar={eu.avatar} tamanho={24} />
              <span>
                Você é <strong>{eu.nome}</strong>
              </span>
            </>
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
            placeholder="Escreva uma mensagem"
            aria-label="Mensagem"
            disabled={!eu || conexao === "desligado"}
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
