/* Tornar um app gerado instalável no celular (PWA dos apps do usuário). */
/* Tornar um app instalável no celular (PWA) */
import { $, estado, gh, logErr, readFile, toast } from './base.js';
import { pickFile } from './anexos.js';
import { commitTree } from './arquivos.js';
import { pergunta } from './dialogos.js';
import { APPIDX } from './pagina-inicial.js';
import { sheet } from './sheet.js';
import { desenhaArquivos } from './lista-arquivos.js';
function pwaPick() {
  const d = [
    ...new Set(estado.tree.filter(x => APPIDX.test(x.path)).map(x => x.path.split('/')[0]))
  ].sort();
  if (!d.length) return toast('Nenhum app encontrado (uma pasta com index.html).', 6000);
  sheet(
    'Qual app tornar instalável?',
    d.map(x => ({ t: x + '/', s: 'cria ícone, manifest e tela cheia', d: x })),
    i => pwaAsk(i.d)
  );
}
function pwaIcon(sz, ch) {
  const c = document.createElement('canvas');
  c.width = c.height = sz;
  const x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')),
    g = x.createLinearGradient(0, 0, sz, sz);
  g.addColorStop(0, '#10b981');
  g.addColorStop(1, '#6366f1');
  x.fillStyle = g;
  x.fillRect(0, 0, sz, sz);
  x.fillStyle = '#fff';
  x.font = '700 ' + Math.round(sz * 0.5) + 'px system-ui,sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(ch, sz / 2, sz * 0.53);
  return c.toDataURL('image/png').split(',')[1];
}
/* sw.js dos apps instalados: tenta a internet primeiro (o app sempre atualiza) e, sem internet, abre a cópia guardada */
const PWA_SW_OLD = [
  'self.addEventListener("install",()=>self.skipWaiting());\nself.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));\n',
  'self.addEventListener("fetch",()=>{});\n'
].join('');
const PWA_SW =
  [
    'const C="pc-"+self.registration.scope;',
    'self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(["./","./index.html"])).catch(()=>{}).then(()=>self.skipWaiting()))});',
    'self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));',
    'self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET"||!/^https?:/.test(r.url))return;',
    ' e.respondWith(fetch(r).then(x=>{if(x&&(x.ok||x.type==="opaque")&&x.status!==206){const k=x.clone();caches.open(C).then(c=>c.put(r,k)).catch(()=>{})}return x}).catch(()=>caches.open(C).then(c=>c.match(r,{ignoreSearch:true}).then(m=>m||(r.mode==="navigate"?c.match("./index.html"):undefined)))))});'
  ].join('\n') + '\n';
