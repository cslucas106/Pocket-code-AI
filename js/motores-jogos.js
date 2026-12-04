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
    skill: 'jogos/phaser.md'
  })
]);

const PEDIDO_JOGO =
  /\b(jogos?|games?|videogames?|platformer|rpg|corrida|runner|arcade|puzzle|quebra-cabe[cç]a|tower\s*defense|sobreviv[eê]ncia|survival|roguelike|roguelite|metroidvania|shooter)\b/i;

/** @type {[string, RegExp][]} */
const OUTROS_MOTORES = [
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
    'Carregue a biblioteca pela URL fixa ' + phaser.script + '.',
    'A prévia isolada carrega recursos estáticos locais encontrados na branch do projeto (até 40 arquivos, 4 MB por arquivo e 12 MB no total). Caminhos calculados dinamicamente ou recursos fora desses limites podem não ser resolvidos.',
    'A regra vale somente para jogos. Não force Phaser em páginas, ferramentas, animações ou cenas 3D que não sejam jogos.',
    'Se o usuário indicar explicitamente outro motor, respeite-o somente se estiver registrado como suportado. Se não estiver, explique a limitação sem trocar de motor por conta própria.',
    '\n### Skill de Phaser',
    skill
  ].join('\n');
}

export { ADAPTADORES_JOGOS, arquivosAusentes, motorJogoTxt };
