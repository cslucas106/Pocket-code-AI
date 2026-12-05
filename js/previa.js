/* Prévia isolada (iframe) e execução escondida: previewDoc, showPreview, hiddenRun, webBlocks, checkSet. */
/* Prévia e Pull Requests */
import { $, blocos, estado, gh, html, logErr, readFile, toast } from './base.js';
import { ic } from './icones.js';
import { applyPairs, parsePatch } from './patch.js';
import { siteUrl } from './entrega-projeto.js';
const PVSHIM =
  '<script>try{addEventListener("load",()=>{try{parent.postMessage({pcload:1},"*")}catch(x){}})}catch(e){}try{(()=>{let ativo=false,selecionado=null,contorno="",estiloOriginal=null;const enviar=d=>{try{parent.postMessage(d,"*")}catch(e){}};const cor=c=>{const m=/^rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/.exec(c||"");return m?"#"+[m[1],m[2],m[3]].map(x=>(+x).toString(16).padStart(2,"0")).join(""):"#ffffff"};const dados=e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return{tag:e.tagName.toLowerCase(),id:e.id||"",classes:String(e.className&&e.className.baseVal||e.className||"").slice(0,180),texto:(e.innerText||e.textContent||"").trim().slice(0,180),largura:Math.round(r.width),altura:Math.round(r.height),cor:cor(s.color),fundo:cor(s.backgroundColor),fonte:parseFloat(s.fontSize)||16,padding:parseFloat(s.paddingTop)||0,raio:parseFloat(s.borderRadius)||0,width:Math.round(r.width/(e.parentElement&&e.parentElement.getBoundingClientRect().width||r.width||1)*100)}};const restaurar=()=>{if(selecionado){selecionado.style.outline=contorno;selecionado.removeAttribute("data-pc-selected")}selecionado=null};addEventListener("message",ev=>{if(ev.source!==parent||!ev.data)return;const d=ev.data;if(d.pciMode!==undefined){ativo=!!d.pciMode;if(!ativo)restaurar();document.documentElement.style.cursor=ativo?"crosshair":"";return}if(d.pciApply&&selecionado){const v=d.pciApply,s=selecionado.style;for(const k of ["color","backgroundColor","fontSize","padding","borderRadius","width"])if(typeof v[k]==="string")s[k]=v[k];return}if(d.pciReset&&selecionado){if(estiloOriginal===null)selecionado.removeAttribute("style");else selecionado.setAttribute("style",estiloOriginal);contorno=selecionado.style.outline;selecionado.style.outline="2px solid #10b981";enviar({pciResetDone:dados(selecionado)});return}});document.addEventListener("click",e=>{if(!ativo)return;const el=e.target&&e.target.closest?e.target.closest("body *"):null;if(!el||el===document.body||el===document.documentElement)return;e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();restaurar();selecionado=el;estiloOriginal=el.getAttribute("style");contorno=el.style.outline;el.style.outline="2px solid #10b981";el.setAttribute("data-pc-selected","1");enviar({pciSelected:dados(el)})},true)})()}catch(e){}try{const mk=()=>{const d={};return{getItem:k=>k in d?d[k]:null,setItem:(k,v)=>{d[k]=String(v)},removeItem:k=>{delete d[k]},clear:()=>{for(const k in d)delete d[k]},key:i=>Object.keys(d)[i]||null,get length(){return Object.keys(d).length}}};for(const n of["localStorage","sessionStorage"])Object.defineProperty(window,n,{value:mk(),configurable:true})}catch(e){}try{addEventListener("error",e=>{try{parent.postMessage({pc:1,m:String(e.message||"Erro"),l:e.lineno||0},"*")}catch(x){}});addEventListener("unhandledrejection",e=>{try{const r=e.reason;parent.postMessage({pc:1,m:"Promessa rejeitada: "+String(r&&r.message||r),l:0},"*")}catch(x){}})}catch(e){}try{const fm=x=>{try{return x instanceof Error?x.name+": "+x.message:typeof x=="string"?x:x===undefined?"undefined":JSON.stringify(x)}catch(e){return String(x)}};for(const n of["log","info","warn","error","debug"]){const o=console[n];console[n]=(...a)=>{try{parent.postMessage({pclog:1,n:n,m:a.map(fm).join(" ").slice(0,500)},"*")}catch(e){}try{o.apply(console,a)}catch(e){}}}}catch(e){}<\/script>';
