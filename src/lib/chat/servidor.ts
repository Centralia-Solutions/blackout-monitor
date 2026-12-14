import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { ANIMAIS, type Personagem, sortearPersonagem } from "./personagens";

function env(nome: string) {
  const v = process.env[nome];
  if (!v) throw new Error(`Variável de ambiente ausente: ${nome}`);
  return v;
}

// ---------- identidade assinada (cookie httpOnly) ----------
export const COOKIE = "chat_personagem";
const assinar = (dado: string) => createHmac("sha256", env("CHAT_SEGREDO")).update(dado).digest("base64url");

export function novoPersonagem(): { personagem: Personagem; cookie: string } {
  const personagem = sortearPersonagem((n) => randomInt(n));
  const corpo = Buffer.from(JSON.stringify(personagem)).toString("base64url");
  return { personagem, cookie: `${corpo}.${assinar(corpo)}` };
}

export function lerPersonagem(cookie: string | undefined): Personagem | null {
  if (!cookie) return null;
  const [corpo, assinatura] = cookie.split(".");
  if (!corpo || !assinatura) return null;
  const esperado = Buffer.from(assinar(corpo));
  const recebido = Buffer.from(assinatura);
  if (esperado.length !== recebido.length || !timingSafeEqual(esperado, recebido)) return null;
  try {
    const p = JSON.parse(Buffer.from(corpo, "base64url").toString()) as Personagem;
    return ANIMAIS.some(([id]) => id === p.avatar) && typeof p.nome === "string" ? p : null;
  } catch {
    return null;
  }
}

/** Código da sessão para limite de envio e denúncias: IP + navegador + dia, embaralhados. O IP não é guardado. */
export function codigoSessao(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "sem-ip";
  const dia = new Date().toISOString().slice(0, 10);
  return createHmac("sha256", env("CHAT_SEGREDO")).update(`${ip}|${dia}`).digest("hex").slice(0, 40);
}

// ---------- PocketBase (REST), autenticado como a conta do chat ----------
let token: { valor: string; expira: number } | null = null;

async function autenticar(forcar = false) {
  if (!forcar && token && token.expira > Date.now()) return token.valor;
  const r = await fetch(`${env("PB_URL")}/api/collections/users/auth-with-password`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identity: env("PB_CHAT_EMAIL"), password: env("PB_CHAT_SENHA") }),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`PocketBase recusou o login do chat (${r.status})`);
  const { token: valor } = (await r.json()) as { token: string };
  token = { valor, expira: Date.now() + 30 * 60 * 1000 };
  return valor;
}

export async function pb<T = unknown>(caminho: string, init: RequestInit = {}, tentativa = 0): Promise<{ status: number; dado: T }> {
  const r = await fetch(`${env("PB_URL")}${caminho}`, {
    ...init,
    headers: { "content-type": "application/json", authorization: await autenticar(tentativa > 0), ...init.headers },
    cache: "no-store",
  });
  if ((r.status === 401 || r.status === 403) && tentativa === 0) return pb<T>(caminho, init, 1);
  const texto = await r.text();
  return { status: r.status, dado: (texto ? JSON.parse(texto) : null) as T };
}

/** Data no formato que os filtros do PocketBase entendem. */
export const dataPB = (d: Date) => d.toISOString().replace("T", " ");
export const filtro = (f: string) => encodeURIComponent(f);
