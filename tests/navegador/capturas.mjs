/* Gera as capturas de tela do README e do GUIA-COMPLETO (docs/img/*.png) com o app de verdade num Chrome de celular.
   Usa o mesmo servidor dos testes no navegador (proxy de verdade; GitHub e Gemini de mentira), então nada real aparece nas imagens.
   São 7 imagens: arquivos, chat, ate-chip, ate-tarefas, ate-pr, ajustes e video.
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
  /* a tela guiada do primeiro acesso cobre a interface inteira: fecha, como a pessoa faria.
     Sem isso o clique seguinte não chega ao elemento (a guia intercepta o toque). */
  const fecharGuia = pg.locator('#guia-fechar');
  if (
    await fecharGuia.waitFor({ state: 'visible', timeout: 5000 }).then(
      () => true,
      () => false
    )
  ) {
    await fecharGuia.click();
    await pg.locator('#guia').waitFor({ state: 'hidden', timeout: 5000 });
  }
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

  /* modo 🔁 Até terminar: chip ligado, rodada com a lista de tarefas e o card final do PR.
     A IA falsa entrega o placar na rodada 1 e conclui na rodada 2, sem arquivos. */
  await pg.locator('#ateb').click();
  await pg.locator('#ateb', { hasText: 'ligado' }).waitFor();
  /* o chip fica cortado na borda direita da fileira (que rola e tem scroll-snap: rolar só o bastante
     volta ao ponto anterior). Rola até a borda esquerda dele ficar na borda da fileira, que é um ponto de snap. */
  await pg.evaluate(() => {
    const c = document.getElementById('chips'),
      b = document.getElementById('ateb');
    if (c && b) c.scrollLeft += b.getBoundingClientRect().left - c.getBoundingClientRect().left;
  });
  await pg.waitForTimeout(400);
  await pg.locator('#toast-x').click();
  await pg.screenshot({ path: path.join(DEST, 'ate-chip.png') });

  const fence = '```';
  alvo.ia.espera = 150; /* devagar, para fotografar a lista de tarefas enquanto a resposta chega */
  alvo.ia.fila.push(
    fence +
      'tarefas\n[>] Colocar o placar no jogo\n[ ] Conferir a entrega\n' +
      fence +
      '\n' +
      fence +
      'file:jogo.js\nlet pontos = 0;\nconst placar = document.createElement("div");\nplacar.id = "placar";\ndocument.body.append(placar);\n\nfunction pular() {\n  pontos++;\n  placar.textContent = "Pontos: " + pontos;\n}\n' +
      fence,
    fence +
      'tarefas\n[x] Colocar o placar no jogo\n[x] Conferir a entrega\n' +
      fence +
      '\nPlacar no canto da tela e conferido na prévia.\n✅ TAREFA CONCLUÍDA'
  );
  await pg.locator('#ta').fill('Coloque um placar de pontos no jogo');
  await pg.locator('#snd').click();
  /* espera a lista de tarefas chegar inteira (ainda no meio da rodada: a IA continua escrevendo o arquivo).
     Fotografa na hora: o aviso do chip já foi fechado na cena anterior, e qualquer espera rola a tela para baixo. */
  await pg.locator('.card.tarefas', { hasText: 'Conferir a entrega' }).waitFor();
  await pg.screenshot({ path: path.join(DEST, 'ate-tarefas.png') });

  /* o fim do modo: o card do PR com Ver prévia, Aceitar (merge) e Fechar */
  await pg.locator('button[data-a=mergepr]').waitFor({ timeout: 30000 });
  await pg.locator('#msgs', { hasText: /Até terminar: a IA concluiu/ }).waitFor({ timeout: 15000 });
  await pg.evaluate(() => {
    const m = document.getElementById('msgs'),
      alvo = [...m.querySelectorAll('*')].find(
        e => e.children.length === 0 && /Até terminar: a IA concluiu/.test(e.textContent || '')
      );
    if (alvo) m.scrollTop += alvo.getBoundingClientRect().top - m.getBoundingClientRect().top - 12;
  });
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: path.join(DEST, 'ate-pr.png') });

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
