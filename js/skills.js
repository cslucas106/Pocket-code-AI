/* 📚 Skills: manuais em Markdown que a IA lê só quando o pedido tem a ver com eles (como as skills do Claude).
   Ficam no próprio repositório, em .pocketcode/skills/<nome>.md, e podem ser criados pela IA (um card de arquivo como outro qualquer)
   ou à mão. O começo do arquivo diz o nome e para que serve:
     ---
     nome: video-remotion
     descricao: Como montar vídeos com Remotion neste repositório (pastas, tamanho, narração)
     ---
     (as instruções)
   A cada pedido a IA recebe só a LISTA (nome, para que serve e caminho); quando precisa, pede o arquivo com o bloco ```ler
   (leitura automática, leitura-auto.js). Assim um manual grande não gasta contexto nas mensagens que não precisam dele. */
import { $, estado, readFile, toast } from './base.js';
import { abreAba } from './cabecalho-abas.js';
import { editFile } from './editor-manual.js';
import { sheet } from './sheet.js';

const PASTA_SKILLS = '.pocketcode/skills/',
  SKILLS_MAX = 30;
/** arquivos de skill da branch ativa */
const skillsDaArvore = () =>
  (Array.isArray(estado.tree) ? estado.tree : [])
    .filter(
      f =>
        f && typeof f.path === 'string' && f.path.startsWith(PASTA_SKILLS) && /\.md$/i.test(f.path)
    )
    .slice(0, SKILLS_MAX);
/* Valor de uma linha do cabeçalho em YAML: texto com ": " ou " #" (ou que começa com um símbolo do YAML) vai entre aspas, senão o GitHub
   mostra "Error in user YAML" no arquivo. desaspa faz o contrário na leitura. */
