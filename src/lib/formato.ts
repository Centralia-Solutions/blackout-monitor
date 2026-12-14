import countries from "i18n-iso-countries";
import pt from "i18n-iso-countries/langs/pt.json";

countries.registerLocale(pt);

export const nomePais = (iso2: string) => countries.getName(iso2, "pt") ?? iso2;
export const numericoParaIso2 = (n: string) => countries.numericToAlpha2(n) ?? null;

const fmtHora = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
const fmtDia = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });
/** Hora de Brasília, ex.: "01h18". */
export const horaBR = (iso: string | number) => fmtHora.format(new Date(iso)).replace(":", "h");
export const diaBR = (iso: string | number) => fmtDia.format(new Date(iso));

export function haQuanto(iso: string, agora: number) {
  const min = Math.max(0, Math.round((agora - +new Date(iso)) / 60000));
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  return `há ${h} h${min % 60 ? ` ${min % 60} min` : ""}`;
}

export const PLATAFORMAS = [
  { id: "whatsapp", nome: "WhatsApp", re: /whats\s?app|واتساب|왓츠앱/i },
  { id: "instagram", nome: "Instagram", re: /instagram|إنستغرام|انستغرام|인스타/i },
  { id: "facebook", nome: "Facebook", re: /facebook|فيسبوك|페이스북/i },
  { id: "threads", nome: "Threads", re: /\bthreads\b/i },
] as const;

const IDIOMAS: Record<string, string> = {
  pt: "Português", en: "Inglês", es: "Espanhol", fr: "Francês", de: "Alemão", it: "Italiano", id: "Indonésio",
  tr: "Turco", ja: "Japonês", ko: "Coreano", ar: "Árabe", nl: "Holandês",
};
export const nomeIdioma = (c: string) => IDIOMAS[c] ?? c;
