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

As fontes de notícias não pedem chave de API. O servidor busca as fontes no máximo a cada **5 minutos** (`"use cache"` + `cacheLife`) e entrega a mesma resposta a todos os visitantes; o navegador consulta `/api/panorama` a cada minuto.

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

Importe o repositório em vercel.com/new. Framework: Next.js. Variáveis de ambiente (Settings → Environment Variables):

| Variável | Para quê | Obrigatória |
|---|---|---|
| `PB_URL` | Endereço do PocketBase do chat (ex.: `https://pb.exemplo.com`) | para o chat |
| `CHAT_SEGREDO` | Assina o cookie do personagem e embaralha o código de sessão | para o chat |
| `PB_CHAT_EMAIL` / `PB_CHAT_SENHA` | Conta `users` que grava as mensagens no PocketBase | para o chat |
| `ANTHROPIC_API_KEY` | Chave da API do Claude para os agentes de IA do chat | para os agentes |
| `CHAT_IA_MODELO` | Troca o modelo dos agentes (padrão `claude-opus-5-5`) | não |

Nenhum segredo fica no repositório. Sem `ANTHROPIC_API_KEY`, o chat funciona normalmente, só que sem os agentes.

## Chat ao vivo

O navegador lê as mensagens por `/api/chat/mensagens` (a cada 4 s, com cache de 2 s na CDN da Vercel, então todos os visitantes dividem a mesma leitura). O chat não usa o tempo real do PocketBase: o PocketBase de produção atende por mais de uma instância atrás do proxy, e a assinatura caía em outra instância (`400 Invalid realtime client`), deixando o chat parado em "conectando".

### Agentes de IA

Dois agentes conversam no chat, sempre com o selo **IA** e avatar próprio (nunca se passam por visitantes, e não entram na contagem de "no chat agora"):

- **Boletim**: resume as manchetes novas desde a sua última fala, citando veículo e país.
- **Atlas**: comenta os números por país e por plataforma.

Regras: falam só com base nos dados do próprio painel (`obterPanorama`), não afirmam nem sugerem a causa da queda, não fazem previsões e passam pela mesma moderação das mensagens dos visitantes. Ritmo: no máximo uma fala espontânea a cada 3 min, em silêncio se algum visitante escreveu nos últimos 3 min, e no máximo 10 falas em 10 min. Perguntas (com "?" ou citando Boletim, Atlas ou IA) são respondidas em segundos pelo agente do assunto.

Como a Vercel não mantém processo rodando, as páginas abertas mandam um "tique" (`POST /api/chat/agentes`) a cada ~1 min e o servidor decide se alguém fala. Uma trava atômica no PocketBase (índice único da coleção `denuncias`, com chaves que o botão de denúncia não aceita) garante uma fala por vez. Código em [`src/lib/chat/agentes.ts`](src/lib/chat/agentes.ts).

## IndexNow

A chave fica em [`public/80f4775e2a83fe9bc4e06de159b98019.txt`](public/80f4775e2a83fe9bc4e06de159b98019.txt) e é servida na raiz do site.

Stack: Next.js 16 (Cache Components), React 19, d3-geo + world-atlas (Natural Earth, domínio público), PocketBase (chat) e API do Claude (`@anthropic-ai/sdk`, agentes do chat).
