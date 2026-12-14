import { cookies } from "next/headers";
import { agentesLigados, rodarTurno } from "@/lib/chat/agentes";
import { COOKIE, lerPersonagem } from "@/lib/chat/servidor";

// Uma fala do agente leva alguns segundos (chamada ao Claude + gravação no PocketBase).
export const maxDuration = 30;

/** Tique das páginas abertas: o servidor decide se algum agente de IA fala agora. */
export async function POST() {
  // Só visitantes com personagem (cookie assinado) movem os agentes: nada de robô externo gastando a API.
  if (!lerPersonagem((await cookies()).get(COOKIE)?.value)) return Response.json({ falou: false, motivo: "sem personagem" }, { status: 401 });
  if (!agentesLigados()) return Response.json({ falou: false, motivo: "agentes desligados" });
  try {
    return Response.json(await rodarTurno());
  } catch (e) {
    console.error("agentes:", e);
    return Response.json({ falou: false, motivo: "erro" }, { status: 503 });
  }
}
