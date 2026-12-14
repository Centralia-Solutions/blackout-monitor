"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { EVENTO, LINKS_AO_VIVO } from "@/lib/config";
import type { Artigo, Panorama } from "@/lib/fontes";
import { PLATAFORMAS, haQuanto, horaBR, nomeIdioma, nomePais } from "@/lib/formato";
import { Chat } from "./Chat";
import { corDe } from "./escala";
import { Linha } from "./Linha";
import { Mapa } from "./Mapa";

const INTERVALO = 60_000; // o navegador pergunta a cada 1 min; o servidor renova as fontes a cada 5 min
const POR_PAGINA = 40;
type Plat = (typeof PLATAFORMAS)[number]["id"];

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

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const re = plat ? PLATAFORMAS.find((x) => x.id === plat)!.re : null;
    return p.artigos.filter(
      (a) =>
        (!pais || (pais === "INT" ? !a.paisVeiculo : a.paisVeiculo === pais)) &&
        (!re || re.test(a.titulo)) &&
        (!q || a.titulo.toLowerCase().includes(q) || a.fonte.toLowerCase().includes(q)),
    );
  }, [p.artigos, pais, plat, busca]);

  const ranking = useMemo(() => Object.entries(p.porPais).sort((a, b) => b[1] - a[1]), [p.porPais]);
  const idiomas = useMemo(() => new Set(p.artigos.map((a) => a.idioma)).size, [p.artigos]);
  const primeira = p.artigos.at(-1);
  const fontesOk = p.fontes.filter((f) => f.ok).length;
  const fim = agora ? new Date(Math.max(agora, +new Date(p.atualizadoEm))).toISOString() : p.atualizadoEm;

  const filtroAtivo = pais || plat || busca;
  const limpar = () => {
    setPais(null);
    setPlat(null);
    setBusca("");
    setLimite(POR_PAGINA);
  };

  return (
    <div className="pagina">
      <header className="topo">
        <Image src="/marca/centralia-logo-compacto-dark.svg" alt="Centralia" className="logo" width={131} height={34} priority unoptimized />
        <div className="ao-vivo" title="O painel busca notícias novas sozinho">
          <span className="pulso" aria-hidden /> Ao vivo
          <span className="mono">· atualizado {agora ? haQuanto(p.atualizadoEm, agora) : `às ${horaBR(p.atualizadoEm)}`}</span>
          {erro && <span className="falha-rede">sem conexão, tentando de novo</span>}
          <a href="#chat" className="ir-chat">
            Chat ao vivo ↓
          </a>
        </div>
      </header>

      <section className="abertura">
        <p className="data mono">14/12/2026 · madrugada no Brasil</p>
        <h1>
          {EVENTO.titulo}
          <span>{EVENTO.subtitulo}</span>
        </h1>
        <p className="lead">
          WhatsApp, Instagram e Facebook caíram ao mesmo tempo. Aqui você vê, em tempo real, onde o mundo está noticiando a queda, a que horas e por
          quais veículos.
        </p>
        <div className="estado" role="status">
          <span className="estado-icone" aria-hidden>
            !
          </span>
          <div>
            <strong>Causa: não divulgada pela Meta</strong>
            <span>{EVENTO.aviso}</span>
          </div>
        </div>
      </section>

      <section className="numeros" aria-label="Resumo">
        <div className="numero">
          <b>{p.artigos.length}</b>
          <span>notícias sobre a queda</span>
        </div>
        <div className="numero">
          <b>{ranking.length}</b>
          <span>países com veículos noticiando</span>
        </div>
        <div className="numero">
          <b>{idiomas}</b>
          <span>idiomas</span>
        </div>
        <div className="numero">
          <b>{primeira ? horaBR(primeira.publicadoEm) : "—"}</b>
          <span>primeira manchete (Brasília)</span>
        </div>
      </section>

      <div className="grade-principal">
        <main>
          <section className="cartao">
            <div className="cartao-topo">
              <h2>Onde estão noticiando</h2>
              <p>
                País do veículo que publicou. Clique num país para ver só as notícias dele. Sites globais sem país definido (.com publicados em
                vários países) ficam fora do mapa: veja o fim do ranking.
              </p>
            </div>
            <Mapa porPais={p.porPais} selecionado={pais} onSelecionar={(iso) => (setPais(iso), setLimite(POR_PAGINA))} />
          </section>

          <section className="cartao">
            <div className="cartao-topo">
              <h2>Ritmo da cobertura</h2>
              <p>Notícias novas a cada 15 minutos, hora de Brasília{filtroAtivo ? " (com os filtros aplicados)" : ""}.</p>
            </div>
            <Linha datas={filtrados.map((a) => a.publicadoEm)} inicio={p.inicio} fim={fim} />
          </section>

          <section className="cartao" aria-labelledby="t-feed">
            <div className="cartao-topo">
              <h2 id="t-feed">Últimas notícias</h2>
              <p>
                {filtrados.length} de {p.artigos.length}
                {pais ? ` · ${pais === "INT" ? "veículos internacionais" : nomePais(pais)}` : ""}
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
        </main>

        <aside>
          <Chat />

          <section className="cartao">
            <div className="cartao-topo">
              <h2>Países que mais noticiaram</h2>
            </div>
            <ol className="ranking">
              {ranking.map(([iso, n]) => (
                <li key={iso}>
                  <button className={pais === iso ? "ativo" : ""} onClick={() => (setPais(pais === iso ? null : iso), setLimite(POR_PAGINA))}>
                    <span className="sigla mono">{iso}</span>
                    <span className="nome">{nomePais(iso)}</span>
                    <span className="trilho" aria-hidden>
                      <i style={{ width: `${(n / ranking[0][1]) * 100}%`, background: corDe(n) }} />
                    </span>
                    <span className="mono qtd">{n}</span>
                  </button>
                </li>
              ))}
              {p.internacional > 0 && (
                <li>
                  <button className={pais === "INT" ? "ativo" : ""} onClick={() => setPais(pais === "INT" ? null : "INT")}>
                    <span className="sigla mono">—</span>
                    <span className="nome">Internacionais / sem país</span>
                    <span className="trilho" aria-hidden />
                    <span className="mono qtd">{p.internacional}</span>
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
        </aside>
      </div>

      <footer className="rodape">
        <p>
          Fontes: Google Notícias ({p.fontes.filter((f) => f.nome.startsWith("Google")).length} edições de países) e GDELT Project. {fontesOk} de{" "}
          {p.fontes.length} fontes responderam na última atualização. Notícias publicadas desde {horaBR(p.inicio)} de 14/12 (Brasília); manchetes
          repetidas em vários países contam uma vez.
        </p>
        <p>Feito por Central IA Solutions.</p>
      </footer>
    </div>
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
