import { cookies } from "next/headers";
import { agentesLigados } from "@/lib/chat/agentes";
import { COOKIE, lerPersonagem, novoPersonagem, urlPb } from "@/lib/chat/servidor";

/**
 * Devolve o personagem do visitante (sorteia um na primeira visita) e o endereço do PocketBase.
 * O endereço vem do servidor em tempo de execução, então o chat não depende de variável gravada no build.
 */
export async function GET() {
  // cookies() antes de qualquer outra coisa: a rota nunca é pré-renderizada no build.
  const jar = await cookies();
  const pb = urlPb();
  if (!pb || !process.env.CHAT_SEGREDO) {
    console.error("chat: faltam PB_URL ou CHAT_SEGREDO nas variáveis de ambiente desta publicação");
    return Response.json({ motivo: "Chat em configuração." }, { status: 503, headers: { "cache-control": "no-store" } });
  }
  const sem = { "cache-control": "private, no-store" };
  const atual = lerPersonagem(jar.get(COOKIE)?.value);
  const ia = agentesLigados(); // o chat avisa que há agentes de IA na conversa
  if (atual) return Response.json({ ...atual, pb, ia }, { headers: sem });
  const { personagem, cookie } = novoPersonagem();
  jar.set(COOKIE, cookie, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  return Response.json({ ...personagem, pb, ia }, { headers: sem });
}
