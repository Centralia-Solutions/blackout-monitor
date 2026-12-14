#!/usr/bin/env node
/**
 * Recorta as folhas de avatares do chat (geradas no Flow) em public/avatares/avatar-<id>.png e valida.
 *
 * Uso (da raiz do projeto):
 *   node tools/avatares/fatiar.mjs folha1.png folha2.png   # recorta, valida e monta a prévia
 *   node tools/avatares/fatiar.mjs --check                  # só valida o que está em public/avatares
 *   node tools/avatares/fatiar.mjs --trocar golfinho=golfinho.jpg   # troca um bicho por imagem avulsa quadrada
 *
 * Folhas: proporção 4:3, grade de 4 colunas × 3 linhas, células quadradas, sem margem externa.
 * A ordem das células (esquerda→direita, cima→baixo) segue ANIMAIS em src/lib/chat/personagens.ts:
 * folha 1 = 12 primeiros, folha 2 = 12 seguintes.
 *
 * Por que cada regra:
 *  - O site mostra o avatar num círculo (border-radius 50%) de 24 a 36 px; salvamos 128 px (cabe a 2x/3x
 *    com folga) e o bicho tem de caber no círculo inscrito: o que estiver nos cantos some.
 *  - Geradores de imagem não respeitam a grade ao pixel: cortamos cada célula com uma folga (RECUO) para
 *    descartar as linhas divisórias e o deslize de alguns px entre células.
 *  - A validação reprova célula vazia (pouca variação), canto igual ao centro (bicho ausente ou cortado)
 *    e bicho vazando para fora do círculo (cantos com muito "desenho").
 * Depois de aprovar a prévia, troque AVATARES_PRONTOS para true em personagens.ts.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const RAIZ = process.cwd();
const require = createRequire(path.join(RAIZ, "package.json"));
const sharp = require("sharp");

const DESTINO = path.join(RAIZ, "public", "avatares");
const PREVIA = path.join(RAIZ, "tools", "avatares", "previa.png");
const COLS = 4, LINHAS = 3, LADO = 128;
const RECUO = 0.05; // 5% de cada lado da célula fica de fora (divisórias e deslize da grade)

function animais() {
  const src = fs.readFileSync(path.join(RAIZ, "src", "lib", "chat", "personagens.ts"), "utf8");
  const bloco = src.slice(src.indexOf("ANIMAIS = ["), src.indexOf("] as const"));
  return [...bloco.matchAll(/\["([a-z-]+)", "([^"]+)"\]/g)].map((m) => ({ id: m[1], nome: m[2] }));
}

async function recortar(folha, lista) {
  const img = sharp(folha);
  const { width: W, height: H } = await img.metadata();
  const proporcao = W / H;
  if (Math.abs(proporcao - 4 / 3) > 0.04) console.warn(`aviso: ${path.basename(folha)} tem proporção ${proporcao.toFixed(3)} (esperado 1,333 = 4:3)`);
  const cw = W / COLS, ch = H / LINHAS;
  for (let i = 0; i < lista.length; i++) {
    const c = i % COLS, l = Math.floor(i / COLS);
    const lado = Math.floor(Math.min(cw, ch) * (1 - 2 * RECUO));
    const left = Math.round(c * cw + (cw - lado) / 2), top = Math.round(l * ch + (ch - lado) / 2);
    await sharp(folha)
      .extract({ left, top, width: lado, height: lado })
      .resize(LADO, LADO, { kernel: "lanczos3" })
      .png({ palette: true, quality: 90, effort: 10, compressionLevel: 9 })
      .toFile(path.join(DESTINO, `avatar-${lista[i].id}.png`));
  }
}

/** Erros de um avatar (vazio = ok). */
async function validar(arq) {
  const erros = [];
  const { data, info } = await sharp(arq).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== LADO || info.height !== LADO) erros.push(`tamanho ${info.width}x${info.height} != ${LADO}`);
  const px = (x, y) => { const o = (y * info.width + x) * 3; return [data[o], data[o + 1], data[o + 2]]; };
  const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  // variação geral: célula vazia ou só fundo
  const ls = []; for (let y = 0; y < LADO; y += 2) for (let x = 0; x < LADO; x += 2) ls.push(lum(px(x, y)));
  const media = ls.reduce((s, v) => s + v, 0) / ls.length;
  const desvio = Math.sqrt(ls.reduce((s, v) => s + (v - media) ** 2, 0) / ls.length);
  if (desvio < 18) erros.push(`pouca variação (desvio ${desvio.toFixed(1)}): célula vazia ou só fundo?`);
  // fundo = média dos 4 cantos; o centro tem de ser diferente (o bicho está lá)
  const k = 6, cantos = [px(k, k), px(LADO - 1 - k, k), px(k, LADO - 1 - k), px(LADO - 1 - k, LADO - 1 - k)];
  const fundo = [0, 1, 2].map((i) => cantos.reduce((s, c) => s + c[i], 0) / 4);
  if (dist(px(LADO / 2, LADO / 2), fundo) < 40) erros.push("centro igual ao fundo: bicho ausente ou deslocado");
  // fora do círculo inscrito deve haver quase só fundo (o círculo do site corta o resto)
  let fora = 0, vaza = 0;
  for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) {
    const r = Math.hypot(x - LADO / 2 + 0.5, y - LADO / 2 + 0.5);
    if (r > LADO / 2) { fora++; if (dist(px(x, y), fundo) > 60) vaza++; }
  }
  if (vaza / fora > 0.25) erros.push(`${Math.round((vaza / fora) * 100)}% dos cantos têm desenho: o bicho passa do círculo e vai ser cortado`);
  return erros;
}

