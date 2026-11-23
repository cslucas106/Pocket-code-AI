/* Editar arquivo na mão (sem IA). */
/* Editar arquivo na mão (sem IA) */
import { $, estado, readFile, toast } from './base.js';
import { apply } from './commit-pr.js';
import { pergunta } from './dialogos.js';
import { showDiff } from './diff.js';
let caminhoEditado = '',
  textoOriginal = '';
async function editFile(p) {
  if (!estado.repo || !estado.branch) return toast('Escolha repositório e branch.');
  const f = estado.tree.find(x => x.path === p) || /** @type {ArquivoArvore} */ ({});
  if (f.size > 200000) return toast('Arquivo grande demais para editar aqui (máx. 200 KB).', 6000);
  try {
    toast('Abrindo ' + p + '…', 60000);
    const c = await readFile(p);
    $('#toast').style.display = 'none';
    if (c.includes('\u0000'))
      return toast('Esse arquivo não é de texto e não dá para editar aqui.', 6000);
    caminhoEditado = p;
    textoOriginal = c;
    estado.statusCards.ed = '';
    $('#s-ed').innerHTML = '';
    $('#edt').textContent = 'Editar · ' + p;
    $('#edta').value = c;
    $('#edw').classList.add('on');
  } catch (e) {
    toast(e.message, 8000);
  }
}
const edGet = () => {
  estado.cards.ed = {
    path: caminhoEditado,
    code: $('#edta').value,
    msg: 'Editar ' + caminhoEditado
  };
  return 'ed';
};
async function edSave(mode) {
  const code = $('#edta').value;
  if (code === textoOriginal) return toast('Nenhuma mudança para salvar.');
  await apply(edGet(), mode);
  if (/Commit feito|PR criado/.test(estado.statusCards.ed || '')) textoOriginal = code;
}
$('#eddf').onclick = () => showDiff(edGet());
$('#edsv').onclick = () => edSave('commit');
$('#edpr').onclick = () => edSave('pr');
$('#edx').onclick = async () => {
  if (
    $('#edta').value !== textoOriginal &&
    !(await pergunta('Fechar sem salvar? As mudanças serão perdidas.', {
      sim: 'Fechar sem salvar',
      nao: 'Continuar editando',
      perigo: true
    }))
  )
    return;
  $('#edw').classList.remove('on');
  $('#edta').value = '';
};

export { caminhoEditado, textoOriginal, editFile, edGet, edSave };
