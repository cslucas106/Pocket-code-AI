/* Gestão visual das concessões da Central de APIs. Não manipula credenciais: só aprova/revoga IDs e escopos do catálogo do servidor. */
import { cabecalhosApp, estado, servidor, toast } from './base.js';
import { avisa, escolhe, marca, pedeTexto, pergunta } from './dialogos.js';

const API = '/api/conectores';
async function pedido(path, body) {
  const r = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: { ...cabecalhosApp(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Não consegui concluir a operação.');
  return j;
}
const projetoSugerido = () => {
  const nome = String(estado.repo || '').split('/').pop() || '';
  return nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
};
async function listar() {
  const { catalogo, grants } = await pedido('');
  if (!grants.length) {
    await avisa('Ainda não há conectores aprovados. O catálogo atual contém: ' + catalogo.map(x => x.nome).join(', ') + '.');
    return;
  }
  const resumo = grants.map(g =>
    g.projeto + ' · ' + g.conector + '\nOperações: ' + g.operacoes.join(', ') +
    '\nAcesso: ' + (g.publico ? 'público nas origens ' + g.origens.join(', ') : 'privado, exige sessão do PocketCode')
  ).join('\n\n');
  await avisa('Concessões atuais:\n\n' + resumo);
}
async function aprovar() {
  const { catalogo } = await pedido('');
  if (!catalogo.length) return;
  const projeto = await pedeTexto('Identificador do projeto (slug curto, sem espaços). Use o mesmo ID no código publicado:', projetoSugerido());
  if (projeto === null) return;
  const ci = await escolhe('Qual conector deseja aprovar?', catalogo.map(x => x.nome));
  if (ci === null) return;
  const con = catalogo[ci];
  const ops = Object.entries(con.operacoes || {});
  const escolhidas = await marca('Quais operações este projeto poderá usar?', ops.map(([id, o]) => ({ t: id, s: o.descricao })));
  if (!escolhidas || !escolhidas.m.length) return;
  const operacoes = escolhidas.m.map(i => ops[i][0]);
  const publico = await escolhe(
    'O projeto publicado poderá chamar este conector sem login no PocketCode? Só operações explicitamente seguras aparecem aqui.',
    ['Não, somente dentro do PocketCode', 'Sim, permitir uso público']
  );
  if (publico === null) return;
  let origens = [];
  if (publico === 1) {
    const texto = await pedeTexto('Informe a origem HTTPS exata do projeto publicado (uma por linha). Exemplo: https://usuario.github.io', '', { linhas: true });
    if (texto === null) return;
    origens = texto.split(/[\n,]+/).map(x => x.trim()).filter(Boolean);
  }
  const resumo = 'Projeto: ' + projeto + '\nConector: ' + con.nome + '\nOperações: ' + operacoes.join(', ') +
    '\nAcesso: ' + (publico ? 'público' : 'privado') + '\nOrigens: ' + (origens.join(', ') || 'nenhuma');
  if (!await pergunta('Confirme a concessão. Ela pode ser revogada depois.\n\n' + resumo, { sim: 'Aprovar conector' })) return;
  await pedido('/aprovar', { projeto, conector: con.id, operacoes, publico: publico === 1, origens });
  toast('Conector aprovado para ' + projeto + '.');
}
async function revogar() {
  const { grants } = await pedido('');
  if (!grants.length) return avisa('Não há concessões para revogar.');
  const opcoes = grants.map(g => g.projeto + ' · ' + g.conector);
  const i = await escolhe('Qual concessão deseja revogar?', opcoes);
  if (i === null) return;
  const g = grants[i];
  if (!await pergunta('Revogar ' + g.conector + ' do projeto ' + g.projeto + '? Projetos publicados deixarão de conseguir usar o conector.', { sim: 'Revogar', perigo: true })) return;
  await pedido('/revogar', { projeto: g.projeto, conector: g.conector });
  toast('Concessão revogada.');
}
async function gerenciarConectores() {
  if (!servidor.session) return avisa('Entre no PocketCode antes de gerenciar conectores.');
  if (!servidor.conectores) return avisa('A Central ainda não está configurada. No Cloudflare, crie um namespace KV separado e ligue com o nome CONNECTORS; depois faça um novo deploy.');
  try {
    const i = await escolhe('Central de APIs · o que deseja fazer?', ['Ver aprovações', 'Aprovar conector', 'Revogar conector']);
    if (i === 0) await listar();
    else if (i === 1) await aprovar();
    else if (i === 2) await revogar();
  } catch (e) {
    toast(e.message || 'Não consegui acessar a Central de APIs.');
  }
}
export { gerenciarConectores };
