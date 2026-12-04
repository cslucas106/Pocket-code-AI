/* Backup dos chats (exportar, importar, lembrete) e exportar/limpar o painel de teste das IAs. */
/* Backup dos chats */
import {
  carregar,
  servidor,
  salvar,
  indiceChats,
  chaveChat,
  donoDosChats,
  estado,
  logErr,
  telSave,
  toast
} from './base.js';
import { pickFile } from './anexos.js';
import { CHATMAX, chatChaves, chatEsperando, chatGravar, chatLer } from './armazem-chats.js';
import { desenhaChat } from './chat-render.js';
import { desenhaListaChats } from './chats-lista.js';
import { pergunta } from './dialogos.js';
import { cleanAct } from './github-actions.js';
import { cleanPr } from './ate-terminar.js';
import { desenhaAjustes } from './painel-apis.js';
function baixaArquivo(name, text, tipo = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: tipo }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function exportBackup() {
  if (chatEsperando()) return;
  const data = {};
  for (const k of chatChaves()) data[k] = chatLer(k); /* mensagens: IndexedDB (armazem-chats.js) */
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && /^chats:/.test(k)) data[k] = carregar(k, null);
    }
  } catch {} /* listas de chats: localStorage */
  const n = Object.keys(data).filter(k => k.startsWith('chat:')).length;
  if (!n) return toast('Ainda não há chats para exportar.');
  baixaArquivo(
    'pocketcode-backup-' + new Date().toISOString().slice(0, 10) + '.json',
    JSON.stringify({ app: 'pocketcode-chats', v: 1, date: new Date().toISOString(), data })
  );
  salvar('bkdate', Date.now());
  toast('Backup com ' + n + ' chat(s) gerado. Procure na pasta Downloads.', 7000);
}
/* Lembrete: ao abrir o app, se há chats e o último backup passou de 7 dias (ou nunca houve), pergunta se quer exportar. Se disser que não, só volta a perguntar no dia seguinte. */
const BKDAYS = 7;
function bkChats() {
  let n = 0;
  for (const k of chatChaves()) {
    const a = chatLer(k);
    if (Array.isArray(a) && a.some(x => x && x.role === 'user')) n++;
  }
  return n;
}
function bkRemind() {
  try {
    if (!bkChats()) return;
    const now = Date.now(),
      day = 864e5,
      last = +carregar('bkdate', 0) || 0,
      snz = +carregar('bksnooze', 0) || 0;
    if (last && now - last < BKDAYS * day) return;
    if (snz && now - snz < day) return;
    setTimeout(async () => {
      if (estado.busy || servidor.locked || servidor.ok === false) return;
      const d = Math.floor((now - last) / day);
      if (
        await pergunta(
          (last
            ? 'Faz ' + d + ' dia(s) que você não faz backup dos chats.'
            : 'Você ainda não fez backup dos seus chats.') +
            '\n\nSe você limpar os dados do navegador, eles somem. Exportar o backup agora? (vai para a pasta Downloads)',
          { sim: 'Exportar backup', nao: 'Agora não' }
        )
      )
        exportBackup();
      else salvar('bksnooze', Date.now());
    }, 4000);
  } catch (e) {
    logErr('lembrete de backup', e);
  }
}
/* Painel de teste das IAs: exportar e limpar (os registros ficam em estado.telemetria; não entram no backup dos chats) */
function telExport() {
  if (!estado.telemetria.length) return toast('Ainda não há registros.');
  baixaArquivo(
    'pocketcode-teste-ias-' + new Date().toISOString().slice(0, 10) + '.json',
    JSON.stringify({
      app: 'pocketcode-tel',
      v: 1,
      date: new Date().toISOString(),
      registros: estado.telemetria
    })
  );
  toast(estado.telemetria.length + ' registro(s) exportado(s). Procure na pasta Downloads.', 6000);
}
async function telClear() {
  if (!estado.telemetria.length) return;
  if (
    !(await pergunta(
      'Apagar os ' +
        estado.telemetria.length +
        ' registros do painel de teste das IAs? Os chats não são afetados.',
      { sim: 'Apagar', perigo: true }
    ))
  )
    return;
  estado.telemetria = [];
  telSave();
  desenhaAjustes();
  toast('Registros apagados.');
}
const cleanMsgs = a =>
  (Array.isArray(a) ? a : [])
    .filter(
      x =>
        x && ['user', 'assistant', 'err', 'info'].includes(x.role) && typeof x.content === 'string'
    )
    .slice(-CHATMAX)
    .map(x => ({
      role: x.role,
      content: x.content,
      ...(typeof x.show === 'string' ? { show: x.show } : {}),
      ...(typeof x.via === 'string' ? { via: x.via } : {}),
      ...(typeof x.th === 'string' && x.th ? { th: x.th.slice(-20000) } : {}),
      ...(+x.img > 0 ? { img: Math.min(4, +x.img | 0) } : {}),
      ...(x.cut ? { cut: 1 } : {}),
      ...(x.auto ? { auto: 1 } : {}),
      ...(x.ate ? { ate: 1 } : {}),
      ...(x.missaoPlano ? { missaoPlano: true } : {}),
      ...(typeof x.missaoRepo === 'string' ? { missaoRepo: x.missaoRepo } : {}),
      ...(typeof x.missaoBranch === 'string' ? { missaoBranch: x.missaoBranch } : {}),
      ...(x.missaoStatus === 'aprovada' || x.missaoStatus === 'cancelada'
        ? { missaoStatus: x.missaoStatus }
        : {}),
      ...(x.role === 'info' && cleanPr(x.pr) ? { pr: cleanPr(x.pr) } : {}),
      ...(x.role === 'info' && x.act && typeof x.act === 'object' ? { act: cleanAct(x.act) } : {})
    }));
