# Blackout · Acompanhe em Central IA Solutions

Painel ao vivo com a cobertura mundial da queda de WhatsApp, Instagram e Facebook na madrugada de 14/12/2026.

- **Mapa** com quantas notícias os veículos de cada país publicaram (clique para filtrar)
- **Ritmo da cobertura**: notícias novas a cada 15 minutos, hora de Brasília
- **Últimas notícias** com filtro por plataforma e busca
- Links para acompanhar na fonte (Downdetector, Meta Status, Cloudflare Radar) e 5 cuidados para proteger o site da empresa

> A Meta ainda não divulgou a causa. O painel não afirma causa nenhuma: as manchetes são dos veículos e não foram verificadas por nós.

## Fontes

- **Google Notícias (RSS)**: 29 edições de países, consultadas com termos de queda no idioma de cada uma.
- **GDELT Project (DOC 2.0)**: complemento; aceita 1 chamada a cada 5 s por endereço.

Se uma fonte falhar numa atualização, ela entra com o último resultado bom (guardado por 24 h no Runtime Cache da Vercel, via `getCache` de `@vercel/functions`), para os números não caírem quando o GDELT ou uma edição do Google oscila.

Nenhuma chave de API é necessária. O servidor busca as fontes no máximo a cada **5 minutos** (`"use cache"` + `cacheLife`) e entrega a mesma resposta a todos os visitantes; o navegador consulta `/api/panorama` a cada minuto.

Uma notícia entra quando o título cita uma plataforma da Meta **e** um termo de falha, e foi publicada depois de `EVENTO.inicio`. Manchetes iguais em várias edições contam uma vez. O país é o do veículo (domínio de país como `.com.br`, ou a única edição em que apareceu); o resto fica como "internacional".

## Ajustes rápidos

Tudo em [`src/lib/config.ts`](src/lib/config.ts): título, aviso sobre a causa (atualize se a Meta divulgar), início do evento, links ao vivo e o endereço do site para o botão de contato.

## Rodar

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start
```

## Publicar na Vercel

Importe o repositório em vercel.com/new. Framework: Next.js, sem variáveis de ambiente.

Stack: Next.js 16 (Cache Components), React 19, d3-geo + world-atlas (Natural Earth, domínio público).
