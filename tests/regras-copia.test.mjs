// As regras do vídeo existem em duas cópias: js/video-regras.js (o app confere o pedido antes de mandar)
// e motor/scripts/regras.mjs no repositório meus-videos (o GitHub Actions confere de novo antes de gerar o vídeo).
// Este teste baixa a cópia do meus-videos (repositório público) e confere se o código é igual ao do app.
// Só o comentário do começo de cada arquivo pode ser diferente.
// Se ficar vermelho: copie o arquivo que você mudou por último para o outro repositório (mantendo o comentário de cada um).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL_VIDEOS =
  'https://raw.githubusercontent.com/cslucas106/meus-videos/main/motor/scripts/regras.mjs';

/** Tira o comentário do começo: o código começa no primeiro export. */
const codigo = texto => {
  const i = texto.indexOf('export ');
  assert.ok(i >= 0, 'o arquivo de regras não tem nenhum export');
  return texto.slice(i).replace(/\r\n/g, '\n');
};

test('regras do vídeo: a cópia do app é igual à do meus-videos', async t => {
  let remoto;
  try {
    const r = await fetch(URL_VIDEOS, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    remoto = await r.text();
  } catch (e) {
    // Sem internet (no computador, por exemplo) o teste é pulado; no GitHub Actions a internet existe.
    if (process.env.CI)
      throw new Error(`não consegui baixar as regras do meus-videos: ${e.message}`);
    t.skip(`sem acesso ao meus-videos (${e.message})`);
    return;
  }
  const local = codigo(fs.readFileSync(path.join(RAIZ, 'js/video-regras.js'), 'utf8'));
  const dele = codigo(remoto);
  if (local === dele) return;
  const a = local.split('\n');
  const b = dele.split('\n');
  let n = 0;
  while (n < a.length && a[n] === b[n]) n++;
  assert.fail(
    'js/video-regras.js e meus-videos/motor/scripts/regras.mjs estão diferentes.\n' +
      `Primeira diferença (linha ${n + 1} contando do primeiro export):\n` +
      `  app:         ${a[n] ?? '(fim do arquivo)'}\n` +
      `  meus-videos: ${b[n] ?? '(fim do arquivo)'}`
  );
});
