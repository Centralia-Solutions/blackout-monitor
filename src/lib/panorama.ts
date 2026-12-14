import { cacheLife } from "next/cache";
import { montarPanorama } from "./fontes";

/** Panorama em cache no servidor (renova a cada 5 min). */
export async function obterPanorama() {
  "use cache";
  // Busca as fontes no máximo a cada 5 min e serve a mesma resposta para todos
  // (o GDELT aceita 1 chamada a cada 5 s por endereço).
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  return montarPanorama();
}
