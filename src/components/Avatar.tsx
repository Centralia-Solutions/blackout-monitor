import { AVATARES_PRONTOS, agentePorAvatar, corDoAvatar, ehAgente, iniciais } from "@/lib/chat/personagens";

/**
 * Rosto do personagem (bicho ilustrado) ou, sem as ilustrações, as iniciais numa bolinha colorida.
 * Agentes de IA ganham um selo próprio, diferente de qualquer visitante.
 */
export function Avatar({ nome, avatar, tamanho = 36 }: { nome: string; avatar: string; tamanho?: number }) {
  if (ehAgente(avatar)) {
    const agente = agentePorAvatar(avatar);
    return (
      <span className={`avatar avatar-ia ${agente ? `avatar-${agente.id}` : ""}`} style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.36 }} aria-hidden>
        IA
      </span>
    );
  }
  return AVATARES_PRONTOS ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="avatar" src={`/avatares/avatar-${avatar}.png`} alt="" width={tamanho} height={tamanho} />
  ) : (
    <span className="avatar" style={{ width: tamanho, height: tamanho, background: corDoAvatar(avatar), fontSize: tamanho * 0.38 }} aria-hidden>
      {iniciais(nome)}
    </span>
  );
}
