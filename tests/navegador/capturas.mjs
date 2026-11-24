/* Gera as capturas de tela do README (docs/img/*.png) com o app de verdade num Chrome de celular.
   Usa o mesmo servidor dos testes no navegador (proxy de verdade; GitHub e Gemini de mentira), então nada real aparece nas imagens.
   Rodar: PLAYWRIGHT_MODULE=... node tests/navegador/capturas.mjs   (CHROME_PATH opcional, como nos testes) */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { criaGitHub } from './github-falso.mjs';
import { iniciaServidor, iaFalsa, SENHA } from './servidor.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const DEST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/img');
fs.mkdirSync(DEST, { recursive: true });

const alvo = {
  github: criaGitHub({
    dono: 'voce',
    repo: 'meu-jogo',
    arquivos: {
      'index.html':
        '<!DOCTYPE html><title>Jogo</title><canvas id="c"></canvas><script src="jogo.js"></script>',
      'jogo.js': 'let pontos = 0;\nfunction pular() {}\n',
      'estilo.css': 'body { margin: 0 }',
      'README.md': '# Meu jogo'
    }
  }),
  ia: iaFalsa()
};
const srv = await iniciaServidor(alvo);
const nav = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}
);
const ctx = await nav.newContext({
  viewport: { width: 390, height: 780 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'pt-BR'
});
const pg = await ctx.newPage();
try {
  await pg.goto(srv.url);
  await pg.locator('#pwd-i').fill(SENHA);
  await pg.locator('#pwd-f button[type=submit]').click();
  await pg.locator('#ready', { hasText: 'Agente pronto' }).waitFor();
  await pg.locator('#repoBtn').click();
  await pg.locator('#sh-l .it', { hasText: 'voce/meu-jogo' }).click();
  await pg.locator('#sh-l .it b', { hasText: /^main$/ }).click();
  await pg.locator('nav [data-tab=files]').click();
  await pg.locator('#fl input[data-p="jogo.js"]').check();
  await pg.screenshot({ path: path.join(DEST, 'arquivos.png') });

  await pg.locator('nav [data-tab=chat]').click();
  alvo.ia.espera = 5;
  alvo.ia.fila.push(
    'Pronto! Coloquei o **placar** no canto da tela e a função `pular()` agora soma pontos.\n' +
      '```file:jogo.js\nlet pontos = 0;\nconst placar = document.createElement("div");\nplacar.id = "placar";\ndocument.body.append(placar);\n\nfunction pular() {\n  pontos++;\n  placar.textContent = "Pontos: " + pontos;\n}\n```\n' +
      'Toque em **👁 Ver prévia** para testar antes de enviar.'
  );
  await pg.locator('#ta').fill('Mostre um placar de pontos no jogo');
  await pg.locator('#snd').click();
  await pg.locator('button[data-a=commit]').last().waitFor();
  await pg.locator('#msgs', { hasText: /✅ Autoverificação/ }).waitFor({ timeout: 15000 });
  /* rola para o pedido ficar no alto da tela, com a resposta e o card logo abaixo */
  await pg.evaluate(() => {
    const m = document.getElementById('msgs'),
      alvo = [...m.querySelectorAll('*')].find(
        e => e.children.length === 0 && /placar de pontos/.test(e.textContent || '')
      );
    if (alvo) m.scrollTop += alvo.getBoundingClientRect().top - m.getBoundingClientRect().top - 12;
  });
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: path.join(DEST, 'chat.png') });

  await pg.locator('nav [data-tab=set]').click();
  await pg.locator('.aj-top').waitFor();
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: path.join(DEST, 'ajustes.png') });

  /* modo Vídeo: a gaveta com as seções recolhidas e a trilha aberta no ＋ */
  await pg.locator('#modoBtn').click();
  await pg.locator('#sh-l .it', { hasText: 'Vídeo' }).click();
  await pg.locator('#vped').fill('A população das capitais do Nordeste no Censo 2022');
  await pg.locator('[data-v=sec][data-s=trilha]').click();
  await pg.locator('[data-v=mais][data-g=musica]').click();
  /* o aviso do repositório de vídeos (que não existe no GitHub de mentira) não entra na imagem */
  await pg.evaluate(() => {
    const a = document.getElementById('vaviso');
    if (a) a.remove();
    const s = document.querySelector('[data-s=modelo]');
    if (s) s.scrollIntoView({ block: 'start' });
  });
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: path.join(DEST, 'video.png') });
  console.log('capturas em', DEST);
} finally {
  await nav.close();
  await srv.fecha();
}
