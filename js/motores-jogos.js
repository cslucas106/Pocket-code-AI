/* Registro compartilhado dos motores de jogos e instruções dos modos Código e Chat livre.
   O registro é deliberadamente pequeno: um motor só entra como adaptador depois que sua prévia,
   validação e exportação tiverem suporte real. */
import { PHASER_SKILL } from './skills-iniciais.js';

const ADAPTADORES_JOGOS = Object.freeze([
  Object.freeze({
    id: 'phaser',
    nome: 'Phaser',
    aliases: Object.freeze(['phaser', 'phaser 3']),
    versao: '3.90.0',
    estado: 'previa',
    script: 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js',
    skill: 'jogos/phaser-3-core.md'
  })
]);

const PEDIDO_JOGO =
  /\b(jogos?|games?|videogames?|platformer|rpg|corrida|runner|arcade|puzzle|quebra-cabe[cç]a|tower\s*defense|sobreviv[eê]ncia|survival|roguelike|roguelite|metroidvania|shooter)\b/i;

/** @type {[string, RegExp][]} */
const OUTROS_MOTORES = [
  ['Phaser 4', /\bphaser\s*4\b/i],
  ['Godot', /\bgodot\b/i],
  ['Unity', /\bunity\b/i],
  ['Unreal Engine', /\bunreal(?:\s+engine)?\b/i],
  ['GameMaker', /\bgamemaker\b|\bgame\s*maker\b/i],
  ['Construct 3', /\bconstruct\s*3\b/i],
  ['GDevelop', /\bgdevelop\b/i],
  ['Defold', /\bdefold\b/i],
  ['Cocos', /\bcocos(?:\s+creator)?\b/i],
  ['PixiJS', /\bpixijs\b|\bpixi\.js\b/i],
  ['Babylon.js', /\bbabylon(?:\.js|js)\b/i]
];

/** @type {[string, RegExp, string][]} */
const TECNOLOGIAS_EXISTENTES = [
  ['Canvas 2D', /\bcanvas(?:\s*2d)?\b/i, 'jogos/jogo-2d-canvas.md'],
  ['Three.js', /\bthree(?:\.js|js)\b/i, 'jogos/threejs-3d.md']
];

/** Instruções compartilhadas para pedidos de jogos; retorna vazio para outros assuntos. */
/** Caminhos únicos referenciados que ainda não aparecem entre os arquivos disponíveis. */
function arquivosAusentes(referencias, existentes) {
  const disponiveis = new Set(
    Array.from(existentes || [], p => (typeof p === 'string' ? p : p && p.path)).filter(Boolean)
  );
  return [...new Set((referencias || []).filter(p => typeof p === 'string' && p))].filter(
    p => !disponiveis.has(p)
  );
}

function ehJogo(files) {
  const codigo = (files || []).map(f => String(f && f.code || '')).join('\n');
  if (/cdn\.jsdelivr\.net\/npm\/phaser|unpkg\.com\/phaser|from\s*["']phaser["']|\bPhaser\.Game\b|\bextends\s+Phaser\.Scene\b/i.test(codigo)) return true;
  const canvas = /getContext\s*\(\s*["']2d["']\s*\)/i.test(codigo);
  const three = /\bTHREE\.(?:Scene|WebGLRenderer|PerspectiveCamera|Mesh)\b|from\s*["']three["']/i.test(codigo);
  const gameplay = /\b(?:player|jogador|enemy|inimigo|score|pontua[cç][aã]o|vidas?|colis[aã]o|collision|fase|level|gameover|game\s*loop|gameplay)\b/i.test(codigo);
  return gameplay && (canvas || three);
}

/** Nome seguro e previsível da pasta de um projeto exportado. */
function pastaSugeridaProjeto(files) {
  const lista = (files || []).map(f => String(f && f.path || '').replace(/^\/+|\\/g, ''));
  const partes = lista.map(p => p.split('/'));
  const dirs = partes.map(p => p.slice(0, -1));
  const comum = dirs.reduce((a, b) => {
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    return a.slice(0, i);
  }, dirs[0] || []);
  const raiz = comum.join('/');
  const ultima = comum[comum.length - 1] || '';
  const titulo = (files || []).map(f => String(f && f.code || '')).join('\n').match(/<title[^>]*>([^<]{1,100})<\/title>/i)?.[1] || '';
  const base = raiz && !/^(src|public|assets|js|css|dist|build)$/i.test(raiz) ? ultima : titulo || 'jogo';
  return base.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'jogo';
}

function motorJogoTxt(texto) {
  const pedido = String(texto || '');
  if (!PEDIDO_JOGO.test(pedido)) return '';

  const outro = OUTROS_MOTORES.find(([, re]) => re.test(pedido));
  if (outro) {
    return [
      '\n\n### Motor solicitado não integrado',
      'O usuário pediu explicitamente ' + outro[0] + ', que ainda não consta no registro de adaptadores suportados do PocketCode.',
      'Não substitua silenciosamente por Phaser nem gere código fingindo compatibilidade. Explique a limitação e pergunte se a pessoa prefere aguardar a integração desse motor ou seguir com Phaser.'
    ].join('\n');
  }

  const alternativo = TECNOLOGIAS_EXISTENTES.find(([, re]) => re.test(pedido));
  if (alternativo) {
    const [nome, , skill] = alternativo;
    return [
      '\n\n### Seleção de tecnologia para este jogo',
      'O usuário pediu explicitamente ' + nome + '. Respeite essa escolha e não troque silenciosamente por Phaser.',
      'É uma tecnologia de geração já documentada, não um adaptador Phaser. Consulte a skill ' + skill + ' se ela estiver disponível na lista de skills.',
      'Não afirme que existe integração de motor que ainda não foi implementada.'
    ].join('\n');
  }

  const phaser = ADAPTADORES_JOGOS[0];
  const skill = PHASER_SKILL.replace(/^---[\s\S]*?---\s*/, '');
  return [
    '\n\n### Motor padrão para este jogo',
    'Não foi indicado outro motor compatível: use ' + phaser.nome + ' ' + phaser.versao + ' como padrão.',
    'Compatibilidade estrita: gere somente APIs e exemplos de Phaser 3.90.0. Não misture APIs do Phaser 4. Não aplique as skills phaser-4-core ou phaser-4-arcade-physics neste projeto. As skills compatíveis são jogos/phaser-3-core.md e jogos/phaser-3-arcade-physics.md.',
    'Carregue a biblioteca pela URL fixa ' + phaser.script + '.',
    'A prévia isolada carrega recursos estáticos locais encontrados na branch do projeto (até 40 arquivos, 4 MB por arquivo e 12 MB no total). Caminhos calculados dinamicamente ou recursos fora desses limites podem não ser resolvidos.',
    'A regra vale somente para jogos. Não force Phaser em páginas, ferramentas, animações ou cenas 3D que não sejam jogos.',
    'Se o usuário indicar explicitamente outro motor, respeite-o somente se estiver registrado como suportado. Se não estiver, explique a limitação sem trocar de motor por conta própria.',
    '\n### Skill de Phaser',
    skill
  ].join('\n');
}

export { ADAPTADORES_JOGOS, arquivosAusentes, ehJogo, pastaSugeridaProjeto, motorJogoTxt };
