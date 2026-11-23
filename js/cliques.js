/* Tratamento central dos cliques (data-a) de todo o app. */
import { ERRS, salvar, estado, gh, loadCfg, prefs, toast } from './base.js';
import { desenhaAnexos } from './anexos.js';
import { chatProteger } from './armazem-chats.js';
import { fileMenu } from './arquivos.js';
import { exportBackup, importBackup, telClear, telExport } from './backup.js';
import { escolherTamanho, desenhaCabecalho } from './cabecalho-abas.js';
import { mkRepo, openRepo } from './cards-repo-projeto.js';
import { chatMenu, newChat, useChat } from './chats-lista.js';
import { ateToggle } from './ate-terminar.js';
import { commitDoCard } from './commit-pr.js';
import { menu as cmdMenu, usar as cmdUsar } from './comandos.js';
import { cont, undoCommit } from './continuar-desfazer.js';
import { showDiff } from './diff.js';
import { applyProject } from './entrega-projeto.js';
import { actFix, actRun, wfMake } from './github-actions.js';
import { pickModel } from './modelos-ia.js';
import { genHome } from './pagina-inicial.js';
import { desenhaAjustes } from './painel-apis.js';
import { preparePatch } from './patch-diagnostico.js';
import { preview } from './previa-eventos.js';
import { closePR, mergePR, previewPR } from './pull-requests.js';
import { pwaAsk } from './pwa-apps.js';
import { encerraOutras, encerraSessao, loginFlow, logout, recarregaSessoes } from './senha.js';
document.addEventListener('click', async e => {
  const b = /** @type {HTMLButtonElement} */ (
    /** @type {HTMLElement} */ (e.target).closest('[data-a]')
  );
  if (!b) return;
  const a = b.dataset.a;
  if (a === 'commit' || a === 'pr') commitDoCard(b.dataset.k, a);
  else if (a === 'pcommit' || a === 'ppr') applyProject(b.dataset.k, a === 'ppr' ? 'pr' : 'commit');
  else if (a === 'cont') cont();
  else if (a === 'home') genHome(b);
  else if (a === 'undo')
    undoCommit(
      b.dataset.sha,
      b.dataset.br,
      () => {
        const st = b.closest('.st');
        if (st) {
          const h = '<span style="color:var(--g2)">Commit desfeito.</span>';
          st.innerHTML = h;
          estado.statusCards[st.id.slice(2)] = h;
        }
      },
      b
    );
  else if (a === 'auto') {
    prefs.auto = prefs.auto === false;
    salvar('pf', prefs);
    desenhaAjustes();
  } else if (a === 'lerauto') {
    prefs.ler = prefs.ler === false;
    salvar('pf', prefs);
    desenhaAjustes();
  } else if (a === 'chkauto') {
    prefs.chk = prefs.chk === false;
    salvar('pf', prefs);
    desenhaAjustes();
  } else if (a === 'actauto') {
    prefs.act = prefs.act === false;
    salvar('pf', prefs);
    desenhaAjustes();
  } else if (a === 'actfixauto') {
    prefs.actfix = prefs.actfix !== true;
    salvar('pf', prefs);
    desenhaAjustes();
  } else if (a === 'actrun') actRun(b.dataset.br, b.dataset.dir);
  else if (a === 'actfix') actFix(+b.dataset.run, b.dataset.br, b.dataset.dir);
  else if (a === 'wfmake') wfMake();
  else if (a === 'prev') preview(b.dataset.k);
  else if (a === 'mergepr')
    mergePR(
      +b.dataset.n,
      () => {
        const st = b.closest('.st');
        if (st) {
          const h =
            '<span style="color:var(--g2)">PR #' +
            b.dataset.n +
            ' aceito e branch apagada.</span><div class="hint">O site atualiza em cerca de 1 minuto.</div>';
          st.innerHTML = h;
          estado.statusCards[st.id.slice(2)] = h;
        }
      },
      b
    );
  else if (a === 'closepr') {
    if (await closePR({ number: +b.dataset.n })) {
      const st = b.closest('.st');
      if (st) {
        const h =
          '<span style="color:var(--g2)">PR #' +
          b.dataset.n +
          ' fechado sem aceitar.</span><div class="hint">A branch continua existindo; para apagá-la use 🗑 Apagar branch no seletor do topo.</div>';
        st.innerHTML = h;
        estado.statusCards[st.id.slice(2)] = h;
      }
    }
  } else if (a === 'rmimg') {
    estado.imgs.splice(+b.dataset.i, 1);
    desenhaAnexos();
  } else if (a === 'fmenu') {
    e.preventDefault();
    fileMenu(b.dataset.p);
  } else if (a === 'newchat') newChat();
  else if (a === 'bkexp') exportBackup();
  else if (a === 'telexp') telExport();
  else if (a === 'telclr') telClear();
  else if (a === 'errclr') {
    ERRS.length = 0;
    salvar('errs', ERRS, 1);
    desenhaAjustes();
  } else if (a === 'proteger') {
    const r = await chatProteger(true);
    desenhaAjustes();
    toast(
      r === 'sim'
        ? 'Pronto: os chats estão protegidos.'
        : 'O navegador não liberou a proteção agora. Instalar o app na tela inicial costuma ajudar.',
      7000
    );
  } else if (a === 'patch') preparePatch(b.dataset.k, b);
  else if (a === 'mkrepo') mkRepo(b.dataset.k, b.dataset.v === 'priv');
  else if (a === 'openrepo') openRepo(b.dataset.r, b.dataset.b);
  else if (a === 'bkimp') importBackup();
  else if (a === 'pwa') pwaAsk(b.dataset.d, b);
  else if (a === 'tam') escolherTamanho();
  else if (a === 'ate') ateToggle();
  else if (a === 'cmds') cmdMenu();
  else if (a === 'ateprev') previewPR({ number: +b.dataset.n, head: { ref: b.dataset.br } });
  else if (a === 'cmdusar') cmdUsar(b.dataset.i);
  else if (a === 'resauto') {
    prefs.res = prefs.res === false;
    salvar('pf', prefs);
    desenhaAjustes();
  } else if (a === 'openchat') useChat(b.dataset.id);
  else if (a === 'chatmenu') {
    e.preventDefault();
    chatMenu(b.dataset.id);
  } else if (a === 'diff') showDiff(b.dataset.k);
  else if (a === 'copy') {
    try {
      await navigator.clipboard.writeText(estado.blocosCodigo[b.dataset.n]);
      b.textContent = 'Copiado';
      setTimeout(() => (b.textContent = 'Copiar'), 1200);
    } catch {
      toast('Não foi possível copiar');
    }
  } else if (a === 'use') {
    e.preventDefault();
    prefs.prov = b.dataset.p;
    salvar('pf', prefs);
    desenhaCabecalho();
    desenhaAjustes();
  } else if (a === 'models') {
    e.preventDefault();
    prefs.prov = b.dataset.p;
    salvar('pf', prefs);
    desenhaCabecalho();
    pickModel();
  } else if (a === 'pw') {
    estado.askedPw = 1;
    if (await loginFlow()) loadCfg();
  } else if (a === 'logout') logout();
  else if (a === 'sessend') encerraSessao(b.dataset.id);
  else if (a === 'sessout') encerraOutras();
  else if (a === 'sessrel') recarregaSessoes();
  else if (a === 'testgh') {
    try {
      const u = await (await gh('/user')).json();
      toast('Conectado como ' + u.login);
    } catch (x) {
      toast(x.message);
    }
  }
});
