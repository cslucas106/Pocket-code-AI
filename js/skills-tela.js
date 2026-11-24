/* 📚 Telas das skills: o botão 📚 Skill (fixar skills do minhas-skills no chat), as etiquetas das fixadas, o card de skill nova
   e o menu de Ajustes (skills deste repositório + minhas skills). A lógica (GitHub, prompt) fica em minhas-skills.js. */
import {
  $,
  chaveIndiceChats,
  donoDosChats,
  estado,
  html,
  juntaHtml,
  prefs,
  salvar,
  toast
} from './base.js';
import { pedeTexto } from './dialogos.js';
import { sheet } from './sheet.js';
import { abreSkills } from './skills.js';
import {
  AREAS,
  FIXAS_MAX,
  NOME_REPO,
  areaDe,
  carregaCentral,
  criaRepoSkills,
  poeIniciais,
  fixas,
  gravaFixas,
  repoSkills,
  salvaSkill
} from './minhas-skills.js';

const nomeCurto = (/** @type {string} */ p) => p.split('/')[1].replace(/\.md$/, '');

/* ---------- Etiquetas em cima da caixa de mensagem: 📚 Skill + uma por skill fixada (toque = tirar) ---------- */
let assinatura = '';
function desenhaFixas() {
  const ch = $('#chips');
  if (!ch) return;
  const fx = fixas(),
    sig = estado.listaChats.cur + '|' + fx.join(',');
  if (sig === assinatura && $('#skb')) return;
  assinatura = sig;
  ch.querySelectorAll('.skp, #skb').forEach(b => b.remove());
  const d = document.createElement('div');
  d.innerHTML = juntaHtml(
    html`<button id="skb" data-a="skillsel" aria-label="Fixar uma skill neste chat">📚 Skill${fx.length ? ' · ' + fx.length : ''}</button>`,
    fx.map(
      p =>
        html`<button class="skp" data-a="skilltira" data-p="${p}" aria-label="Tirar a skill ${nomeCurto(p)} deste chat">📚 ${nomeCurto(p)} ✕</button>`
    )
  );
  const depois = ($('#tamb') || {}).nextSibling || null;
  [...d.children].forEach(b => ch.insertBefore(b, depois));
}
function mudaFixas(/** @type {string[]} */ l) {
  gravaFixas(l, chaveIndiceChats(donoDosChats()));
  desenhaFixas();
}
function tiraFixa(/** @type {string} */ p) {
  mudaFixas(fixas().filter(x => x !== p));
  toast('📚 ' + nomeCurto(p) + ' saiu deste chat.');
}

