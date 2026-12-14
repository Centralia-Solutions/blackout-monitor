import { getCache } from "@vercel/functions";
import { XMLParser } from "fast-xml-parser";
import countries from "i18n-iso-countries";
import { EVENTO } from "./config";

export type Artigo = {
  id: string;
  titulo: string;
  link: string;
  fonte: string;
  publicadoEm: string; // ISO
  idioma: string;
  paises: string[]; // edições (ISO-2) onde a manchete apareceu
  paisVeiculo: string | null; // país do veículo (domínio de país ou edição única); null = internacional
  site: string;
  origem: "google" | "gdelt";
};

// ok: respondeu nesta atualização. guardado: não respondeu e entrou com o último resultado bom.
export type StatusFonte = { nome: string; ok: boolean; itens: number; guardado?: boolean };

// Edições do Google Notícias consultadas: país (ISO-2), parâmetros e termos de queda no idioma.
const T = {
  pt: 'queda OR "fora do ar" OR instabilidade OR falha OR caiu',
  en: 'outage OR down OR "not working" OR disruption',
  es: 'caída OR "se cayó" OR falla OR "no funciona"',
  fr: 'panne OR "en panne" OR perturbation',
  de: "Störung OR ausgefallen OR down",
  it: 'down OR "non funziona" OR problemi',
  id: "down OR gangguan OR error",
  tr: "çöktü OR erişim OR sorun",
  ja: "障害 OR 不具合",
  ko: "장애 OR 먹통",
  ar: "عطل OR توقف",
  nl: "storing OR down",
};
type Ed = { pais: string; hl: string; ceid: string; termos: string; idioma: string };
const ed = (pais: string, hl: string, ceidLang: string, idioma: keyof typeof T): Ed => ({
  pais,
  hl,
  ceid: `${pais}:${ceidLang}`,
  termos: T[idioma],
  idioma,
});
export const EDICOES: Ed[] = [
  ed("BR", "pt-BR", "pt-419", "pt"),
  ed("PT", "pt-PT", "pt-150", "pt"),
  ed("US", "en-US", "en", "en"),
  ed("GB", "en-GB", "en", "en"),
  ed("CA", "en-CA", "en", "en"),
  ed("IN", "en-IN", "en", "en"),
  ed("PK", "en-PK", "en", "en"),
  ed("NG", "en-NG", "en", "en"),
  ed("ZA", "en-ZA", "en", "en"),
  ed("KE", "en-KE", "en", "en"),
  ed("AU", "en-AU", "en", "en"),
  ed("PH", "en-PH", "en", "en"),
  ed("SG", "en-SG", "en", "en"),
  ed("MX", "es-419", "es-419", "es"),
  ed("AR", "es-419", "es-419", "es"),
  ed("CO", "es-419", "es-419", "es"),
  ed("CL", "es-419", "es-419", "es"),
  ed("PE", "es-419", "es-419", "es"),
  ed("ES", "es", "es", "es"),
  ed("FR", "fr", "fr", "fr"),
  ed("DE", "de", "de", "de"),
  ed("IT", "it", "it", "it"),
  ed("NL", "nl", "nl", "nl"),
  ed("ID", "id", "id", "id"),
  ed("TR", "tr", "tr", "tr"),
  ed("JP", "ja", "ja", "ja"),
  ed("KR", "ko", "ko", "ko"),
  ed("EG", "ar", "ar", "ar"),
  ed("SA", "ar", "ar", "ar"),
];

// Filtro de relevância no título: plataforma da Meta + termo de falha (vários idiomas).
const PLATAFORMA =
  /(whats\s?app|instagram|facebook|messenger|threads|\bmeta\b|ワッツアップ|インスタ|フェイスブック|왓츠앱|인스타|페이스북|메타|واتساب|إنستغرام|انستغرام|فيسبوك|ميتا)/i;
const FALHA =
  /(outage|\bdown\b|not working|disrupt|queda|fora do ar|instabilidade|instável|falha|caiu|apag|ca[ií]da|se cay[oó]|falla|no funciona|panne|perturb|st[öo]rung|ausgefallen|non funziona|problemi|gangguan|error|eror|çöktü|erişim|sorun|障害|不具合|つながらない|장애|먹통|오류|عطل|توقف|انقطاع|storing|blackout)/i;

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "" });

const normal = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N} ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);

async function comTempo(url: string, ms = 9000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    return await fetch(url, { signal: c.signal, headers: { "user-agent": "Mozilla/5.0 (painel-blackout)" } });
  } finally {
    clearTimeout(t);
  }
}

type Item = { title?: string; link?: string; pubDate?: string; source?: { "#text"?: string; url?: string } | string };

