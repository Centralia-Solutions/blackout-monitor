import { Suspense } from "react";
import { Painel } from "@/components/Painel";
import { obterPanorama } from "@/lib/panorama";

async function Conteudo() {
  const panorama = await obterPanorama();
  return <Painel inicial={panorama} />;
}

export default function Page() {
  return (
    <Suspense fallback={<div className="carregando">Buscando as notícias do mundo…</div>}>
      <Conteudo />
    </Suspense>
  );
}