/* ---------- 📚 Skill: escolhe a área e depois a skill (fixa ou tira) ---------- */
const temRepo = (/** @type {any} */ c) => c && c.existe;
async function escolheSkill(ver = false) {
  sheet('📚 Minhas skills', [{ t: 'Carregando…', nop: 1 }], () => {});
  const c = await carregaCentral();
  if (!temRepo(c)) return semRepo(c);
  const fx = fixas(),
    areas = [...new Set([...AREAS.map(a => a.id), ...c.lista.map(s => s.area)])];
  sheet(
    ver ? '📚 Minhas skills (' + c.repo + ')' : '📚 Fixar skill neste chat',
    [
      ...areas
        .map(id => {
          const a = areaDe(id),
            n = c.lista.filter(s => s.area === id).length,
            k = c.lista.filter(s => s.area === id && fx.includes(s.path)).length;
          return n
            ? {
                t: a.emoji + ' ' + a.nome,
                s: n + ' skill(s)' + (k ? ' · ' + k + ' fixada(s) aqui' : ''),
                k: id
              }
            : null;
        })
        .filter(Boolean),
      ...(c.lista.length
        ? []
        : [
            {
              t: '✨ Pôr as skills iniciais',
              s: 'jogos (Three.js, canvas, toque), vídeos, sites e design',
              k: '_ini'
            }
          ]),
      { t: '➕ Criar skill com a IA', s: 'escreve o pedido na caixa de mensagem', k: '_nova' },
      {
        t: '↻ Atualizar a lista',
        s: (c.erro ? '⚠ ' + c.erro + ' · ' : '') + 'relê o ' + NOME_REPO,
        k: '_rel'
      }
    ],
    (/** @type {any} */ i) => {
      if (i.k === '_nova') return pedidoNova();
      if (i.k === '_rel') return carregaCentral(true).then(() => escolheSkill(ver));
      if (i.k === '_ini') {
        toast('Pondo as skills iniciais…', 20000);
        return poeIniciais()
          .then(r => {
            toast('📚 ' + r.lista.length + ' skills em ' + r.repo + '.', 6000);
            escolheSkill(ver);
          })
          .catch(e => toast('Não deu: ' + String((e && e.message) || e), 9000));
      }
      abreArea(i.k, ver);
    }
  );
}
function abreArea(/** @type {string} */ id, ver = false) {
  carregaCentral().then(c => {
    const a = areaDe(id),
      fx = fixas(),
      l = c.lista.filter(s => s.area === id);
    sheet(
      a.emoji + ' ' + a.nome + (ver ? '' : ' · toque para fixar ou tirar'),
      l.map(s => ({
        t: (fx.includes(s.path) ? '✓ ' : '') + '📚 ' + s.nome,
        s: s.descricao || s.path,
        k: s.path
      })),
      (/** @type {any} */ i) => {
        if (ver) {
          window.open(
            'https://github.com/' + c.repo + '/blob/' + c.ramo + '/' + i.k,
            '_blank',
            'noopener'
          );
          return;
        }
        const atual = fixas();
        if (atual.includes(i.k)) return tiraFixa(i.k);
        if (atual.length >= FIXAS_MAX)
          return toast(
            'No máximo ' + FIXAS_MAX + ' skills fixadas por chat. Tire uma antes.',
            6000
          );
        mudaFixas([...atual, i.k]);
        toast(
          '📚 ' +
            nomeCurto(i.k) +
            ' fixada neste chat: a IA segue essa skill em todas as mensagens até você tirar (✕).',
          6000
        );
      }
    );
  });
}
function semRepo(/** @type {any} */ c) {
  sheet(
    '📚 Minhas skills',
    [
      {
        t: 'O repositório ' + (c.repo || NOME_REPO) + ' ainda não existe',
        s: c.erro || 'é onde ficam as skills que valem em todos os modos',
        nop: 1
      },
      {
        t: '✨ Criar ' + NOME_REPO + ' (privado)',
        s: 'já vem com skills de jogos (Three.js, canvas, toque), vídeos, sites e design',
        k: '_cria'
      },
      {
        t: '↻ Já criei: procurar de novo',
        s: 'se não achar, libere o repositório no token do GitHub',
        k: '_rel'
      },
      { t: '✏️ Usar outro repositório', s: 'dono/nome de um que já existe', k: '_outro' }
    ],
    async (/** @type {any} */ i) => {
      if (i.k === '_outro') return trocaRepo();
      if (i.k === '_rel') return carregaCentral(true).then(() => escolheSkill());
      if (i.k !== '_cria') return;
      toast('Criando o ' + NOME_REPO + '…', 20000);
      try {
        const r = await criaRepoSkills();
        toast('📚 ' + r.repo + ' criado com ' + r.lista.length + ' skills.', 6000);
        escolheSkill();
      } catch (e) {
        toast(
          'Não deu para criar: ' +
            String((e && e.message) || e) +
            (e && e.st === 422
              ? ' (já existe um repositório com esse nome?)'
              : e && e.st === 403
                ? '. O token do GitHub não pode criar repositórios: crie o minhas-skills no GitHub (pode ser vazio), libere ele no token e toque em ✨ Pôr as skills iniciais.'
                : ''),
          9000
        );
      }
    }
  );
}
async function trocaRepo() {
  const v = (
    (await pedeTexto(
      'Repositório das suas skills (dono/nome). Vazio = ' + NOME_REPO + ' na sua conta.',
      prefs.skRepo || '',
      { sim: 'Salvar' }
    )) ?? ''
  ).trim();
  if (v && !/^[\w.-]+\/[\w.-]+$/.test(v)) return toast('Use o formato dono/nome.');
  prefs.skRepo = v;
  salvar('pf', prefs);
  await carregaCentral(true);
  escolheSkill(true);
}
function pedidoNova() {
  const ta = /** @type {HTMLTextAreaElement} */ ($('#ta'));
  if (!ta) return;
  const ini = 'Crie uma skill na área ';
  ta.value =
    ini + ' (jogos, videos, sites, design…) que ensine a: (descreva o passo a passo ou o padrão)';
  ta.dispatchEvent(new Event('input'));
  ta.focus();
  ta.setSelectionRange(ini.length, ini.length);
}

/* ---------- Card do bloco ```skill-nova: salvar no minhas-skills ---------- */
async function salvaDoCard(/** @type {string} */ key, /** @type {HTMLButtonElement} */ b) {
  const c = estado.cards[key];
  if (!c || !c.skill) return;
  const st = $('#s-' + key);
  const mostra = (/** @type {string} */ h) => {
    estado.statusCards[key] = h;
    if (st) st.innerHTML = h;
  };
  b.disabled = true;
  mostra(html`Salvando…`);
  try {
    const r = await salvaSkill(c.skill, String(c.code || ''));
    mostra(
      html`<span style="color:var(--g2)">✅ ${r.novo ? 'Skill salva' : 'Skill atualizada'} em ${NOME_REPO}/${c.skill}.</span>${r.url ? html` <a href="${r.url}" target="_blank" rel="noopener noreferrer">ver</a>` : ''}`
    );
    toast(
      '📚 Pronto: a skill já vale em todos os modos. Para seguir sempre neste chat, fixe no 📚 Skill.',
      7000
    );
  } catch (e) {
    b.disabled = false;
    mostra(html`<span style="color:var(--r)">${String((e && e.message) || e)}</span>`);
  }
}

/* ---------- Ajustes → 📚 Skills: as deste repositório e as minhas (central) ---------- */
async function abreTodasSkills() {
  const c = await carregaCentral();
  const r = c.repo || (await repoSkills());
  sheet(
    '📚 Skills',
    [
      {
        t: '📚 Minhas skills',
        s: temRepo(c)
          ? r + ' · ' + c.lista.length + ' skill(s) · valem em todos os modos'
          : 'repositório central (' + NOME_REPO + ') ainda não existe',
        k: '_central'
      },
      {
        t: '📂 Deste repositório',
        s:
          estado.free || !estado.repo
            ? 'só no modo Código (.pocketcode/skills/)'
            : estado.repo + ' · .pocketcode/skills/',
        k: '_repo',
        nop: estado.free || !estado.repo ? 1 : 0
      },
      { t: '✏️ Trocar o repositório das minhas skills', s: r || '—', k: '_outro' }
    ],
    (/** @type {any} */ i) => {
      if (i.k === '_central') return escolheSkill(true);
      if (i.k === '_repo') return abreSkills();
      if (i.k === '_outro') return trocaRepo();
    }
  );
}

export { desenhaFixas, escolheSkill, tiraFixa, salvaDoCard, abreTodasSkills };
