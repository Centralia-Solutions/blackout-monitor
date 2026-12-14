import { cookies } from "next/headers";
import { COOKIE, lerPersonagem, novoPersonagem } from "@/lib/chat/servidor";

/** Devolve o personagem do visitante; sorteia um novo na primeira visita. */
export async function GET() {
  const jar = await cookies();
  const atual = lerPersonagem(jar.get(COOKIE)?.value);
  if (atual) return Response.json(atual);
  const { personagem, cookie } = novoPersonagem();
  jar.set(COOKIE, cookie, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  return Response.json(personagem);
}