// Veículos nacionais conhecidos com domínio genérico (.com/.net). Agências globais (Reuters, AP, AFP) ficam de fora de propósito.
const DOMINIOS_NACIONAIS: Record<string, string> = {
  "nytimes.com": "US", "washingtonpost.com": "US", "cnn.com": "US", "cbsnews.com": "US", "nbcnews.com": "US",
  "abcnews.go.com": "US", "foxnews.com": "US", "foxbusiness.com": "US", "usatoday.com": "US", "cnbc.com": "US",
  "newsweek.com": "US", "forbes.com": "US", "businessinsider.com": "US", "axios.com": "US", "theverge.com": "US",
  "techcrunch.com": "US", "engadget.com": "US", "androidauthority.com": "US", "tomsguide.com": "US", "macrumors.com": "US",
  "9to5mac.com": "US", "9to5google.com": "US", "macobserver.com": "US", "parade.com": "US", "people.com": "US",
  "thehill.com": "US", "nypost.com": "US", "latimes.com": "US", "wsj.com": "US", "bloomberg.com": "US",
  "theguardian.com": "GB", "bbc.com": "GB", "dailymail.com": "GB", "express.co.uk": "GB", "thesun.com": "GB",
  "globo.com": "BR", "uol.com": "BR", "terra.com": "BR", "estadao.com": "BR", "cnnbrasil.com": "BR", "metropoles.com": "BR",
  "infobae.com": "AR", "clarin.com": "AR", "eluniversal.com": "MX", "milenio.com": "MX", "elpais.com": "ES",
  "hindustantimes.com": "IN", "ndtv.com": "IN", "news18.com": "IN", "indiatoday.in": "IN", "timesofindia.com": "IN",
  "livemint.com": "IN", "moneycontrol.com": "IN", "business-standard.com": "IN", "thedailystar.net": "BD",
  "kompas.com": "ID", "detik.com": "ID", "tribunnews.com": "ID", "haberler.com": "TR", "onedio.com": "TR",
};

/** País pelo domínio de país do site (.com.br → BR, .co.uk → GB); null para .com/.net/.org etc. */
export function paisDoDominio(host: string): string | null {
  const conhecido = Object.keys(DOMINIOS_NACIONAIS).find((d) => host === d || host.endsWith(`.${d}`));
  if (conhecido) return DOMINIOS_NACIONAIS[conhecido];
  const tld = host.toLowerCase().replace(/\.$/, "").split(".").pop() ?? "";
  if (tld === "uk") return "GB";
  if (tld.length !== 2 || ["tv", "io", "ai", "co", "me", "fm", "ly", "gg", "cc"].includes(tld) && !host.endsWith(".com.co") && tld !== "co") return null;
  if (tld === "co" && !/\.(com|gov|edu|org|net)\.co$/.test(host)) return null;
  const code = tld.toUpperCase();
  return countries.isValid(code) ? code : null;
}

async function buscarEdicao(e: Ed): Promise<Artigo[]> {
  const q = `(whatsapp OR instagram OR facebook) (${e.termos}) when:2d`;
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=${e.hl}&gl=${e.pais}&ceid=${encodeURIComponent(e.ceid)}`;
  const res = await comTempo(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = parser.parse(await res.text());
  const itens: Item[] = [].concat(xml?.rss?.channel?.item ?? []);
  return itens.flatMap((it) => {
    const fonte = typeof it.source === "string" ? it.source : (it.source?.["#text"] ?? "");
    const fonteUrl = typeof it.source === "string" ? "" : (it.source?.url ?? "");
    let site = "";
    try {
      site = fonteUrl ? new URL(fonteUrl).hostname.replace(/^www\./, "") : "";
    } catch {}
    // O Google acrescenta " - Veículo" ao título.
    const titulo = String(it.title ?? "").replace(new RegExp(`\\s+-\\s+${fonte.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "");
    const data = it.pubDate ? new Date(it.pubDate) : null;
    if (!titulo || !it.link || !data || Number.isNaN(+data)) return [];
    return [
      {
        id: "",
        titulo,
        link: String(it.link),
        fonte,
        site,
        paisVeiculo: site ? paisDoDominio(site) : null,
        publicadoEm: data.toISOString(),
        idioma: e.idioma,
        paises: [e.pais],
        origem: "google" as const,
      },
    ];
  });
}

type Gdelt = { articles?: { url: string; title: string; seendate: string; domain: string; language: string; sourcecountry: string }[] };

const IDIOMA_GDELT: Record<string, string> = {
  English: "en", Spanish: "es", Portuguese: "pt", French: "fr", German: "de", Italian: "it",
  Indonesian: "id", Turkish: "tr", Japanese: "ja", Korean: "ko", Arabic: "ar", Dutch: "nl",
};

