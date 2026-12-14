"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EVENTO, LINKS_AO_VIVO } from "@/lib/config";
import type { Artigo, Panorama } from "@/lib/fontes";
import { PLATAFORMAS, haQuanto, horaBR, nomeIdioma, nomePais } from "@/lib/formato";
import { Chat } from "./Chat";
import type { Personagem } from "@/lib/chat/personagens";
import { corDe } from "./escala";
import { Mapa } from "./Mapa";
import { PilhaPresenca, usePresenca } from "./Presenca";
import { Reprise } from "./Reprise";

const INTERVALO = 60_000; // o navegador pergunta a cada 1 min; o servidor renova as fontes a cada 5 min
const POR_PAGINA = 40;
/** Mesma largura do CSS em que o chat sai da coluna lateral e vira uma aba (globals.css). */
const TELA_COM_ABAS = "(max-width: 1100px)";
type Plat = (typeof PLATAFORMAS)[number]["id"];
type Aba = "vivo" | "noticias" | "chat" | "mais";

const ABAS: { id: Aba; nome: string; icone: string }[] = [
  { id: "vivo", nome: "Ao vivo", icone: "◉" },
  { id: "noticias", nome: "Notícias", icone: "☰" },
  { id: "chat", nome: "Chat", icone: "💬" },
  { id: "mais", nome: "Mais", icone: "⋯" },
];

// Cores das três plataformas no placar (tons próprios, sem logotipos).
const COR_PLAT: Record<string, string> = { whatsapp: "#3ccf8e", instagram: "#e86fb0", facebook: "#6fa8ff" };

const DICAS = [
  ["Proxy reverso na frente do site", "esconde o servidor, barra bots e segura picos"],
  ["Verificação em 2 etapas", "em todas as contas da empresa"],
  ["Backups automáticos", "fora do servidor, e testados"],
  ["Canais próprios", "site, e-mail e lista de contatos"],
  ["Monitoramento com alerta", "e um plano B para quando cair"],
];