function pwaSwKind(old) {
  if (old == null) return 'none';
  const n = t => String(t).replace(/\s+/g, '');
  return n(old) === n(PWA_SW_OLD) ? 'old' : n(old) === n(PWA_SW) ? 'new' : 'other';
}
/* Escolher o ícone: automático (inicial do título) ou uma imagem do celular. O seletor de arquivo abre direto do toque na lista, como o clipe de anexo */
function pwaAsk(d, btn) {
  sheet(
    'Ícone de "' + d + '/"',
    [
      { t: '🎨 Ícone automático', s: 'a inicial do título sobre um fundo colorido', k: 'a' },
      {
        t: '🖼 Escolher uma imagem',
        s: 'foto ou logo do celular (vira quadrado, cortando o centro)',
        k: 'i'
      }
    ],
    i => {
      if (i.k === 'i')
        pickFile('image/*', false, f => {
          if (f[0]) pwaApp(d, btn, f[0]);
        });
      else pwaApp(d, btn);
    }
  );
}
function pwaLoad(file) {
  return new Promise((ok, no) => {
    const u = URL.createObjectURL(file),
      im = new Image();
    im.onload = () => {
      URL.revokeObjectURL(u);
      ok(im);
    };
    im.onerror = () => {
      URL.revokeObjectURL(u);
      no(Error('Não consegui abrir essa imagem. Tente outra (JPG, PNG ou WebP).'));
    };
    im.src = u;
  });
}
function pwaImg(im, sz) {
  const c = document.createElement('canvas');
  c.width = c.height = sz;
  const x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')),
    w = im.naturalWidth || im.width,
    h = im.naturalHeight || im.height,
    m = Math.min(w, h);
  x.fillStyle = '#0d1117';
  x.fillRect(0, 0, sz, sz);
  x.drawImage(im, (w - m) / 2, (h - m) / 2, m, m, 0, 0, sz, sz);
  return c.toDataURL('image/png').split(',')[1];
}
async function pwaApp(d, btn, imgFile) {
  if (!estado.repo || !estado.branch) return toast('Escolha repositório e branch.');
  if (btn) btn.disabled = true;
  try {
    toast('Lendo ' + d + '/index.html…', 60000);
    const h = await readFile(d + '/index.html');
    $('#toast').style.display = 'none';
    if (/rel=["']manifest["']/i.test(h)) {
      let old = null;
      try {
        old = await readFile(d + '/sw.js');
      } catch (e) {
        if (!e || e.st !== 404) logErr('ler sw.js', e);
      }
      const k = pwaSwKind(old);
      if (k === 'old') {
        if (
          !(await pergunta(
            'Este app já é instalável, mas o sw.js dele é a versão antiga (não abre sem internet). Atualizar só o sw.js para abrir também offline? É um commit na branch ' +
              estado.branch +
              '.',
            { sim: 'Atualizar sw.js' }
          ))
        )
          return;
        toast('Atualizando o sw.js…', 60000);
        await commitTree(
          [{ path: d + '/sw.js', mode: '100644', type: 'blob', content: PWA_SW }],
          'AI: sw.js offline em ' + d
        );
        return toast(
          'Pronto! Abra o app com internet uma vez (para guardar a cópia); depois ele abre também sem internet.',
          12000
        );
      }
      return toast(
        k === 'new'
          ? 'Esse app já abre sem internet. Nada foi alterado.'
          : 'Esse app já tem um manifest. Nada foi alterado.',
        6000
      );
    }
    if (!/<head[^>]*>/i.test(h))
      return toast('Esse index.html não tem <head>. Peça à IA para corrigir antes.', 7000);
    if (
      !(await pergunta(
        'Tornar "' +
          d +
          ('/" instalável? Cria manifest.webmanifest, icon-192.png, icon-512.png e sw.js na pasta e acrescenta linhas no <head>' +
            ' do index.html. É um commit na branch ') +
          estado.branch +
          '.',
        { sim: 'Tornar instalável' }
      ))
    )
      return;
    const m = h.match(/<title[^>]*>([\s\S]*?)<\/title>/i),
      ti = (m && m[1].trim().replace(/\s+/g, ' ')) || d,
      ch = [...ti][0].toUpperCase();
    toast('Criando ícone e arquivos…', 60000);
    const bl = async data =>
      (
        await (
          await gh(`/repos/${estado.repo}/git/blobs`, {
            method: 'POST',
            body: JSON.stringify({ content: data, encoding: 'base64' })
          })
        ).json()
      ).sha;
    let i192, i512;
    if (imgFile) {
      const im = await pwaLoad(imgFile);
      i192 = pwaImg(im, 192);
      i512 = pwaImg(im, 512);
    } else {
      i192 = pwaIcon(192, ch);
      i512 = pwaIcon(512, ch);
    }
    const s1 = await bl(i192),
      s2 = await bl(i512);
    const mf = {
      name: ti,
      short_name: ti.slice(0, 12),
      display: 'standalone',
      orientation: 'portrait',
      start_url: './',
      scope: './',
      background_color: '#0d1117',
      theme_color: '#0d1117',
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
      ]
    };
    const sw = PWA_SW;
    const tags =
      '\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icon-192.png">' +
      '\n<link rel="apple-touch-icon" href="icon-192.png">\n' +
      (/name=["']theme-color["']/i.test(h) ? '' : '<meta name="theme-color" content="#0d1117">\n') +
      '<meta name="mobile-web-app-capable" content="yes">\n<script>if("serviceWorker"in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{})<\/script>\n';
    const nh = h.replace(/<head[^>]*>/i, x => x + tags);
    await commitTree(
      [
        {
          path: d + '/manifest.webmanifest',
          mode: '100644',
          type: 'blob',
          content: JSON.stringify(mf, null, 2) + '\n'
        },
        { path: d + '/icon-192.png', mode: '100644', type: 'blob', sha: s1 },
        { path: d + '/icon-512.png', mode: '100644', type: 'blob', sha: s2 },
        { path: d + '/sw.js', mode: '100644', type: 'blob', content: sw },
        { path: d + '/index.html', mode: '100644', type: 'blob', content: nh }
      ],
      'AI: tornar ' + d + ' instalável'
    );
    ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'sw.js'].forEach(n => {
      if (!estado.tree.some(x => x.path === d + '/' + n))
        estado.tree.push({ path: d + '/' + n, type: 'blob' });
    });
    desenhaArquivos();
    toast(
      'Pronto! Em cerca de 1 minuto abra o app no navegador e use ⋮ → Instalar app (ou Adicionar à tela inicial).',
      12000
    );
  } catch (e) {
    toast(e.message, 8000);
  } finally {
    if (btn) btn.disabled = false;
  }
}

export { pwaPick, pwaIcon, PWA_SW_OLD, PWA_SW, pwaSwKind, pwaAsk, pwaLoad, pwaImg, pwaApp };