function importBackup() {
  if (chatEsperando()) return;
  if (estado.busy) return toast('Espere a IA terminar antes de importar.');
  pickFile('.json,application/json', false, async ([f]) => {
    if (!f) return;
    try {
      const j = JSON.parse(await f.text()),
        d = j && j.app === 'pocketcode-chats' && j.data;
      if (!d || typeof d !== 'object') throw Error('Esse arquivo não é um backup do PocketCode.');
      const ks = Object.keys(d).filter(k => /^chats?:/.test(k)),
        n = ks.filter(k => k.startsWith('chat:')).length;
      if (!n) throw Error('O backup não tem nenhum chat.');
      if (
        !(await pergunta(
          'Importar ' +
            n +
            ' chat(s) deste backup? Chats com o mesmo código serão substituídos pelos do backup; os outros continuam como estão.',
          { sim: 'Importar' }
        ))
      )
        return;
      for (const k of ks) {
        if (k.startsWith('chat:')) chatGravar(k, cleanMsgs(d[k]));
        else {
          const o = d[k],
            ol =
              o && Array.isArray(o.list)
                ? o.list
                    .filter(x => x && /^c[a-z0-9]*$/.test(x.id) && typeof x.name === 'string')
                    .map(x => ({ id: x.id, name: x.name.slice(0, 60) }))
                : [];
          if (!ol.length) continue;
          const c = carregar(k, null);
          if (c && Array.isArray(c.list)) {
            ol.forEach(x => {
              if (!c.list.some(y => y.id === x.id)) c.list.push(x);
            });
            salvar(k, c);
          } else salvar(k, { list: ol, cur: ol.some(x => x.id === o.cur) ? o.cur : ol[0].id });
        }
      }
      estado.listaChats = indiceChats(donoDosChats());
      estado.chatKey = chaveChat(donoDosChats(), estado.listaChats.cur);
      estado.chat = chatLer(estado.chatKey) || [];
      estado.statusCards = {};
      estado.live = '';
      desenhaChat();
      desenhaListaChats();
      toast(n + ' chat(s) importado(s).', 6000);
    } catch (e) {
      toast(e instanceof SyntaxError ? 'Esse arquivo não é um backup válido.' : e.message, 8000);
    }
  });
}

export {
  baixaArquivo,
  exportBackup,
  BKDAYS,
  bkChats,
  bkRemind,
  telExport,
  telClear,
  cleanMsgs,
  importBackup
};
