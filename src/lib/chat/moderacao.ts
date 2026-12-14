// Regras do chat. Num chat anônimo sobre a queda das redes, o golpe nº 1 é link falso de "reativar" o app.
export const LIMITE_CARACTERES = 280;
export const INTERVALO_MINIMO_S = 5;
export const MAX_POR_10_MIN = 20;
export const DENUNCIAS_PARA_REMOVER = 3;
export const HORAS_DE_VIDA = 24;

const normal = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[@4]/g, "a")
    .replace(/3/g, "e")
    .replace(/[1!|]/g, "i")
    .replace(/0/g, "o")
    .replace(/[$5]/g, "s")
    .replace(/7/g, "t");

const LINK =
  /(https?:\/\/|www\.|\b[a-z0-9-]{2,}\s*(\.|\(\.\)|\[\.\]|\sponto\s|\sdot\s)\s*(com|net|org|br|io|xyz|link|ly|me|app|site|online|info|co|top|click|shop|store|live|cc|tk|ml|ga|gq|cf|pw|vip|ru|cn)\b|\bbit\s*\.?\s*ly\b|\bwa\.me\b|t\.me\/)/i;
const TELEFONE = /(\+?\d[\d\s().-]{7,}\d)/;
const PEDIDO_CODIGO =
  /\b(me\s+)?(passa|manda|envia|mande|envie|informe|digite|confirme)\s+(o|seu|teu|esse|aquele)?\s*(codigo|cod|pin|senha|token)\b|\bcodigo\s+(de\s+)?(verificacao|sms|seguranca|confirmacao)\b/;
const OFENSAS = [
  "porra", "caralho", "buceta", "puta", "puto", "viado", "arrombad", "fdp", "filho da puta", "vagabund", "cuzao", "otario",
  "desgracad", "piranha", "corno", "babaca", "retardad", "macaco", "nazista", "estupr", "vai se fuder", "vsf", "tnc", "pqp",
  "fuck", "shit", "bitch", "nigger", "faggot",
];
const OFENSA = new RegExp(`(^|[^a-z])(${OFENSAS.map((o) => o.replace(/\s+/g, "\\s*")).join("|")})`, "i");

export type Veredito = { ok: true; texto: string } | { ok: false; motivo: string };

export function moderar(bruto: unknown): Veredito {
  if (typeof bruto !== "string") return { ok: false, motivo: "Mensagem inválida." };
  const texto = bruto
    .replace(/[\u0000-\u001f\u007f​-‏‪-‮⁠-⁯]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/(.)\1{6,}/gu, (_, c: string) => c.repeat(6)) // "kkkkkkkkkkkk" vira "kkkkkk"
    .trim();
  if (!texto) return { ok: false, motivo: "Escreva alguma coisa." };
  if ([...texto].length > LIMITE_CARACTERES) return { ok: false, motivo: `Máximo de ${LIMITE_CARACTERES} caracteres.` };
  const n = normal(texto);
  if (LINK.test(texto) || LINK.test(n)) return { ok: false, motivo: "Links não são permitidos aqui: é assim que os golpes se espalham em dia de queda." };
  if ((texto.match(/\d/g) ?? []).length >= 8 && TELEFONE.test(texto)) return { ok: false, motivo: "Não compartilhe números de telefone no chat." };
  if (PEDIDO_CODIGO.test(n)) return { ok: false, motivo: "Pedir código, senha ou PIN não é permitido. Nenhuma plataforma pede isso." };
  if (OFENSA.test(n)) return { ok: false, motivo: "Mensagem com linguagem ofensiva. Mantenha a conversa respeitosa." };
  const letras = texto.replace(/[^\p{L}]/gu, "");
  if (letras.length >= 12 && letras === letras.toUpperCase() && letras !== letras.toLowerCase()) return { ok: true, texto: texto.toLowerCase() };
  return { ok: true, texto };
}
