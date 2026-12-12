/* IAs personalizadas: formatos, autenticação, adicionar e remover; cliques da aba Ajustes. */
/* IAs personalizadas: adicionar, remover, ver modelos e usar */
/* Formatos (FORMATOS_IA) = como a IA espera a conversa; autenticações (AUTENTICACOES_IA) = como a chave viaja no pedido. Têm de bater com FMTS/AUTHS do proxy. */
import { $, PROV, servidor, salvar, prefs, syncCustom, toast } from './base.js';
import { avisa, pedeTexto, pergunta } from './dialogos.js';
import { pickModel } from './modelos-ia.js';
import { sheet } from './sheet.js';
import { desenhaAjustes } from './painel-apis.js';
import { desenhaCabecalho } from './cabecalho-abas.js';
const FORMATOS_IA = {
  openai: {
    n: 'OpenAI',
    s: 'DeepSeek, xAI, Mistral, Together, Perplexity, Ollama, Azure…',
    ex: 'https://api.deepseek.com/v1',
    mx: 'deepseek-chat',
    a: 'bearer'
  },
  anthropic: {
    n: 'Anthropic (Claude)',
    s: 'endereço /v1/messages',
    ex: 'https://api.anthropic.com',
    mx: 'claude-sonnet-4-5',
    a: 'x-api-key'
  },
  gemini: {
    n: 'Google Gemini',
    s: 'Gemini ou serviço que copia o formato do Google',
    ex: 'https://generativelanguage.googleapis.com/v1beta',
    mx: 'gemini-2.5-flash',
    a: 'x-goog-api-key'
  },
  cohere: {
    n: 'Cohere',
    s: 'API v2 (/v2/chat)',
    ex: 'https://api.cohere.com',
    mx: 'command-a-03-2025',
    a: 'bearer'
  }
};
const AUTENTICACOES_IA = {
  none: { t: 'Sem autenticação', s: 'APIs abertas sem chave (ex.: OVH)' },
  bearer: { t: 'Authorization: Bearer', s: 'OpenAI, Groq, DeepSeek, xAI, Cohere…' },
  'x-api-key': { t: 'x-api-key', s: 'Anthropic (Claude)' },
  'x-goog-api-key': { t: 'x-goog-api-key', s: 'Google Gemini' },
  'api-key': { t: 'api-key', s: 'Azure OpenAI' }
};
/* domínios liberados pelo proxy (lista vinda de /api/config): só avisa; quem decide é o servidor */
const hostDe = u => {
  try {
    return new URL(u).hostname.toLowerCase();
  } catch {
    return '';
  }
};
function hostLib(u) {
  if (!Array.isArray(servidor.hosts)) return true;
  const h = hostDe(u);
  if (!h) return true;
  return servidor.hosts.some(
    x =>
      typeof x === 'string' && (x.startsWith('.') ? h.endsWith(x) && h.length > x.length : h === x)
  );
}
/* completa o endereço do jeito que cada formato precisa */
/* Endereço do SITE no lugar do da API (erro comum: "openai.com"): troca pelo endereço certo da API */
const SITE_PARA_API = {
  'openai.com': 'https://api.openai.com/v1',
  'chatgpt.com': 'https://api.openai.com/v1',
  'platform.openai.com': 'https://api.openai.com/v1',
  'anthropic.com': 'https://api.anthropic.com',
  'claude.ai': 'https://api.anthropic.com',
  'console.anthropic.com': 'https://api.anthropic.com',
  'deepseek.com': 'https://api.deepseek.com',
  'chat.deepseek.com': 'https://api.deepseek.com',
  'x.ai': 'https://api.x.ai/v1',
  'mistral.ai': 'https://api.mistral.ai/v1',
  'console.mistral.ai': 'https://api.mistral.ai/v1'
};
function fixAddr(f, u) {
  u = u.trim().replace(/\/+$/, '');
  if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
  try {
    const h = new URL(u).hostname.replace(/^www\./, '');
    if (SITE_PARA_API[h]) u = SITE_PARA_API[h];
  } catch {}
  if (f === 'anthropic') return /\/messages$/.test(u) ? u : u.replace(/\/v1$/, '') + '/v1/messages';
  if (f === 'cohere') return /\/v2\/chat$/.test(u) ? u : u.replace(/\/v2$/, '') + '/v2/chat';
  if (f === 'gemini') {
    u = u.replace(/\/models(\/.*)?$/, '');
    try {
      if (new URL(u).pathname === '/') u += '/v1beta';
    } catch {}
    return u;
  }
  return /\/chat\/completions$/.test(u) ? u : u + '/chat/completions';
}
/* IAs personalizadas: adicionar (nome → formato → endereço e modelo → autenticação), remover, ver modelos e usar */
async function adicionaIaPersonalizada() {
  const n = (
    (await pedeTexto('Nome da IA (ex.: DeepSeek):', '', { sim: 'Continuar' })) || ''
  ).trim();
  if (!n) return;
  const id = n
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 30);
  if (!id) return toast('Use letras ou números no nome.');
  if (PROV['c_' + id]) return toast('Já existe uma IA com esse nome.');
  sheet(
    'Formato da API de ' + n + ' (na dúvida, OpenAI)',
    Object.entries(FORMATOS_IA).map(([f, x]) => ({ t: x.n, s: x.s, f })),
    it => addAI2(n, id, it.f)
  );
}
async function addAI2(n, id, f) {
  const x = FORMATOS_IA[f];
  let u = (
    (await pedeTexto('Endereço da API (ex.: ' + x.ex + '):', '', { sim: 'Continuar' })) || ''
  ).trim();
  if (!u) return;
  try {
    if (new URL(u).protocol !== 'https:') throw 0;
  } catch {
    return toast('O endereço precisa começar com https://', 6000);
  }
  u = fixAddr(f, u);
  const m = (
    (await pedeTexto('Nome do modelo (ex.: ' + x.mx + '):', '', { sim: 'Continuar' })) || ''
  ).trim();
  if (!m) return;
  const as = [x.a, ...Object.keys(AUTENTICACOES_IA).filter(a => a !== x.a)];
  sheet(
    'Autenticação da API',
    as.map(a => ({
      t: AUTENTICACOES_IA[a].t + (a === x.a ? ' · recomendado' : ''),
      s: AUTENTICACOES_IA[a].s,
      a
    })),
    it => addAI3(n, id, f, u, m, it.a)
  );
}
function addAI3(n, id, f, u, m, a) {
  if (PROV['c_' + id]) return toast('Já existe uma IA com esse nome.');
  // Sem autenticação: não há segredo para criar (ex.: faixa anônima da OVH).
  const e = a === 'none' ? '' : 'CUSTOM_' + id.toUpperCase() + '_KEY';
  prefs.custom = [...(prefs.custom || []), { id, n, m, u, e, f, a }];
  salvar('pf', prefs);
  syncCustom();
  desenhaAjustes();
  avisa(
    'IA "' +
      n +
      '" cadastrada (formato ' +
      FORMATOS_IA[f].n +
      ', ' +
      (a === 'none'
        ? 'sem autenticação).\n\nNão precisa criar segredo nenhum nem fazer novo deploy: já pode usar.'
        : 'chave enviada em ' +
          AUTENTICACOES_IA[a].t +
          ').\n\nPara funcionar, no Cloudflare: Workers e Pages → seu projeto → Configurações → Variáveis e segredos → Adicionar.\nTipo: Secret\nNome: ' +
          e +
          '\nValor: a chave da API\n\nDepois faça um novo deploy e reabra o app.') +
      ' Para trocar o formato, remova a IA e cadastre de novo.' +
      (hostLib(u)
        ? ''
        : '\n\nATENÇÃO: o domínio ' +
          hostDe(u) +
          [
            ' ainda não está liberado no proxy (proteção contra envio da chave para endereços desconhecidos). ',
            'Crie também no Cloudflare a variável CUSTOM_HOSTS, tipo Texto, com o valor '
          ].join('') +
          hostDe(u) +
          '.')
  );
}
async function removeIaPersonalizada(k) {
  const p = PROV[k];
  if (!p || !p.c) return;
  if (
    !(await pergunta(
      'Remover ' +
        p.n +
        ' do app?' +
        (p.e
          ? ' O segredo ' + p.e + ' continua no Cloudflare (apague lá se quiser).'
          : ' Ela não usa segredo, então não há nada para apagar no Cloudflare.'),
      { sim: 'Remover', perigo: true }
    ))
  )
    return;
  prefs.custom = (prefs.custom || []).filter(c => 'c_' + c.id !== k);
  delete prefs.models[k];
  if (prefs.prov === k) prefs.prov = '';
  salvar('pf', prefs);
  syncCustom();
  if (!prefs.prov || !servidor.ai[prefs.prov]) {
    prefs.prov = Object.keys(PROV).find(x => servidor.ai[x]) || 'gemini';
    salvar('pf', prefs);
  }
  desenhaAjustes();
  toast('Removida: ' + p.n);
}
$('#st').addEventListener('click', e => {
  const a = e.target.closest('[data-x]');
  if (!a) return;
  e.preventDefault();
  const x = a.dataset.x,
    k = a.dataset.p;
  if (x === 'addai') adicionaIaPersonalizada();
  else if (x === 'delai') removeIaPersonalizada(k);
  else if ((x === 'use' || x === 'models') && PROV[k]) {
    if (prefs.prov !== k) {
      prefs.prov = k;
      salvar('pf', prefs);
      desenhaCabecalho();
      desenhaAjustes();
    }
    if (x === 'models') pickModel();
  }
});
$('#st').onchange = e => {
  const k = e.target.dataset.k;
  if (!k) return;
  prefs.models[k] = e.target.value.trim();
  salvar('pf', prefs);
  desenhaCabecalho();
  toast('Modelo salvo');
};

export {
  FORMATOS_IA,
  AUTENTICACOES_IA,
  hostDe,
  hostLib,
  fixAddr,
  adicionaIaPersonalizada,
  addAI2,
  addAI3,
  removeIaPersonalizada
};
