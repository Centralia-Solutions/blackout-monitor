import { cookies } from "next/headers";
import { after, connection } from "next/server";
import { responderSeFor } from "@/lib/chat/agentes";
import { HORAS_DE_VIDA, INTERVALO_MINIMO_S, MAX_POR_10_MIN, moderar } from "@/lib/chat/moderacao";
import { COOKIE, codigoSessao, dataPB, filtro, lerPersonagem, pb } from "@/lib/chat/servidor";

// Dá tempo para o agente de IA responder a uma pergunta depois do envio (after).
export const maxDuration = 30;

type Lista = { totalItems: number; items: { id: string; texto?: string }[] };
type Registro = { id: string; autor: string; avatar: string; texto: string; created: string };
const erro = (status: number, motivo: string) => Response.json({ motivo }, { status });

/**
 * Últimas mensagens, lidas pelo servidor. O navegador consulta esta rota a cada poucos segundos em vez de
 * assinar o tempo real do PocketBase: o PocketBase de produção roda em mais de uma instância atrás do proxy,
 * e a assinatura caía em outra instância ("Invalid realtime client"), deixando o chat parado em "conectando".
 * O cache curto na CDN faz todos os visitantes dividirem a mesma leitura.
 */
export async function GET() {
  await connection(); // sempre na hora do pedido, nunca no build
  try {
    const r = await pb<{ items: Registro[] }>(
      `/api/collections/mensagens/records?perPage=60&sort=-created&skipTotal=1&fields=id,autor,avatar,texto,created`,
    );
    if (r.status >= 300) throw new Error(`leitura falhou (${r.status})`);
    const mensagens = r.dado.items.map(({ id, autor, avatar, texto, created }) => ({ id, autor, avatar, texto, created })).reverse();
    return Response.json({ mensagens }, { headers: { "cache-control": "public, s-maxage=2, stale-while-revalidate=4" } });
  } catch (e) {
    console.error("chat leitura:", e);
    return Response.json({ motivo: "Não foi possível carregar o chat." }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}

export async function POST(req: Request) {
  const personagem = lerPersonagem((await cookies()).get(COOKIE)?.value);
  if (!personagem) return erro(401, "Recarregue a página para receber seu personagem.");

  const corpo = (await req.json().catch(() => null)) as { texto?: unknown } | null;
  const v = moderar(corpo?.texto);
  if (!v.ok) return erro(422, v.motivo);

  try {
    const sessao = codigoSessao(req);
    const agora = Date.now();
    const recentes = await pb<Lista>(
      `/api/collections/envios/records?perPage=1&sort=-created&skipTotal=0&fields=texto,created&filter=${filtro(
        `sessao = "${sessao}" && created >= "${dataPB(new Date(agora - 10 * 60 * 1000))}"`,
      )}`,
    );
    const ultimo = recentes.dado.items[0] as { texto?: string; created?: string } | undefined;
    if (ultimo?.created && agora - +new Date(ultimo.created.replace(" ", "T")) < INTERVALO_MINIMO_S * 1000)
      return erro(429, `Aguarde ${INTERVALO_MINIMO_S} segundos entre as mensagens.`);
    if (recentes.dado.totalItems >= MAX_POR_10_MIN) return erro(429, "Você enviou muitas mensagens. Tente de novo em alguns minutos.");
    if (ultimo?.texto === v.texto) return erro(422, "Você acabou de enviar essa mensagem.");

    await pb("/api/collections/envios/records", { method: "POST", body: JSON.stringify({ sessao, texto: v.texto }) });
    const criada = await pb<Registro>("/api/collections/mensagens/records", {
      method: "POST",
      body: JSON.stringify({ autor: personagem.nome, avatar: personagem.avatar, texto: v.texto }),
    });
    if (criada.status >= 300) throw new Error(`criação falhou (${criada.status})`);

    // Pergunta no chat: o agente de IA responde depois que a resposta deste envio já saiu.
    const { id, autor, avatar, texto, created } = criada.dado;
    after(() => responderSeFor({ id, autor, texto, created }).catch((e) => console.error("agentes:", e)));

    // Faxina ocasional: mensagens e registros com mais de 24 h.
    if (Math.random() < 0.1) await faxina(agora);
    return Response.json({ ok: true, mensagem: { id, autor, avatar, texto, created } });
  } catch (e) {
    console.error("chat:", e);
    return erro(503, "O chat está indisponível agora. Tente de novo em instantes.");
  }
}

async function faxina(agora: number) {
  const limite = dataPB(new Date(agora - HORAS_DE_VIDA * 3600 * 1000));
  // presenças só valem minutos: some com as que não dão sinal há mais de 1 h
  const semSinal = dataPB(new Date(agora - 3600 * 1000));
  for (const [col, campo, corte] of [
    ["mensagens", "created", limite],
    ["envios", "created", limite],
    ["denuncias", "created", limite],
    ["presencas", "updated", semSinal],
  ]) {
    const velhos = await pb<Lista>(`/api/collections/${col}/records?perPage=100&skipTotal=1&fields=id&filter=${filtro(`${campo} < "${corte}"`)}`);
    // coleção ainda não criada (404) não pode derrubar o envio que já foi gravado
    await Promise.all((velhos.dado?.items ?? []).map((r) => pb(`/api/collections/${col}/records/${r.id}`, { method: "DELETE" })));
  }
}
