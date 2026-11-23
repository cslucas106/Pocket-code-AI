/* Aviso de arquivos sensíveis: sensivel, sensiveis, avisoSens, avisoTxt. */
/* MÓDULO (sem dependências além do base.js). */
import { esc } from './base.js';
/* Alguns arquivos fazem o código rodar sozinho (workflows do GitHub, scripts, dependências) ou mexem em segredos e publicação. Uma mudança neles
   pode parecer pequena no diff e ainda assim executar coisa na máquina do GitHub ou no seu site. O app avisa em destaque nos cards, em "Ver
   mudanças", antes de commit direto e na confirmação do merge. É só aviso: nada é bloqueado. [padrão do caminho, motivo] */
/** [padrão do caminho, motivo] @type {[RegExp, string][]} */
const SENS = [
  [
    /^\.github\/(workflows|actions)\//i,
    'roda código no GitHub (Actions), com as permissões do repositório'
  ],
  [/^\.github\//i, 'configuração do repositório no GitHub'],
  [
    /(^|\/)(package(-lock)?\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|\.npmrc|\.yarnrc(\.yml)?|requirements[^\/]*\.txt|pyproject\.toml|Pipfile(\.lock)?|composer\.json|Gemfile(\.lock)?)$/i,
    'dependências e scripts que rodam ao instalar ou construir o projeto'
  ],
  [
    /(^|\/)(Dockerfile[^\/]*|docker-compose[^\/]*\.ya?ml|Makefile|Procfile)$/i,
    'comandos de construção e execução do projeto'
  ],
  [
    /(^|\/)(netlify\.toml|vercel\.json|wrangler\.(toml|json|jsonc)|_headers|_redirects|CNAME)$/i,
    'configuração de publicação (site, domínio, segurança)'
  ],
  [/(^|\/)functions\//i, 'código de servidor (Cloudflare Functions)'],
  [/\.(sh|bash|zsh|bat|cmd|ps1)$/i, 'script executável'],
  [
    /(^|\/)\.env(\.|$)|\.(pem|key|p12|pfx)$|(^|\/)id_(rsa|ed25519)/i,
    'pode conter ou expor segredos'
  ]
];
const SENSMAX = 6; /* quantos arquivos listar no aviso */
/* motivo pelo qual o caminho é sensível, ou '' se não for */
function sensivel(p) {
  const c = String(p || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  const h = SENS.find(x => x[0].test(c));
  return h ? h[1] : '';
}
/* lista [{p,w}] dos caminhos sensíveis (sem repetir) */
function sensiveis(paths) {
  const seen = new Set(),
    out = [];
  for (const p of paths || []) {
    const w = sensivel(p);
    if (w && !seen.has(p)) {
      seen.add(p);
      out.push({ p, w });
    }
  }
  return out;
}
/* bloco HTML de aviso (vazio se não há arquivo sensível) */
function avisoSens(paths) {
  const l = sensiveis(paths);
  if (!l.length) return '';
  return (
    '<div class="warn">⚠️ <b>Arquivo sensível nesta mudança</b>' +
    l
      .slice(0, SENSMAX)
      .map(x => '<div>• ' + esc(x.p) + ' <span class="wm">(' + esc(x.w) + ')</span></div>')
      .join('') +
    (l.length > SENSMAX ? '<div>• …e mais ' + (l.length - SENSMAX) + '</div>' : '') +
    '<div class="wm">Confira em 🔍 Ver mudanças. Se você não pediu isso, não aceite.</div></div>'
  );
}
/* o mesmo aviso em texto puro, para as janelas de confirmação (pergunta, dialogos.js; vazio se não há arquivo sensível) */
function avisoTxt(paths) {
  const l = sensiveis(paths);
  if (!l.length) return '';
  return (
    '⚠️ ATENÇÃO: esta mudança mexe em arquivo sensível:\n' +
    l
      .slice(0, SENSMAX)
      .map(x => '• ' + x.p + ' (' + x.w + ')')
      .join('\n') +
    (l.length > SENSMAX ? '\n• …e mais ' + (l.length - SENSMAX) : '') +
    '\nSe você não pediu isso, não aceite.'
  );
}

export { SENS, SENSMAX, sensivel, sensiveis, avisoSens, avisoTxt };
