import { cookies } from "next/headers";
import { DENUNCIAS_PARA_REMOVER } from "@/lib/chat/moderacao";
import { COOKIE, codigoSessao, filtro, lerPersonagem, pb } from "@/lib/chat/servidor";

export async function POST(req: Request) {
  if (!lerPersonagem((await cookies()).get(COOKIE)?.value)) return Response.json({ motivo: "Recarregue a página." }, { status: 401 });
  const corpo = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const id = typeof corpo?.id === "string" && /^[a-z0-9]{1,30}$/.test(corpo.id) ? corpo.id : null;
  if (!id) return Response.json({ motivo: "Mensagem inválida." }, { status: 422 });

  try {
    // Índice único (mensagem, sessão): a mesma pessoa não denuncia duas vezes.
    await pb("/api/collections/denuncias/records", { method: "POST", body: JSON.stringify({ mensagem: id, sessao: codigoSessao(req) }) });
    const total = await pb<{ totalItems: number }>(`/api/collections/denuncias/records?perPage=1&filter=${filtro(`mensagem = "${id}"`)}`);
    if (total.dado.totalItems >= DENUNCIAS_PARA_REMOVER) await pb(`/api/collections/mensagens/records/${id}`, { method: "DELETE" });
    return Response.json({ ok: true });
  } catch (e) {
    console.error("chat denúncia:", e);
    return Response.json({ motivo: "Não foi possível registrar a denúncia agora." }, { status: 503 });
  }
}