function caminhoLocal(base, url) {
  const u = String(url || '').split(/[?#]/, 1)[0];
  if (!u || /^(https?:)?\/\//i.test(u) || /^(\/|data:|blob:|#)/i.test(u)) return null;
  let partes = pastaDe(base).split('/').filter(Boolean);
  for (const p of u.split('/')) {
    let s = p;
    try { s = decodeURIComponent(p); } catch {}
    if (!s || s === '.') continue;
    if (s === '..') partes.pop();
    else partes.push(s);
  }
  return partes.join('/');
}
function previewDoc(files, main) {
  const get = u => {
    const path = caminhoLocal(main, u);
    if (!path) return null;
    const f = files.find(x => x.path === path);
    return f ? f.code.replace(/<\/script/gi, '<\\/script') : null;
  };
  let h = files.find(x => x.path === main).code;
  h = h.replace(/<link[^>]*href=["']([^"']+\.css)["'][^>]*>/gi, (m, u) => {
    const c = get(u);
    return c == null ? m : '<style>' + c + '</style>';
  });
  h = h.replace(/<script([^>]*?)\ssrc=["']([^"']+\.js)["']([^>]*)><\/script>/gi, (m, a, u, b) => {
    const c = get(u);
    return c == null ? m : '<script' + a + b + '>' + c + '<\/script>';
  });
  /* O quadro troca o marcador por URLs blob criadas dentro do próprio iframe isolado. */
  const assetShim = String.raw`<script>
(function(){
  const M = window.__PC_ASSETS__ || {};
  const norm = u => {
    try {
      const x = new URL(String(u), window.__PC_ASSET_BASE__ || document.baseURI);
      if (x.hostname !== 'pocketcode.invalid') return u;
      return M[decodeURIComponent(x.pathname.replace(/^\/+/, ''))] || u;
    } catch (e) {
      return u;
    }
  };
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url, ...args) {
    return open.call(this, method, norm(url), ...args);
  };
  const fetchOriginal = window.fetch;
  if (fetchOriginal) {
    window.fetch = function(input, ...args) {
      if (typeof input === 'string') return fetchOriginal.call(this, norm(input), ...args);
      if (input instanceof Request) {
        const url = norm(input.url);
        if (url !== input.url) return fetchOriginal.call(this, new Request(url, input), ...args);
      }
      return fetchOriginal.call(this, input, ...args);
    };
  }
  const fix = () => {
    document.querySelectorAll('[src],[href],[poster]').forEach(el => {
      for (const attr of ['src', 'href', 'poster']) {
        const value = el.getAttribute(attr);
        if (value) {
          const next = norm(value);
          if (next !== value) el.setAttribute(attr, next);
        }
      }
    });
    document.querySelectorAll('style,[style]').forEach(el => {
      const value = el.tagName === 'STYLE' ? el.textContent : el.getAttribute('style');
      if (!value) return;
      const next = value.replace(/url\((['"]?)([^'")]+)\1\)/gi, (m, q, url) => 'url(' + q + norm(url) + q + ')');
      if (el.tagName === 'STYLE') el.textContent = next;
      else el.setAttribute('style', next);
    });
  };
  document.addEventListener('DOMContentLoaded', fix);
})();
</script>`;
  const preparar = '<!--PC_ASSETS-->' + assetShim + PVSHIM;
  return /<head[^>]*>/i.test(h) ? h.replace(/<head[^>]*>/i, m => m + preparar) : preparar + h;
}
/* Carrega o app gerado num iframe: abre o documento previa-quadro.html (sem CSP) e manda o HTML por postMessage.
   (srcdoc herdaria o CSP da página principal e quebraria bibliotecas por CDN.) after() roda depois do envio. */
function pvLoad(fr, doc, after, assets = [], base = '') {
  fr.removeAttribute('srcdoc');
  fr.onload = () => {
    fr.onload = null;
    try {
      fr.contentWindow.postMessage({ pcdoc: doc, pcassets: assets, pcbase: base }, '*');
    } catch (e) {
      logErr('prévia (postMessage)', e);
    }
    if (after) after();
  };
  fr.src = 'previa-quadro.html?' + Date.now();
}
/* Jogo Phaser: a prévia resolve recursos estáticos que existem na branch ativa, dentro dos limites de tamanho e quantidade. O link do GitHub Pages continua disponível para conferência publicada. */
const PHASER =
  /(cdn\.jsdelivr\.net\/npm|unpkg\.com|cdnjs\.cloudflare\.com\/ajax\/libs)\/phaser|from\s*["']phaser["']|\bnew\s+Phaser\.Game\b|\bextends\s+Phaser\.Scene\b/;
/** @param {{code?: string}[]} files */
const usaPhaser = files => files.some(f => typeof f.code === 'string' && PHASER.test(f.code));
const ASSET_EXT = /\.(?:png|jpe?g|gif|webp|avif|svg|mp3|wav|ogg|m4a|aac|flac|mp4|webm|json|xml|fnt|bin|txt)(?:[?#].*)?$/i;
const ASSET_MAX = 4 * 1024 * 1024,
  ASSET_TOTAL = 12 * 1024 * 1024,
  ASSET_COUNT = 40;
/* Resolve recursos relativos à pasta do HTML; o endereço fictício nunca é requisitado à rede. */
function caminhoAsset(base, url) {
  const raw = String(url || '').trim();
  if (!raw || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(raw)) return null;
  try {
    const u = new URL(raw, 'https://pocketcode.invalid/' + pastaDe(base));
    if (u.hostname !== 'pocketcode.invalid') return null;
    return decodeURIComponent(u.pathname.replace(/^\/+/, ''));
  } catch {
    return null;
  }
}
/* Phaser recebe URLs de recursos em chamadas load.*; HTML e CSS também podem apontar para mídia local. */
function refsAssetsDe(files, main) {
  const out = new Set();
  const add = (base, url) => {
    if (!ASSET_EXT.test(String(url || ''))) return;
    const p = caminhoAsset(base, url);
    if (p) out.add(p);
  };
  for (const f of files) {
    const code = String(f.code || '');
    if (/\.js$/i.test(f.path)) {
      const chamadas = /(?:this\.)?load\.(?:image|images|audio|spritesheet|atlas|atlasXML|tilemapTiledJSON|json|xml|text|binary|svg|html|video)\s*\(([^)]{0,1600})\)/gi;
      let m;
      while ((m = chamadas.exec(code))) {
        const strings = /(['"])([^'"]+)\1/g;
        let v;
        while ((v = strings.exec(m[1]))) add(main, v[2]);
      }
    } else if (/\.css$/i.test(f.path)) {
      const urls = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
      let m;
      while ((m = urls.exec(code))) add(f.path, m[2]);
    } else if (/\.html?$/i.test(f.path)) {
      const attrs = /\b(?:src|href|poster)\s*=\s*(['"])([^'"]+)\1/gi;
      let m;
      while ((m = attrs.exec(code))) add(f.path, m[2]);
    }
  }
  return [...out];
}
/* Recursos do projeto são baixados pelo proxy autenticado; o token do GitHub nunca chega ao iframe. */
async function carregaAssetsPrevia(files, main) {
  if (!usaPhaser(files) || estado.free || !estado.repo || !estado.branch) return { assets: [], notas: [] };
  const candidatos = refsAssetsDe(files, main),
    assets = [],
    notas = [];
  let total = 0;
  for (const path of candidatos) {
    if (assets.length >= ASSET_COUNT) {
      notas.push('limite de ' + ASSET_COUNT + ' recursos atingido');
      break;
    }
    if (!estado.tree.some(x => x.path === path)) {
      notas.push(path + ' não encontrado na branch');
      continue;
    }
    try {
      const rota = '/repos/' + estado.repo + '/contents/' + path.split('/').map(encodeURIComponent).join('/') +
        '?ref=' + encodeURIComponent(estado.branch);
      const resposta = await gh(rota, { headers: { Accept: 'application/vnd.github.raw' } });
      const blob = await resposta.blob();
      if (!blob.size || blob.size > ASSET_MAX || total + blob.size > ASSET_TOTAL) {
        notas.push(path + ' excede o limite de tamanho da prévia');
        continue;
      }
      assets.push({ path, blob });
      total += blob.size;
    } catch (e) {
      logErr('prévia: carregar recurso ' + path, e);
      notas.push(path + ' não pôde ser carregado');
    }
  }
  return { assets, notas };
}
const baseAssetPrevia = main =>
  'https://pocketcode.invalid/' +
  pastaDe(main).split('/').filter(Boolean).map(encodeURIComponent).join('/') +
  (pastaDe(main) ? '/' : '');
estado.pvErrs = [];
estado.pvLog = [];
estado.pvFiles = [];
estado.pvPR = null;
async function showPreview(files, pr) {
  const f =
    files.find(x => /(^|\/)index\.html?$/i.test(x.path)) ||
    files.find(x => /\.html?$/i.test(x.path));
  if (!f) return toast('Nenhum HTML para pré-visualizar.');
  estado.pvErrs = [];
  estado.pvLog = [];
  estado.pvFiles = files;
  estado.pvPR = pr || null;
  $('#pve').classList.remove('on');
  $('#pvcb').innerHTML = html`${ic('console')}`;
  $('#pvcb').hidden = false;
  $('#pvc').textContent = '';
  $('#pvt').textContent = 'Prévia · ' + f.path;
  const ph = usaPhaser(files),
    u = /** @type {HTMLAnchorElement} */ ($('#pvphu'));
  /** @type {{ assets: { path: string, blob: Blob }[], notas: string[] }} */
  let recursos = { assets: [], notas: [] };
  try {
    recursos = await carregaAssetsPrevia(files, f.path);
  } catch (e) {
    logErr('prévia: carregar recursos Phaser', e);
    toast('Não consegui carregar alguns recursos locais do jogo. A prévia tentará abrir mesmo assim.', 7000);
  }
  if (recursos.notas.length) toast('Prévia Phaser: ' + recursos.notas.slice(0, 3).join('; ') + (recursos.notas.length > 3 ? '; e outros recursos' : ''), 8000);
  $('#pvph').classList.toggle('on', ph);
  u.hidden = !(ph && estado.repo && !estado.free);
  if (!u.hidden) u.href = siteUrl(files.map(x => x.path));
  pvLoad($('#pvf'), previewDoc(files, f.path), null, recursos.assets, baseAssetPrevia(f.path));
  $('#pvw').classList.add('on');
}
/* Prévia completa: a página pode usar .css/.js que não vieram nesta resposta (ex.: a IA corrigiu só o HTML e o CSS e o JavaScript do jogo
   ficou numa resposta anterior, sem commit). Para cada um que falta, previaCompleta procura (arquivoParaPrevia):
   1) no chat aberto: a versão mais recente entregue num bloco file:, com os blocos patch: seguintes aplicados por cima;
   2) na branch ativa (se o arquivo existe na árvore), com os patch: do chat aplicados por cima. Patch que não encaixa (por exemplo, já
      enviado ao GitHub) é pulado. Devolve {files, notas}; notas diz de onde veio cada arquivo, para o aviso na tela. */
const pastaDe = p => (p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '');
/* caminhos dos .css/.js LOCAIS que um HTML usa, já resolvidos a partir da pasta dele (endereço externo ou absoluto fica de fora: o navegador carrega sozinho) */
function refsDe(html, htmlPath) {
  const dir = pastaDe(htmlPath),
    out = [];
  let m;
  for (const re of [
    /<link[^>]*href=["']([^"']+\.css(?:[?#][^"']*)?)["'][^>]*>/gi,
    /<script[^>]*?\ssrc=["']([^"']+\.js(?:[?#][^"']*)?)["'][^>]*><\/script>/gi
  ])
    while ((m = re.exec(html))) {
      const p = caminhoLocal(htmlPath, m[1]);
      if (p) out.push(p);
    }
  return out;
}
/* Resposta sem HTML (ex.: a IA corrigiu só o CSS e o JS): acha o index.html da pasta desses arquivos ou das pastas acima, no chat aberto e
   na branch (arquivoParaPrevia). Só vale um HTML que use pelo menos um deles (o index.html da raiz, a página inicial, em geral não usa).
   Devolve {path, code, de} ou null. Usado pela prévia (previaCompleta) e pela autoverificação (checkSet). */
async function htmlQueUsa(paths) {
  const vistos = new Set();
  for (const p0 of paths) {
    let d = pastaDe(p0);
    for (;;) {
      const p = d + 'index.html';
      if (!vistos.has(p)) {
        vistos.add(p);
        const r = await arquivoParaPrevia(p);
        if (r && refsDe(r.code, p).some(x => paths.includes(x))) return { path: p, ...r };
      }
      if (!d) break;
      d = pastaDe(d.slice(0, -1));
    }
  }
  return null;
}
async function previaCompleta(files) {
  const out = [...files],
    notas = [];
  let f =
    files.find(x => /(^|\/)index\.html?$/i.test(x.path)) ||
    files.find(x => /\.html?$/i.test(x.path));
  if (!f) {
    const h = await htmlQueUsa(files.map(x => x.path));
    if (!h) return { files, notas };
    f = { path: h.path, code: h.code };
    out.unshift(f);
    notas.push(h.path + ' (' + h.de + ')');
  }
  const tem = new Set(out.map(x => x.path));
  for (const p of refsDe(f.code, f.path)) {
    if (tem.has(p)) continue;
    tem.add(p);
    const r = await arquivoParaPrevia(p);
    if (r) {
      out.push({ path: p, code: r.code });
      notas.push(p + ' (' + r.de + ')');
    } else notas.push(p + ' (não encontrado)');
  }
  return { files: out, notas };
}
/* arquivos que a IA entregou inteiros (file:) no chat aberto e que ainda NÃO estão na branch ativa (o usuário não enviou) */
function soNoChat() {
  const ps = new Set();
  for (const m of estado.chat) {
    if (m.role !== 'assistant') continue;
    for (const k of blocos(m.content)) {
      if (!k.ok) continue;
      const b = /^file:\s*(.+)$/i.exec(k.info);
      if (b) ps.add(b[1].trim().replace(/^\/+/, ''));
    }
  }
  return [...ps].filter(p => p && !estado.tree.some(x => x.path === p));
}
/* versão de um arquivo para a prévia: {code, de} (de = de onde veio) ou null se não há em lugar nenhum */
async function arquivoParaPrevia(p, ate) {
  const bls = [];
  for (const [mi, msg] of estado.chat.entries()) {
    if (ate != null && mi >= ate)
      break; /* ate: só as mensagens antes desta (a resposta que está sendo aplicada não conta duas vezes) */
    if (msg.role !== 'assistant') continue;
    for (const k of blocos(msg.content)) {
      if (!k.ok) continue;
      const b = /^(file|patch):\s*(.+)$/i.exec(k.info);
      if (b && b[2].trim().replace(/^\/+/, '') === p)
        bls.push({ t: b[1].toLowerCase(), code: k.code.replace(/\n$/, '') });
    }
  }
  const i = bls.map(b => b.t).lastIndexOf('file');
  let code = null,
    de = '';
  if (i >= 0) {
    code = bls[i].code;
    de = 'de uma resposta anterior';
  } else if (estado.repo && estado.branch && estado.tree.some(x => x.path === p)) {
    try {
      code = await readFile(p);
      de = 'da branch ' + estado.branch;
    } catch (e) {
      logErr('prévia: ler ' + p, e);
    }
  }
  if (code == null) return null;
  let n = 0;
  for (const b of bls.slice(i + 1)) {
    if (b.t !== 'patch') continue;
    const pr = parsePatch(b.code);
    if (!pr || !pr.length) continue;
    const r = applyPairs(code, pr);
    if (!r.err) {
      code = r.code;
      n++;
    }
  }
  return { code, de: de + (n ? ' + ' + n + ' alteração(ões) do chat' : '') };
}
/* Etapa 3: autoverificação. Roda o app numa prévia ESCONDIDA (a mesma área isolada da prévia, sem acesso ao PocketCode) e devolve os erros de JavaScript.
   Só pega erros que acontecem ao abrir e nos ~3 s seguintes (nada de toques/cliques). */
const WEB = /\.(html?|js|css)$/i,
  NOISEERR = /^Script error\.?$|ResizeObserver loop/i,
  CKMAX = 40,
  CKCHARS = 400000;
function scriptTestes() {
  return '<script>(function(){' +
    'const espera=(f,ms=3000)=>new Promise((ok,no)=>{const fim=Date.now()+ms;(function tenta(){try{const v=f();if(v)return ok(v)}catch(e){return no(e)}if(Date.now()>fim)return no(new Error("elemento ou condição não apareceu"));setTimeout(tenta,50)})()});' +
    'const vis=e=>!!(e&&e.isConnected&&e.getClientRects().length&&getComputedStyle(e).visibility!=="hidden"&&getComputedStyle(e).display!=="none");' +
    'const jogo=()=>{const gs=window.Phaser&&Array.isArray(Phaser.GAMES)?Phaser.GAMES:[];return gs.find(g=>g&&g.isBooted&&g.canvas&&g.scene)||null};const cenas=()=>{const g=jogo();try{return g?g.scene.getScenes(true):[]}catch(e){return []}};' +
    'const acao=async s=>{if(s.acao==="aguardar"){await new Promise(r=>setTimeout(r,s.ms));return}if(s.acao==="toque"){const c=await espera(()=>{const g=jogo();return g&&g.canvas});const r=c.getBoundingClientRect(),x=r.left+r.width*s.x,y=r.top+r.height*s.y;for(const tipo of ["pointerdown","pointerup","click"]){const E=tipo==="click"?MouseEvent:(typeof PointerEvent==="function"?PointerEvent:MouseEvent);c.dispatchEvent(new E(tipo,{bubbles:true,cancelable:true,clientX:x,clientY:y,pointerType:"touch",pointerId:1,button:0,buttons:tipo==="pointerup"?0:1}))}return}const e=s.seletor==="@jogo"?await espera(()=>{const g=jogo();return g&&g.canvas}):await espera(()=>document.querySelector(s.seletor));if(!e)throw Error("não encontrou "+s.seletor);if(s.acao==="clicar"){e.click();return}if(s.acao==="preencher"){if(!("value" in e))throw Error("não é campo preenchível: "+s.seletor);e.focus();e.value=s.valor;e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change",{bubbles:true}));return}if(s.acao==="marcar"||s.acao==="desmarcar"){if(!("checked" in e))throw Error("não é caixa de seleção: "+s.seletor);e.checked=s.acao==="marcar";e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change",{bubbles:true}));return}if(s.acao==="selecionar"){if(e.tagName!=="SELECT")throw Error("não é uma lista SELECT: "+s.seletor);e.value=s.valor;e.dispatchEvent(new Event("change",{bubbles:true}));return}if(s.acao==="pressionar"){const ev=tipo=>new KeyboardEvent(tipo,{key:s.valor,bubbles:true});e.dispatchEvent(ev("keydown"));e.dispatchEvent(ev("keyup"));return}};' +
    'const confere=async v=>espera(()=>{if(v.tipo==="phaser"){const ok=!!jogo();return ok===(v.igual!==false)?true:null}if(v.tipo==="cena")return cenas().some(s=>s.sys&&s.sys.settings.key===v.igual)?true:null;if(v.tipo==="dado")return cenas().some(s=>s.data&&s.data.get(v.chave)===v.igual)?true:null;if(v.tipo==="objetos")return cenas().some(s=>s.children&&s.children.list.filter(o=>o.name===v.nome).length===v.igual)?true:null;if(v.tipo==="corpos")return cenas().some(s=>s.physics&&s.physics.world&&s.physics.world.bodies.entries.filter(b=>b&&b.enable!==false).length===v.igual)?true:null;if(v.tipo==="posicao")return cenas().some(s=>s.children&&s.children.list.some(o=>o.name===v.nome&&o[v.eixo]>=v.minimo&&o[v.eixo]<=v.maximo))?true:null;if(v.tipo==="recurso"){const g=jogo();if(!g)return null;if(v.categoria==="textura")return g.textures&&g.textures.exists(v.chave)?true:null;if(v.categoria==="audio")return g.cache&&g.cache.audio&&g.cache.audio.exists(v.chave)?true:null;if(v.categoria==="tilemap")return g.cache&&g.cache.tilemap&&g.cache.tilemap.exists(v.chave)?true:null;if(v.categoria==="json")return g.cache&&g.cache.json&&g.cache.json.exists(v.chave)?true:null;return null;}const es=[...document.querySelectorAll(v.seletor)];if(v.tipo==="quantidade")return es.length===v.igual?true:null;const e=es[0];if(!e)return null;if(v.tipo==="visivel")return vis(e)?true:null;if(v.tipo==="texto"){const tx=e.textContent||"";return (v.contem!==undefined?tx.includes(v.contem):tx===v.igual)?true:null}if(v.tipo==="valor")return e.value===v.igual?true:null;if(v.tipo==="marcado")return !!e.checked===v.igual?true:null;return null});' +
    'addEventListener("message",async ev=>{if(ev.source!==parent||!ev.data||!Array.isArray(ev.data.pctests))return;const resultados=[];for(const t of ev.data.pctests){try{for(const p of t.passos)await acao(p);for(const v of t.verificar)await confere(v);resultados.push({nome:t.nome,ok:true})}catch(e){resultados.push({nome:t.nome,ok:false,erro:String(e&&e.message||e).slice(0,220)})}}parent.postMessage({pctestresult:resultados},"*")},{once:true});' +
    '})();<\/script>';
}
function hiddenRun(files, main, ms = 3500, testes = []) {
  return new Promise(res => {
    const fr = document.createElement('iframe'),
      errs = [];
    let resultados = null,
      done = false,
      t1 = 0,
      t2 = 0;
    const fin = () => {
      if (done) return;
      done = true;
      clearTimeout(t1);
      clearTimeout(t2);
      removeEventListener('message', on);
      hiddenRun.stop = null;
      fr.remove();
      /** @type {any} */ (errs).testes = resultados;
      res(errs);
    };
    const on = e => {
      const d = e.data;
      if (e.source === fr.contentWindow && d && d.pcload) {
        clearTimeout(t2);
        if (testes.length) {
          fr.contentWindow?.postMessage({ pctests: testes }, '*');
          t2 = setTimeout(fin, 25000);
        } else t2 = setTimeout(fin, ms);
        return;
      }
      if (e.source === fr.contentWindow && d && Array.isArray(d.pctestresult)) {
        resultados = d.pctestresult;
        fin();
        return;
      }
      if (e.source !== fr.contentWindow || !d || !d.pc) return;
      const m = String(d.m).slice(0, 300);
      if (NOISEERR.test(m) || errs.length >= 3 || errs.some(x => x.m === m)) return;
      errs.push({ m, l: d.l | 0 });
    };
    addEventListener('message', on);
    hiddenRun.stop = fin;
    fr.setAttribute('sandbox', 'allow-scripts');
    fr.setAttribute('aria-hidden', 'true');
    fr.tabIndex = -1;
    fr.style.cssText =
      'position:fixed;right:0;bottom:0;width:360px;height:640px;border:0;opacity:0;pointer-events:none;z-index:-1';
    t1 = setTimeout(fin, testes.length ? 60000 : ms + 30000);
    (async () => {
      try {
        const recursos = await carregaAssetsPrevia(files, main);
        if (done) return;
        let doc = previewDoc(files, main);
        if (testes.length) {
          if (/<head[^>]*>/i.test(doc)) doc = doc.replace(/<head[^>]*>/i, m => m + scriptTestes());
          else if (/<html[^>]*>/i.test(doc)) doc = doc.replace(/<html[^>]*>/i, m => m + '<head>' + scriptTestes() + '</head>');
          else doc = scriptTestes() + doc;
        }
        pvLoad(fr, doc, () => {
          clearTimeout(t2);
          t2 = setTimeout(fin, ms);
        }, recursos.assets, baseAssetPrevia(main)); /* a prévia e a autoverificação usam o mesmo carregamento local */
        document.body.appendChild(fr);
      } catch (e) {
        errs.push({ m: 'Erro ao montar a prévia: ' + e.message, l: 0 });
        fin();
      }
    })();
  });
}
/** encerra a prévia escondida em andamento (null = nenhuma) @type {null | (() => void)} */
hiddenRun.stop = null;
/* arquivo de teste (roda só no GitHub Actions, nunca na prévia escondida) */
const TESTRE = /\.test\.m?js$/i;
/* blocos file:/patch: de HTML, CSS e JS de uma resposta da IA (arquivos *.test.js ficam de fora: não fazem parte do app) */
function webBlocks(t) {
  const map = new Map();
  let f;
  for (const k of blocos(t)) {
    if (!k.ok) continue;
    const info = k.info,
      code = k.code.replace(/\n$/, '');
    if ((f = /^file:\s*(.+)$/i.exec(info))) {
      const p = f[1].trim().replace(/^\/+/, '');
      if (WEB.test(p) && !TESTRE.test(p)) map.set(p, { path: p, code });
    } else if ((f = /^patch:\s*(.+)$/i.exec(info))) {
      const p = f[1].trim().replace(/^\/+/, ''),
        pr = WEB.test(p) && !TESTRE.test(p) ? parsePatch(code) : null;
      if (pr && pr.length) map.set(p, { path: p, pairs: pr });
    }
  }
  return [...map.values()];
}
/* monta os arquivos a rodar: o que a IA entregou (patch aplicado em memória sobre a branch ativa) + o index.html que os usa e os .js/.css que ele chama */
async function checkSet(blocks) {
  const ch = new Map(),
    notes = [];
  for (const b of blocks) {
    if (b.code != null) {
      ch.set(b.path, b.code);
      continue;
    }
    try {
      const src = await readFile(b.path),
        r = applyPairs(src, b.pairs);
      if (r.err) notes.push(b.path + ': ' + r.err);
      else ch.set(b.path, r.code);
    } catch (e) {
      notes.push(
        b.path +
          ': ' +
          (/not found/i.test(e.message) ? 'o arquivo não existe na branch' : e.message)
      );
    }
  }
  if (!ch.size) return { notes, files: null };
  /* o HTML: o que veio nesta resposta ou, se não veio, o index.html que usa esses arquivos (chat aberto e branch, htmlQueUsa) */
  let main =
      [...ch.keys()].find(p => /(^|\/)index\.html?$/i.test(p)) ||
      [...ch.keys()].find(p => /\.html?$/i.test(p)) ||
      '',
    mc = main ? ch.get(main) : null;
  if (!main) {
    try {
      const h = await htmlQueUsa([...ch.keys()]);
      if (h) {
        main = h.path;
        mc = h.code;
      }
    } catch (e) {
      notes.push(e.message);
    }
  }
  if (!main || mc == null)
    return {
      notes: [
        ...notes,
        'não achei um index.html que use esses arquivos (nem no chat nem na branch)'
      ],
      files: null
    };
  /* os outros arquivos que o HTML usa: os desta resposta; senão, a versão do chat ou da branch (arquivoParaPrevia, igual à prévia) */
  const get = async p => {
    if (ch.has(p)) return ch.get(p);
    const r = await arquivoParaPrevia(p);
    return r ? r.code : null;
  };
  const files = [{ path: main, code: mc }],
    used = new Set([main]);
  for (const p of refsDe(mc, main)) {
    if (used.has(p) || files.length >= CKMAX) continue;
    try {
      const c = await get(p);
      if (c != null) {
        files.push({ path: p, code: c });
        used.add(p);
      }
    } catch (e) {
      notes.push(p + ': ' + e.message);
    }
  }
  if (![...ch.keys()].some(p => used.has(p)))
    return { notes: [...notes, 'os arquivos alterados não são usados por ' + main], files: null };
  if (files.reduce((n, f) => n + f.code.length, 0) > CKCHARS)
    return { notes: [...notes, 'o app é grande demais para a verificação'], files: null };
  return { files, main, notes, changed: [...ch].map(([path, code]) => ({ path, code })) };
}

export {
  usaPhaser,
  refsAssetsDe,
  carregaAssetsPrevia,
  baseAssetPrevia,
  soNoChat,
  PVSHIM,
  previewDoc,
  pvLoad,
  showPreview,
  pastaDe,
  refsDe,
  htmlQueUsa,
  previaCompleta,
  arquivoParaPrevia,
  WEB,
  NOISEERR,
  CKMAX,
  CKCHARS,
  hiddenRun,
  TESTRE,
  webBlocks,
  checkSet
};
