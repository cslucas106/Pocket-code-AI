/* Modo 🔁 Até terminar, parte 1: o texto que ensina a IA (ATETXT), o fim da tarefa (FIMRE) e a lista de tarefas ao vivo
   (parseTarefas, tarefasCard, tarefasTxt). O ciclo fica em ate-terminar.js, que também reexporta tudo daqui. */
import { html } from './base.js';

/* rodadas no máximo, respostas cortadas seguidas e tamanho do pedido repetido em cada rodada */
const ATEMAX = 8,
  CORTEMAX = 3,
  PEDMAX = 1500;
const FIMRE = /^[ \t*_]*✅?[ \t]*TAREFA CONCLU[IÍ]DA[ \t.!*_]*$/im;
const ATETXT =
  [
    ' MODO "ATÉ TERMINAR" LIGADO: você trabalha sozinho, em rodadas, até a tarefa ficar pronta. ',
    'Em TODA resposta, comece com um bloco cercado cuja linha de abertura seja exatamente ```tarefas, com as etapas da tarefa, uma por linha, marcadas assim: ',
    '[x] feita, [>] fazendo agora, [ ] a fazer (de 2 a 8 etapas curtas; ',
    'mantenha as mesmas etapas entre as rodadas e mude só as marcas, a não ser que descubra algo novo). ',
    'Depois faça a próxima etapa e entregue os arquivos com ```file: ou ```patch:, como sempre (```ler e ```buscar continuam valendo). ',
    'O app envia sozinho o que você entregar para uma branch de trabalho (commit), roda a autoverificação e manda o resultado de volta para você continuar. ',
    'Você tem até '
  ].join('') +
  ATEMAX +
  [
    ' rodadas: ',
    'em cada resposta entregue NO MÁXIMO 3 arquivos (ou cerca de 400 linhas no total), para a resposta não ser cortada pelo limite de tamanho; ',
    'o resto vai nas rodadas seguintes. Arquivo grande demais: divida em arquivos menores. Não pergunte nada ao usuário nem peça confirmação: ',
    'decida o mais razoável e siga. Cada app novo vai numa pasta própria (ex.: nave-espacial/): ',
    'nunca crie arquivos de app na raiz nem substitua o index.html da raiz quando ele é a página inicial do repositório; ',
    'o app recusa. ',
    'Neste modo o app NÃO envia arquivos sensíveis (.github/, package.json e outros de dependências, Dockerfile, functions/, scripts .sh, .env); ',
    'se a tarefa precisar deles, diga isso no resumo final. A autoverificação do app só confere se a página abre sem erro de JavaScript: ',
    'ela NÃO testa controles, toque, lógica, física nem aparência. ',
    'Por isso, não marque [x] numa etapa de teste ou revisão só porque escreveu o código: ',
    'depois de cada entrega o app pede uma rodada de revisão, em que você relê o pedido e o código entregue e procura problemas de verdade. ',
    'Só conclua numa resposta SEM arquivos, depois de revisar a última entrega: ',
    'lista toda marcada [x], um resumo curto do que foi feito e de como você conferiu cada ponto e, na última linha, exatamente: ',
    '✅ TAREFA CONCLUÍDA. No fim o app abre um Pull Request para o usuário revisar.'
  ].join('');

/* ---------- Lista de tarefas ---------- */
/* [{s:'ok'|'faz'|'', t}] do bloco ```tarefas (aceita a lista ainda sendo escrita); null se não há */
function parseTarefas(t) {
  const m = /```tarefas[ \t]*\n([\s\S]*?)(```|$)/i.exec(String(t || ''));
  if (!m) return null;
  const a = m[1]
    .split('\n')
    .map(l => {
      const x = /^\s*(?:[-*]\s*|\d+[.)]\s*)?\[([^\]]?)\]\s*(.+)$/.exec(l);
      if (x)
        return { s: /[xX✓✔]/.test(x[1]) ? 'ok' : /[>~]/.test(x[1]) ? 'faz' : '', t: x[2].trim() };
      const y = l.trim().replace(/^(?:[-*]\s*|\d+[.)]\s*)/, '');
      return y ? { s: '', t: y } : null;
    })
    .filter(Boolean);
  return a.length ? a : null;
}
const ICO = { ok: '✅', faz: '⏳', '': '⬜' };
function tarefasCard(code) {
  const a = parseTarefas('```tarefas\n' + code + '\n```') || [],
    ok = a.filter(x => x.s === 'ok').length;
  return html`<div class="card tarefas"><div class="cp">📋 Tarefas · ${ok} de ${a.length}</div><div class="tl">${a
    .slice(0, 20)
    .map(x => html`<div class="${x.s || 'nao'}">${ICO[x.s]} ${x.t}</div>`)}</div></div>`;
}
const tarefasTxt = a => (a ? a.map(x => ICO[x.s] + ' ' + x.t).join('\n') : '');

export { ATEMAX, CORTEMAX, PEDMAX, FIMRE, ATETXT, parseTarefas, ICO, tarefasCard, tarefasTxt };