export function Painel({ inicial }: { inicial: Panorama }) {
  const [p, setP] = useState(inicial);
  const [agora, setAgora] = useState<number | null>(null);
  const [erro, setErro] = useState(false);
  const [pais, setPais] = useState<string | null>(null);
  const [plat, setPlat] = useState<Plat | null>(null);
  const [busca, setBusca] = useState("");
  const [limite, setLimite] = useState(POR_PAGINA);
  const [ate, setAte] = useState<number | null>(null); // null = ao vivo; número = reprise até esse instante
  const [aba, setAba] = useState<Aba>("vivo");
  const [ativos, setAtivos] = useState<number | null>(null);
  // Personagem do visitante e endereço do PocketBase: uma busca só, para o chat e para a presença.
  const [eu, setEu] = useState<Personagem | null>(null);
  const [urlPb, setUrlPb] = useState<string | null>(null);
  const [semChat, setSemChat] = useState(false);
  const [comIa, setComIa] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    // Prazo por pedido e novas tentativas: uma função fria ou uma rede lenta não deixam mais o chat
    // parado em "Preparando seu personagem…".
    let vivo = true;
    (async () => {
      for (const espera of [0, 2_000, 5_000, 10_000]) {
        if (espera) await new Promise((ok) => setTimeout(ok, espera));
        if (!vivo) return;
        try {
          const r = await fetch("/api/chat/eu", { signal: AbortSignal.timeout(10_000), cache: "no-store" });
          if (r.status === 503) break; // chat sem configuração no servidor: tentar de novo não adianta
          if (!r.ok) continue;
          const { pb, ia, ...p } = (await r.json()) as Personagem & { pb: string; ia?: boolean };
          if (!vivo) return;
          setEu(p);
          setUrlPb(pb);
          setComIa(Boolean(ia));
          setSemChat(false);
          return;
        } catch {
          /* tempo esgotado ou sem rede: próxima tentativa */
        }
      }
      if (vivo) setSemChat(true);
    })();
    return () => {
      vivo = false;
    };
  }, [tentativa]);
  const presenca = usePresenca(urlPb, eu);
  const vistos = useRef(new Set(inicial.artigos.map((a) => a.id)));
  const [novos, setNovos] = useState<Set<string>>(new Set());

  useEffect(() => {
    const tic = () => setAgora(Date.now());
    const t0 = setTimeout(tic, 0);
    const relogio = setInterval(tic, 30_000);
    const busca = setInterval(async () => {
      try {
        const r = await fetch("/api/panorama", { cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        const dado = (await r.json()) as Panorama;
        const chegaram = dado.artigos.filter((a) => !vistos.current.has(a.id)).map((a) => a.id);
        chegaram.forEach((id) => vistos.current.add(id));
        if (chegaram.length) setNovos((s) => new Set([...s, ...chegaram]));
        setP(dado);
        setErro(false);
      } catch {
        setErro(true);
      }
    }, INTERVALO);
    return () => {
      clearTimeout(t0);
      clearInterval(relogio);
      clearInterval(busca);
    };
  }, []);

  // Na reprise, tudo (mapa, placar, feed, ranking) mostra só o que já tinha saído até o ponteiro.
  const visiveis = useMemo(() => (ate === null ? p.artigos : p.artigos.filter((a) => +new Date(a.publicadoEm) <= ate)), [p.artigos, ate]);
  const porPais = useMemo(() => {
    if (ate === null) return p.porPais;
    const c: Record<string, number> = {};
    for (const a of visiveis) if (a.paisVeiculo) c[a.paisVeiculo] = (c[a.paisVeiculo] ?? 0) + 1;
    return c;
  }, [ate, p.porPais, visiveis]);
  const internacional = ate === null ? p.internacional : visiveis.filter((a) => !a.paisVeiculo).length;

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const re = plat ? PLATAFORMAS.find((x) => x.id === plat)!.re : null;
    return visiveis.filter(
      (a) =>
        (!pais || (pais === "INT" ? !a.paisVeiculo : a.paisVeiculo === pais)) &&
        (!re || re.test(a.titulo)) &&
        (!q || a.titulo.toLowerCase().includes(q) || a.fonte.toLowerCase().includes(q)),
    );
  }, [visiveis, pais, plat, busca]);

  const placar = useMemo(
    () =>
      PLATAFORMAS.filter((x) => COR_PLAT[x.id]).map((x) => ({ ...x, n: visiveis.filter((a) => x.re.test(a.titulo)).length, cor: COR_PLAT[x.id] })),
    [visiveis],
  );
  const totalMencoes = placar.reduce((s, x) => s + x.n, 0) || 1;

  const ranking = useMemo(() => Object.entries(porPais).sort((a, b) => b[1] - a[1]), [porPais]);
  const idiomas = useMemo(() => new Set(visiveis.map((a) => a.idioma)).size, [visiveis]);
  const fontesOk = p.fontes.filter((f) => f.ok).length;
  const fontesGuardadas = p.fontes.filter((f) => f.guardado).length;
  const fim = agora ? new Date(Math.max(agora, +new Date(p.atualizadoEm))).toISOString() : p.atualizadoEm;
  const aoAtivos = useCallback((n: number) => setAtivos(n), []);

  // Mensagens não lidas: contam enquanto o chat não está à vista (outra aba no celular ou página em segundo
  // plano). Aparecem no balão do chat e no título da aba do navegador.
  const [naoLidas, setNaoLidas] = useState(0);
  // Abrir a aba do chat zera o contador (ajuste durante a renderização, sem efeito em cascata).
  const [abaAnterior, setAbaAnterior] = useState(aba);
  if (aba !== abaAnterior) {
    setAbaAnterior(aba);
    if (aba === "chat") setNaoLidas(0);
  }
  const abaAtual = useRef(aba);
  useEffect(() => {
    abaAtual.current = aba;
  }, [aba]);
  const chatAVista = useCallback(
    () => document.visibilityState === "visible" && (abaAtual.current === "chat" || !window.matchMedia(TELA_COM_ABAS).matches),
    [],
  );
  const aoNovas = useCallback((n: number) => !chatAVista() && setNaoLidas((x) => x + n), [chatAVista]);
  // Voltar para a página com o chat à vista também zera.
  useEffect(() => {
    const aoVoltar = () => chatAVista() && setNaoLidas(0);
    document.addEventListener("visibilitychange", aoVoltar);
    return () => document.removeEventListener("visibilitychange", aoVoltar);
  }, [chatAVista]);
  const tituloBase = useRef<string | null>(null);
  useEffect(() => {
    tituloBase.current ??= document.title.replace(/^\(\d+\+?\) /, "");
    document.title = naoLidas ? `(${naoLidas > 99 ? "99+" : naoLidas}) ${tituloBase.current}` : tituloBase.current;
  }, [naoLidas]);

  const filtroAtivo = pais || plat || busca;
  const limpar = () => {
    setPais(null);
    setPlat(null);
    setBusca("");
    setLimite(POR_PAGINA);
  };
  const escolherPais = (iso: string | null) => {
    setPais(iso);
    setLimite(POR_PAGINA);
  };

  return (
    <div className="app" data-aba={aba}>
      <div className="topo-fixo">
        <FaixaAvisos avisos={EVENTO.avisos} />
        <header className="barra">
          <Image src="/marca/centralia-logo-compacto-dark.svg" alt="Centralia" className="logo" width={131} height={34} priority unoptimized />
          <div className="barra-vivo">
            <span className="selo-ao-vivo">
              <span className="pulso" aria-hidden /> AO VIVO
            </span>
            <Cronometro desde={EVENTO.primeirosRelatos} />
          </div>
          <div className="barra-dir">
            {presenca && (
              <button
                className="presenca-botao"
                onClick={() => setAba("chat")}
                aria-label={`${presenca.total} ${presenca.total === 1 ? "pessoa" : "pessoas"} com a página aberta agora. Abrir o chat`}
              >
                <span className="so-desktop">
                  <PilhaPresenca presenca={presenca} />
                </span>
                <span className="so-celular">
                  <PilhaPresenca presenca={presenca} compacta />
                </span>
              </button>
            )}
            {!presenca && ativos !== null && ativos > 0 && (
              <button className="espectadores" onClick={() => setAba("chat")} title="Pessoas que escreveram no chat nos últimos 10 minutos">
                <span className="ponto-vivo" aria-hidden />
                <b className="mono">{ativos}</b> no chat agora
              </button>
            )}
            {erro && <span className="falha-rede">sem conexão, tentando de novo</span>}
            <Compartilhar />
          </div>
        </header>
      </div>

      <div className="corpo">
        <div className="palco-col">
          <section className="placar zona z-vivo" aria-label="Placar">
            <div className="placar-titulo">
              <h1>
                Blackout <span>{EVENTO.manchete}</span>
              </h1>
              <p className="placar-atualizado mono">
                {ate === null ? `atualizado ${agora ? haQuanto(p.atualizadoEm, agora) : `às ${horaBR(p.atualizadoEm)}`}` : `reprise · ${horaBR(ate)}`}
              </p>
              <dl className="placar-numeros">
                <div>
                  <dt>notícias</dt>
                  <dd className="mono">{visiveis.length}</dd>
                </div>
                <div>
                  <dt>países</dt>
                  <dd className="mono">{ranking.length}</dd>
                </div>
                <div>
                  <dt>idiomas</dt>
                  <dd className="mono">{idiomas}</dd>
                </div>
              </dl>
            </div>
            <div className="disputa" aria-label="Plataformas mais citadas nas manchetes">
              <div className="disputa-rotulos">
                {placar.map((x) => (
                  <button
                    key={x.id}
                    className={plat === x.id ? "disputa-item ativo" : "disputa-item"}
                    onClick={() => (setPlat(plat === x.id ? null : x.id), setAba("noticias"))}
                    title={`Ver só manchetes que citam ${x.nome}`}
                  >
                    <i style={{ background: x.cor }} aria-hidden />
                    <strong>{x.nome}</strong>
                    <span className="mono">{Math.round((x.n / totalMencoes) * 100)}%</span>
                  </button>
                ))}
              </div>
              <div className="disputa-barra" aria-hidden>
                {placar.map((x) => (
                  <i key={x.id} style={{ width: `${(x.n / totalMencoes) * 100}%`, background: x.cor }} />
                ))}
              </div>
              <p className="disputa-nota">Participação de cada app nas menções das manchetes</p>
            </div>
          </section>

          <section className="cartao palco zona z-vivo" aria-labelledby="t-mapa">
            <div className="cartao-topo palco-topo">
              <h2 id="t-mapa">Onde estão noticiando</h2>
              <p>País do veículo. Toque num país para ver as notícias dele.</p>
            </div>
            <Mapa porPais={porPais} selecionado={pais} onSelecionar={(iso) => (escolherPais(iso), iso && setAba("noticias"))} />
            <Reprise datas={p.artigos.map((a) => a.publicadoEm)} inicio={p.inicio} fim={fim} ate={ate} onAte={setAte} />
          </section>

          <div className="sub-grade">
            <section className="cartao zona z-noticias" aria-labelledby="t-feed">
              <div className="cartao-topo">
                <h2 id="t-feed">Últimas notícias</h2>
                <p>
                  {filtrados.length} de {visiveis.length}
                  {pais ? ` · ${pais === "INT" ? "veículos internacionais" : nomePais(pais)}` : ""}
                  {ate !== null ? ` · até ${horaBR(ate)}` : ""}
                </p>
              </div>
              <div className="filtros">
                <div className="chips" role="group" aria-label="Plataforma">
                  <button className={!plat ? "chip ativo" : "chip"} onClick={() => setPlat(null)}>
                    Todas
                  </button>
                  {PLATAFORMAS.map((x) => (
                    <button key={x.id} className={plat === x.id ? "chip ativo" : "chip"} onClick={() => setPlat(plat === x.id ? null : x.id)}>
                      {x.nome}
                    </button>
                  ))}
                </div>
                <input className="busca" type="search" placeholder="Buscar no título ou veículo" value={busca} onChange={(e) => setBusca(e.target.value)} />
                {filtroAtivo && (
                  <button className="limpar" onClick={limpar}>
                    Limpar filtros
                  </button>
                )}
              </div>
              <ol className="feed">
                {filtrados.slice(0, limite).map((a) => (
                  <Item key={a.id} a={a} agora={agora} nova={novos.has(a.id)} />
                ))}
              </ol>
              {filtrados.length === 0 && <p className="vazio">Nenhuma notícia com esses filtros.</p>}
              {filtrados.length > limite && (
                <button className="mais" onClick={() => setLimite((l) => l + POR_PAGINA)}>
                  Mostrar mais {Math.min(POR_PAGINA, filtrados.length - limite)}
                </button>
              )}
            </section>

            <div className="lateral zona z-mais">
              <section className="cartao">
                <div className="cartao-topo">
                  <h2>Países que mais noticiaram</h2>
                </div>
                <ol className="ranking">
                  {ranking.map(([iso, n]) => (
                    <li key={iso}>
                      <button className={pais === iso ? "ativo" : ""} onClick={() => (escolherPais(pais === iso ? null : iso), setAba("noticias"))}>
                        <span className="sigla mono">{iso}</span>
                        <span className="nome">{nomePais(iso)}</span>
                        <span className="trilho" aria-hidden>
                          <i style={{ width: `${(n / ranking[0][1]) * 100}%`, background: corDe(n) }} />
                        </span>
                        <span className="mono qtd">{n}</span>
                      </button>
                    </li>
                  ))}
                  {internacional > 0 && (
                    <li>
                      <button className={pais === "INT" ? "ativo" : ""} onClick={() => (escolherPais(pais === "INT" ? null : "INT"), setAba("noticias"))}>
                        <span className="sigla mono">—</span>
                        <span className="nome">Internacionais / sem país</span>
                        <span className="trilho" aria-hidden />
                        <span className="mono qtd">{internacional}</span>
                      </button>
                    </li>
                  )}
                </ol>
              </section>

              <section className="cartao">
                <div className="cartao-topo">
                  <h2>Acompanhe na fonte</h2>
                  <p>Relatos de usuários e status oficial, em tempo real.</p>
                </div>
                <ul className="links">
                  {LINKS_AO_VIVO.map((l) => (
                    <li key={l.url}>
                      <a href={l.url} target="_blank" rel="noopener noreferrer">
                        <strong>{l.nome}</strong>
                        <span>{l.detalhe}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="cartao destaque">
                <div className="cartao-topo">
                  <h2>E se fosse o seu site?</h2>
                  <p>5 cuidados para a sua empresa continuar no ar.</p>
                </div>
                <ol className="dicas">
                  {DICAS.map(([t, d]) => (
                    <li key={t}>
                      <strong>{t}</strong>
                      <span>{d}</span>
                    </li>
                  ))}
                </ol>
                <p className="alerta-golpe">
                  Cuidado com golpes: nenhuma plataforma pede seu código por SMS nem manda link para &ldquo;reativar&rdquo; o app.
                </p>
                {EVENTO.site && (
                  <a className="botao" href={EVENTO.site} target="_blank" rel="noopener noreferrer">
                    Fale com a Central IA Solutions
                  </a>
                )}
              </section>
            </div>
          </div>

          <footer className="rodape zona z-mais">
            <p>
              Fontes: Google Notícias ({p.fontes.filter((f) => f.nome.startsWith("Google")).length} edições de países) e GDELT Project. {fontesOk} de{" "}
              {p.fontes.length} fontes responderam na última atualização
              {fontesGuardadas > 0 ? `; ${fontesGuardadas} ${fontesGuardadas === 1 ? "entrou" : "entraram"} com o último resultado recebido` : ""}. Notícias publicadas desde {horaBR(p.inicio)} de 14/12 (Brasília); manchetes
              repetidas em vários países contam uma vez.
            </p>
            <p>Feito por Central IA Solutions.</p>
          </footer>
        </div>

        <aside className="chat-col zona z-chat">
          <Chat
            eu={eu}
            semPersonagem={semChat}
            comIa={comIa}
            onTentarDeNovo={() => {
              setSemChat(false);
              setTentativa((n) => n + 1);
            }}
            presenca={presenca}
            onAtivos={aoAtivos}
            onNovas={aoNovas}
          />
        </aside>
      </div>

      <nav className="abas" aria-label="Seções">
        {ABAS.map((a) => (
          <button key={a.id} className={aba === a.id ? "aba ativa" : "aba"} onClick={() => (setAba(a.id), window.scrollTo({ top: 0 }))} aria-current={aba === a.id}>
            <span className="aba-icone" aria-hidden>
              {a.icone}
            </span>
            {a.nome}
            {a.id === "chat" && naoLidas > 0 ? (
              <span className="aba-badge aba-badge-nova mono" aria-label={`${naoLidas} ${naoLidas === 1 ? "mensagem nova" : "mensagens novas"}`}>
                {naoLidas > 99 ? "99+" : naoLidas}
              </span>
            ) : a.id === "chat" && ativos ? (
              <span className="aba-badge mono" title="Pessoas que escreveram no chat nos últimos 10 minutos">
                {ativos}
              </span>
            ) : null}
          </button>
        ))}
      </nav>
    </div>
  );
}

/** Faixa fina no topo, como as de cupom em loja: uma frase por vez, trocando a cada 5 s (parada se o sistema pede menos movimento). */
function FaixaAvisos({ avisos }: { avisos: readonly string[] }) {
  const [i, setI] = useState(0);
  const [pausa, setPausa] = useState(false);
  useEffect(() => {
    if (pausa || avisos.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((v) => (v + 1) % avisos.length), 5000);
    return () => clearInterval(t);
  }, [pausa, avisos.length]);
  return (
    <div className="faixa-avisos" onMouseEnter={() => setPausa(true)} onMouseLeave={() => setPausa(false)}>
      <span className="faixa-rotulo">Causa não divulgada</span>
      <p key={i} className="faixa-texto" aria-hidden>
        {avisos[i]}
      </p>
      {avisos.length > 1 && (
        <button className="faixa-prox" onClick={() => setI((v) => (v + 1) % avisos.length)} aria-label="Próximo aviso" aria-hidden tabIndex={-1}>
          {i + 1}/{avisos.length} ›
        </button>
      )}
      {/* leitores de tela recebem todos os avisos de uma vez, sem a troca automática */}
      <p className="so-leitor">Avisos: {avisos.join(" ")}</p>
    </div>
  );
}

/** Cronômetro da transmissão: conta desde os primeiros relatos, de segundo em segundo. */
function Cronometro({ desde }: { desde: string }) {
  const [agora, setAgora] = useState<number | null>(null);
  useEffect(() => {
    const tic = () => setAgora(Date.now());
    const t0 = setTimeout(tic, 0);
    const t = setInterval(tic, 1000);
    return () => (clearTimeout(t0), clearInterval(t));
  }, []);
  if (agora === null) return <span className="cronometro mono">--:--:--</span>;
  const s = Math.max(0, Math.floor((agora - +new Date(desde)) / 1000));
  const hms = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((v) => String(v).padStart(2, "0")).join(":");
  return (
    <span className="cronometro" title={`Tempo desde os primeiros relatos de falha (${horaBR(desde)} de Brasília)`}>
      <b className="mono">{hms}</b> <span>desde os primeiros relatos</span>
    </span>
  );
}

/** Botão de compartilhar: menu nativo do celular; no computador, abre o WhatsApp com a mensagem pronta. */
function Compartilhar() {
  const [copiado, setCopiado] = useState(false);
  async function compartilhar() {
    const url = `${location.origin}/?utm_source=compartilhar&utm_medium=botao`;
    const texto = "🔴 Blackout ao vivo: acompanhe a queda do WhatsApp, Instagram e Facebook pelo mundo";
    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, text: texto, url });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    const janela = window.open(`https://wa.me/?text=${encodeURIComponent(`${texto}\n${url}`)}`, "_blank", "noopener");
    if (!janela) {
      await navigator.clipboard?.writeText(url).catch(() => {});
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    }
  }
  return (
    <button className="compartilhar" onClick={compartilhar}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
        <path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>{copiado ? "Link copiado" : "Compartilhar"}</span>
    </button>
  );
}

function Item({ a, agora, nova }: { a: Artigo; agora: number | null; nova: boolean }) {
  return (
    <li className={nova ? "item nova" : "item"}>
      <div className="item-meta">
        <span className="mono hora">{horaBR(a.publicadoEm)}</span>
        {agora && <span className="rel">{haQuanto(a.publicadoEm, agora)}</span>}
        {nova && <span className="selo-nova">nova</span>}
      </div>
      <a href={a.link} target="_blank" rel="noopener noreferrer" className="item-titulo" lang={a.idioma}>
        {a.titulo}
      </a>
      <div className="item-fonte">
        <span>{a.fonte || a.site}</span>
        <span className="sep">·</span>
        <span>{a.paisVeiculo ? nomePais(a.paisVeiculo) : "Internacional"}</span>
        <span className="sep">·</span>
        <span>{nomeIdioma(a.idioma)}</span>
      </div>
    </li>
  );
}