/** @param {string} v */
const yamlTexto = v => {
  const s = String(v).replace(/\s+/g, ' ').trim();
  return /: |\s#|^[-?:,[\]{}#&*!|>'"%@`]/.test(s) || /:$/.test(s)
    ? '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'
    : s;
};
/** @param {string} v */
const desaspa = v => {
  const s = v.trim();
  if (s.length > 1 && s[0] === '"' && s.endsWith('"'))
    return s.slice(1, -1).replace(/\\(["\\])/g, '$1');
  if (s.length > 1 && s[0] === "'" && s.endsWith("'")) return s.slice(1, -1).replace(/''/g, "'");
  return s;
};
/* conserta o cabeçalho de uma skill antes de salvar: nome e descricao sem aspas viram yamlTexto (a IA às vezes escreve "Estilo: calmo"
   sem aspas, e o GitHub acusa erro de YAML). O resto do arquivo não muda. */
/** @param {string} texto */
const consertaCabecalho = texto =>
  String(texto).replace(/^---[ \t]*\n[\s\S]*?\n---[ \t]*(?=\n|$)/, cab =>
    cab.replace(
      /^([ \t]*(?:nome|name|descricao|descrição|description)[ \t]*:[ \t]*)(\S.*?)[ \t]*$/gim,
      (l, ch, v) => (/^["']/.test(v) || /^[>|]/.test(v) ? l : ch + yamlTexto(v))
    )
  );
/** lê o cabeçalho (--- nome / descricao ---) ou, sem ele, usa o nome do arquivo e a 1ª linha de texto */
function cabecalhoSkill(path, texto) {
  const t = String(texto || ''),
    m = /^---\s*\n([\s\S]*?)\n---\s*(\n|$)/.exec(t),
    campo = n =>
      desaspa((m && (new RegExp('^\\s*' + n + '\\s*:\\s*(.+)$', 'im').exec(m[1]) || [])[1]) || '');
  const nome = (
    campo('nome') ||
    campo('name') ||
    path.slice(PASTA_SKILLS.length).replace(/\.md$/i, '')
  ).trim();
  let desc = (campo('descricao') || campo('descrição') || campo('description')).trim();
  if (!desc)
    desc = (
      (m ? t.slice(m[0].length) : t).split('\n').find(l => l.trim() && !/^#/.test(l.trim())) || ''
    ).trim();
  return { nome: nome.slice(0, 60), descricao: desc.replace(/\s+/g, ' ').slice(0, 200), path };
}
/* cache do cabeçalho por caminho + sha (só relê quando o arquivo muda) */
const cache = new Map();
/** lista das skills da branch: [{nome, descricao, path}] (as que não deram para ler ficam com a descrição vazia) */
async function listaSkills() {
  return Promise.all(
    skillsDaArvore().map(async f => {
      const ch = f.path + '@' + (f.sha || '');
      if (!cache.has(ch)) {
        let c = '';
        try {
          c = await readFile(f.path);
        } catch {}
        cache.set(ch, cabecalhoSkill(f.path, c));
      }
      return cache.get(ch);
    })
  );
}
/** parte das instruções da IA: a lista e como usar e criar skills */
function skillsTxt(lista) {
  const criar = [
    '\n\nSKILLS: são manuais em Markdown deste repositório, na pasta ' + PASTA_SKILLS + '. ',
    'Se o usuário pedir uma skill SÓ DESTE repositório (do jeito deste projeto), entregue o arquivo ',
    PASTA_SKILLS +
      'nome-em-minusculas-com-hifens.md num bloco file:, começando por ---, uma linha nome: (o nome), uma linha ',
    'descricao: (quando usar, numa frase; se a frase tiver dois-pontos, escreva-a entre aspas duplas) e ---, seguido das instruções em passos curtos e objetivos.'
  ].join('');
  if (!lista.length) return criar;
  return (
    criar +
    ' Skills que existem (leia a skill com o bloco ler ANTES de fazer algo que tenha a ver com ela, e siga o que ela diz):\n' +
    lista
      .map(
        s => '- ' + s.nome + ': ' + (s.descricao || '(sem descrição)') + ' (arquivo ' + s.path + ')'
      )
      .join('\n')
  );
}

/* Ajustes → 📚 Skills: lista as skills da branch; tocar abre o arquivo no editor; ➕ põe na caixa um pedido para a IA criar uma */
async function abreSkills() {
  if (estado.free || !estado.repo)
    return toast('Skills ficam num repositório: escolha um no topo.');
  sheet('Skills', [{ t: 'Carregando…', nop: 1 }], () => {});
  let l = [];
  try {
    l = await listaSkills();
  } catch (e) {
    return toast('Não deu para ler as skills: ' + (e && e.message), 6000);
  }
  sheet(
    'Skills de ' + (estado.repo.split('/')[1] || estado.repo),
    [
      ...l.map(s => ({ t: '' + s.nome, s: s.descricao || s.path, k: s.path })),
      ...(l.length
        ? []
        : [{ t: 'Nenhuma skill ainda', s: 'ficam em ' + PASTA_SKILLS + 'nome.md', nop: 1 }]),
      {
        t: 'Criar skill com a IA',
        s: 'escreve o pedido na caixa de mensagem para você completar',
        k: '_nova'
      }
    ],
    i => {
      if (i.k === '_nova') {
        abreAba('chat');
        const ta = /** @type {HTMLTextAreaElement} */ ($('#ta'));
        ta.value =
          'Crie uma skill chamada  que ensine a: ' +
          '(descreva o passo a passo ou o padrão que a IA deve seguir sempre que esse assunto aparecer)';
        ta.dispatchEvent(new Event('input'));
        ta.focus();
        ta.setSelectionRange(26, 26);
        return;
      }
      editFile(i.k);
    }
  );
}

export {
  consertaCabecalho,
  yamlTexto,
  desaspa,
  abreSkills,
  PASTA_SKILLS,
  SKILLS_MAX,
  skillsDaArvore,
  cabecalhoSkill,
  listaSkills,
  skillsTxt
};