async function previa(lista) {
  const T = 96, P = 12, cols = 6, linhas = Math.ceil(lista.length / cols);
  const W = cols * (T + P) + P, H = linhas * (T + P + 20) + P;
  const mascara = Buffer.from(`<svg width="${T}" height="${T}"><circle cx="${T / 2}" cy="${T / 2}" r="${T / 2}" fill="#fff"/></svg>`);
  const camadas = [];
  for (let i = 0; i < lista.length; i++) {
    const arq = path.join(DESTINO, `avatar-${lista[i].id}.png`);
    if (!fs.existsSync(arq)) continue;
    const x = P + (i % cols) * (T + P), y = P + Math.floor(i / cols) * (T + P + 20);
    const redondo = await sharp(arq).resize(T, T).composite([{ input: mascara, blend: "dest-in" }]).png().toBuffer();
    camadas.push({ input: redondo, left: x, top: y });
    camadas.push({ input: Buffer.from(`<svg width="${T}" height="18"><text x="${T / 2}" y="13" font-family="sans-serif" font-size="12" fill="#B4C0D4" text-anchor="middle">${lista[i].nome}</text></svg>`), left: x, top: y + T + 2 });
  }
  await sharp({ create: { width: W, height: H, channels: 4, background: "#0A1A30" } }).composite(camadas).png().toFile(PREVIA);
}

const args = process.argv.slice(2);
const lista = animais();
if (lista.length !== 2 * COLS * LINHAS) console.warn(`aviso: ${lista.length} animais em personagens.ts; as folhas têm ${2 * COLS * LINHAS} células`);
fs.mkdirSync(DESTINO, { recursive: true });
const iTroca = args.indexOf("--trocar");
if (iTroca >= 0) {
  const [id, arq] = (args[iTroca + 1] ?? "").split("=");
  if (!lista.some((a) => a.id === id) || !arq || !fs.existsSync(arq)) { console.error("use --trocar <id>=<imagem>, com um id de ANIMAIS"); process.exit(2); }
  const { width: w, height: h } = await sharp(arq).metadata();
  const lado = Math.min(w, h);
  await sharp(arq).extract({ left: Math.floor((w - lado) / 2), top: Math.floor((h - lado) / 2), width: lado, height: lado })
    .resize(LADO, LADO, { kernel: "lanczos3" }).png({ palette: true, quality: 90, effort: 10, compressionLevel: 9 }).toFile(path.join(DESTINO, `avatar-${id}.png`));
  args.splice(iTroca, 2, "--check");
}
if (!args.includes("--check")) {
  const folhas = args.filter((a) => !a.startsWith("--"));
  if (folhas.length !== 2) { console.error("informe as 2 folhas: node tools/avatares/fatiar.mjs folha1.png folha2.png"); process.exit(2); }
  await recortar(folhas[0], lista.slice(0, 12));
  await recortar(folhas[1], lista.slice(12, 24));
}
let falhas = 0;
for (const a of lista) {
  const arq = path.join(DESTINO, `avatar-${a.id}.png`);
  const erros = fs.existsSync(arq) ? await validar(arq) : ["arquivo ausente"];
  console.log(`${erros.length ? "ERRO" : "ok  "} avatar-${a.id}.png  (${a.nome})`);
  for (const e of erros) console.log(`      - ${e}`);
  falhas += erros.length > 0;
}
await previa(lista);
console.log(`\nprévia: ${path.relative(RAIZ, PREVIA)}  ·  ${lista.length - falhas}/${lista.length} ok`);
process.exit(falhas ? 1 : 0);
