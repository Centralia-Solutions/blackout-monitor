// Ajuste aqui quando a situação mudar (ex.: a Meta divulgar a causa).
export const EVENTO = {
  titulo: "Blackout",
  subtitulo: "Acompanhe em Central IA Solutions",
  // Só entram notícias publicadas a partir daqui: 14/12/2026 às 0h30 de Brasília (03:30 UTC).
  // Os primeiros relatos no Downdetector Brasil foram por volta de 0h50.
  inicio: "2026-12-14T03:30:00Z",
  // Primeiros relatos no Downdetector Brasil (0h50 de Brasília): o cronômetro da transmissão conta daqui.
  primeirosRelatos: "2026-12-14T03:50:00Z",
  // Frase do placar no topo. Troque quando a situação mudar (ex.: "Serviços voltando aos poucos").
  manchete: "WhatsApp, Instagram e Facebook fora do ar",
  // Faixa de avisos no topo (como as de cupom em loja): frases curtas que se revezam a cada 5 s.
  avisos: [
    "A Meta ainda não divulgou a causa nem previsão de normalização.",
    "Downdetector mostra relatos de usuários, não a medição da falha.",
    "As manchetes são dos veículos e não foram verificadas por nós.",
  ],
  // Endereço do site da Central IA Solutions (vazio = esconde o botão).
  site: "https://centraliasolutions.com.br",
};

export const LINKS_AO_VIVO = [
  { nome: "Downdetector Brasil", detalhe: "WhatsApp", url: "https://downdetector.com.br/fora-do-ar/whatsapp/" },
  { nome: "Downdetector Brasil", detalhe: "Instagram", url: "https://downdetector.com.br/fora-do-ar/instagram/" },
  { nome: "Downdetector Brasil", detalhe: "Facebook", url: "https://downdetector.com.br/fora-do-ar/facebook/" },
  { nome: "Downdetector EUA", detalhe: "Instagram", url: "https://downdetector.com/status/instagram/" },
  { nome: "Meta Status", detalhe: "status oficial (serviços para empresas)", url: "https://metastatus.com" },
  { nome: "Cloudflare Radar", detalhe: "quedas da internet no mundo", url: "https://radar.cloudflare.com/outage-center" },
];
