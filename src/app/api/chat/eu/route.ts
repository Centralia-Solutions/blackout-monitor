import { cookies } from "next/headers";
import { COOKIE, lerPersonagem, novoPersonagem } from "@/lib/chat/servidor";

/**
 * Devolve o personagem do visitante (sorteia um na primeira visita) e o endereço do PocketBase.
 * O endereço vem do servidor em tempo de execução, então o chat não depende de variável gravada no build.
 */
export async function GET() {
  const pb = process.env.PB_URL;
  if (!pb || !process.env.CHAT_SEGREDO) {
    console.error("chat: faltam PB_URL ou CHAT_SEGREDO nas variáveis de ambiente desta publicação");
    return Response.json({ motivo: "Chat em configuração." }, { status: 503 });
  }
  const jar = await cookies();
  const atual = lerPersonagem(jar.get(COOKIE)?.value);
  if (atual) return Response.json({ ...atual, pb });
  const { personagem, cookie } = novoPersonagem();
  jar.set(COOKIE, cookie, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  return Response.json({ ...personagem, pb });
}