async function buscarGdelt(): Promise<Artigo[]> {
  const q = '(whatsapp OR instagram OR facebook) (outage OR caída OR queda OR panne OR "fora do ar" OR "se cayó" OR störung OR "not working")';
  const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(q)}&mode=artlist&maxrecords=250&timespan=48h&format=json&sort=datedesc`;
  const res = await comTempo(url, 12000);
  const txt = await res.text();
  if (!txt.startsWith("{")) throw new Error(txt.slice(0, 60)); // limite de uso responde em texto
  const d = JSON.parse(txt) as Gdelt;
  return (d.articles ?? []).flatMap((a) => {
    const m = a.seendate.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
    if (!m) return [];
    const pais = countries.getAlpha2Code(a.sourcecountry, "en");
    return [
      {
        id: "",
        titulo: a.title,
        link: a.url,
        fonte: a.domain,
        site: a.domain,
        paisVeiculo: pais ?? null,
        publicadoEm: `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`,
        idioma: IDIOMA_GDELT[a.language] ?? a.language.toLowerCase(),
        paises: pais ? [pais] : [],
        origem: "gdelt" as const,
      },
    ];
  });
}

async function emLotes<T, R>(xs: T[], n: number, f: (x: T) => Promise<R>) {
  const out: PromiseSettledResult<R>[] = [];
  for (let i = 0; i < xs.length; i += n) out.push(...(await Promise.allSettled(xs.slice(i, i + n).map(f))));
  return out;
}

// Último resultado bom de cada fonte, no Runtime Cache da Vercel (fora dela, em memória).
// Quando uma fonte falha (o GDELT responde 429 com frequência), ela entra com o que trouxe
// da última vez, em vez de sumir da conta e derrubar os números do painel.
const guardadas = getCache({ namespace: "blackout-fontes" });
const GUARDAR_POR = 24 * 60 * 60; // s

async function comUltimoBom(nome: string, buscar: () => Promise<Artigo[]>): Promise<{ status: StatusFonte; artigos: Artigo[] }> {
  try {
    const artigos = await buscar();
    try {
      await guardadas.set(nome, artigos, { ttl: GUARDAR_POR });
    } catch {}
    return { status: { nome, ok: true, itens: artigos.length }, artigos };
  } catch {
    let artigos: Artigo[] = [];
    try {
      const salvo = await guardadas.get(nome);
      if (Array.isArray(salvo)) artigos = salvo as Artigo[];
    } catch {}
    return { status: { nome, ok: false, itens: artigos.length, guardado: artigos.length > 0 }, artigos };
  }
}

export async function montarPanorama() {
  const inicio = +new Date(EVENTO.inicio);
  const [google, gdelt] = await Promise.all([
    emLotes(EDICOES, 8, (e) => comUltimoBom(`Google Notícias ${e.pais}`, () => buscarEdicao(e))),
    comUltimoBom("GDELT", buscarGdelt),
  ]);
  const fontes: StatusFonte[] = [];
  const brutos: Artigo[] = [];
  google.forEach((r, i) => {
    // comUltimoBom não rejeita; o ramo "rejected" é só defesa.
    const v = r.status === "fulfilled" ? r.value : { status: { nome: `Google Notícias ${EDICOES[i].pais}`, ok: false, itens: 0 }, artigos: [] };
    fontes.push(v.status);
    brutos.push(...v.artigos);
  });
  fontes.push(gdelt.status);
  brutos.push(...gdelt.artigos);

  // Relevância + janela do evento + junção de duplicatas (mesmo título em várias edições).
  const porChave = new Map<string, Artigo>();
  for (const a of brutos) {
    if (+new Date(a.publicadoEm) < inicio) continue;
    if (!PLATAFORMA.test(a.titulo) || !FALHA.test(a.titulo)) continue;
    const chave = normal(a.titulo);
    const ja = porChave.get(chave);
    if (ja) {
      for (const p of a.paises) if (!ja.paises.includes(p)) ja.paises.push(p);
      if (a.publicadoEm < ja.publicadoEm) ja.publicadoEm = a.publicadoEm;
    } else {
      porChave.set(chave, { ...a, id: chave.slice(0, 60), paises: [...a.paises] });
    }
  }
  const artigos = [...porChave.values()].sort((a, b) => b.publicadoEm.localeCompare(a.publicadoEm));
  // Sem domínio de país: se a manchete só apareceu numa edição, é um veículo local dela.
  for (const a of artigos) {
    if (a.paisVeiculo) continue;
    if (a.paises.length === 1) a.paisVeiculo = a.paises[0];
    // Portal .com em português nas edições BR e PT: quase sempre brasileiro.
    else if (a.idioma === "pt" && a.paises.includes("BR")) a.paisVeiculo = "BR";
  }
  const porPais: Record<string, number> = {};
  let internacional = 0;
  for (const a of artigos) {
    if (a.paisVeiculo) porPais[a.paisVeiculo] = (porPais[a.paisVeiculo] ?? 0) + 1;
    else internacional++;
  }

  return { atualizadoEm: new Date().toISOString(), inicio: EVENTO.inicio, artigos, porPais, internacional, fontes };
}

export type Panorama = Awaited<ReturnType<typeof montarPanorama>>;
