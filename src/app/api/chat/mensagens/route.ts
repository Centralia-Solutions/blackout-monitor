import { cookies } from "next/headers";
import { HORAS_DE_VIDA, INTERVALO_MINIMO_S, MAX_POR_10_MIN, moderar } from "@/lib/chat/moderacao";
import { COOKIE, codigoSessao, dataPB, filtro, lerPersonagem, pb } from "@/lib/chat/servidor";

type Lista = { totalItems: number; items: { id: string; texto?: string }[] };
const erro = (status: number, motivo: string) => Response.json({ motivo }, { status });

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
    const criada = await pb<{ id: string }>("/api/collections/mensagens/records", {
      method: "POST",
      body: JSON.stringify({ autor: personagem.nome, avatar: personagem.avatar, texto: v.texto }),
    });
    if (criada.status >= 300) throw new Error(`criação falhou (${criada.status})`);

    // Faxina ocasional: mensagens e registros com mais de 24 h.
    if (Math.random() < 0.1) await faxina(agora);
    return Response.json({ ok: true, id: criada.dado.id });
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
