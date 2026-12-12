/* Gera os PNGs do ícone do app a partir da fonte vetorial icon.svg (AV-041).
   Uso: node ferramentas/gerar-icones.mjs [pasta-de-saida]
   Sem dependências: lê as formas do icon.svg (rect arredondado, paths em polilinha
   com traço redondo e círculo), rasteriza com superamostragem e escreve PNG.
   Saídas: icon-192.png, icon-512.png e icon-maskable-512.png (fundo até a borda,
   desenho dentro da zona segura do maskable). Os PNGs antigos continuam no
   histórico do Git: para voltar, restaure-os de um commit anterior. */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SAIDA = process.argv[2] ? path.resolve(process.argv[2]) : RAIZ;
const svg = fs.readFileSync(path.join(RAIZ, 'icon.svg'), 'utf8');

const cor = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const num = (txt, nome) => Number((txt.match(new RegExp(nome + '="([\\d.]+)"')) || [])[1]);
const rectTxt = (svg.match(/<rect[^>]*>/) || [''])[0];
const fundo = {
  rx: num(rectTxt, 'rx') || 0,
  cor: cor((rectTxt.match(/fill="(#[0-9a-fA-F]{6})"/) || [])[1])
};
const tracos = [...svg.matchAll(/<path d="([^"]+)"[^>]*stroke="(#[0-9a-fA-F]{6})" stroke-width="([\d.]+)"/g)].map(m => ({
  pontos: [...m[1].matchAll(/[ML]\s*([\d.]+)\s+([\d.]+)/g)].map(p => [Number(p[1]), Number(p[2])]),
  cor: cor(m[2]),
  largura: Number(m[3])
}));
const circTxt = (svg.match(/<circle[^>]*>/) || [''])[0];
const circulo = {
  cx: num(circTxt, 'cx'),
  cy: num(circTxt, 'cy'),
  r: num(circTxt, 'r'),
  cor: cor((circTxt.match(/fill="(#[0-9a-fA-F]{6})"/) || [])[1])
};
if (!fundo.cor || !tracos.length || !circulo.r) throw new Error('icon.svg fora do formato esperado');

const distSeg = (x, y, [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
};

/* Cor de um ponto no espaço 512×512; maskable = fundo quadrado até a borda. */
function amostra(x, y, maskable) {
  const rx = maskable ? 0 : fundo.rx;
  const dentro =
    x >= 0 && x < 512 && y >= 0 && y < 512 &&
    (rx === 0 ||
      (x >= rx && x < 512 - rx) ||
      (y >= rx && y < 512 - rx) ||
      Math.hypot(x - Math.max(rx, Math.min(512 - rx, x)), y - Math.max(rx, Math.min(512 - rx, y))) <= rx);
  if (!dentro) return [0, 0, 0, 0];
  let c = fundo.cor;
  for (const t of tracos)
    for (let i = 0; i + 1 < t.pontos.length; i++)
      if (distSeg(x, y, t.pontos[i], t.pontos[i + 1]) <= t.largura / 2) c = t.cor;
  if (Math.hypot(x - circulo.cx, y - circulo.cy) <= circulo.r) c = circulo.cor;
  return [...c, 255];
}

function rasteriza(tamanho, maskable) {
  const SS = 4; // superamostragem por eixo
  const px = Buffer.alloc(tamanho * tamanho * 4);
  for (let j = 0; j < tamanho; j++)
    for (let i = 0; i < tamanho; i++) {
      const soma = [0, 0, 0, 0];
      for (let sj = 0; sj < SS; sj++)
        for (let si = 0; si < SS; si++) {
          const c = amostra(((i + (si + 0.5) / SS) / tamanho) * 512, ((j + (sj + 0.5) / SS) / tamanho) * 512, maskable);
          for (let k = 0; k < 4; k++) soma[k] += c[k];
        }
      const o = (j * tamanho + i) * 4;
      for (let k = 0; k < 4; k++) px[o + k] = Math.round(soma[k] / (SS * SS));
    }
  return px;
}

const CRC = (() => {
  const tab = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tab[n] = c >>> 0;
  }
  return buf => {
    let c = 0xffffffff;
    for (const b of buf) c = tab[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
})();
function bloco(tipo, dados) {
  const cab = Buffer.alloc(8);
  cab.writeUInt32BE(dados.length, 0);
  cab.write(tipo, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(CRC(Buffer.concat([cab.subarray(4), dados])), 0);
  return Buffer.concat([cab, dados, crc]);
}
function png(tamanho, maskable) {
  const px = rasteriza(tamanho, maskable);
  const linhas = Buffer.alloc(tamanho * (tamanho * 4 + 1));
  for (let j = 0; j < tamanho; j++) px.copy(linhas, j * (tamanho * 4 + 1) + 1, j * tamanho * 4, (j + 1) * tamanho * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tamanho, 0);
  ihdr.writeUInt32BE(tamanho, 4);
  ihdr[8] = 8; // bits por canal
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    bloco('IHDR', ihdr),
    bloco('IDAT', zlib.deflateSync(linhas, { level: 9 })),
    bloco('IEND', Buffer.alloc(0))
  ]);
}

fs.mkdirSync(SAIDA, { recursive: true });
for (const [nome, tamanho, maskable] of [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true]
]) {
  fs.writeFileSync(path.join(SAIDA, nome), png(tamanho, maskable));
  console.log(nome, tamanho + 'x' + tamanho);
}
