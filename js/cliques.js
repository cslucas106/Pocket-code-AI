/* Tratamento central dos cliques (data-a) de todo o app. */
import { ERRS, estado, gh, html, loadCfg, prefs, salvar, toast } from './base.js';
import { desenhaAnexos } from './anexos.js';
import { chatProteger, saveChat } from './armazem-chats.js';
import { fileMenu } from './arquivos.js';
import { baixaArquivo, exportBackup, importBackup, telClear, telExport } from './backup.js';
import { copiaMensagem, editaMensagem, executaMissao } from './chat-envio.js';
import { desenhaChat } from './chat-render.js';
import { cancelarMissao, missaoToggle } from './missao.js';
import { equipeToggle } from './equipe-agentes.js';
import { alternaBloco } from './markdown.js';
import { escolherPensamento, escolherTamanho, desenhaCabecalho } from './cabecalho-abas.js';
import { mkRepo, openRepo } from './cards-repo-projeto.js';
import { chatMenu, limpaTodosChats, newChat, useChat } from './chats-lista.js';
import { ateToggle } from './ate-terminar.js';
import { commitDoCard } from './commit-pr.js';
import { menu as cmdMenu, usar as cmdUsar } from './comandos.js';
import { cont, undoCommit } from './continuar-desfazer.js';
import { showDiff } from './diff.js';
import { applyProject } from './entrega-projeto.js';
import { actFix, actRun, wfMake } from './github-actions.js';
import { escolheGerador } from './imagens.js';
import { abreTodasSkills, escolheSkill, salvaDoCard, tiraFixa } from './skills-tela.js';
import { pickModel } from './modelos-ia.js';
import { genHome } from './pagina-inicial.js';
import { desenhaAjustes } from './painel-apis.js';
import { gerenciarConectores } from './conectores-ui.js';
import { preparePatch } from './patch-diagnostico.js';
import { preview } from './previa-eventos.js';
import { closePR, mergePR, previewPR } from './pull-requests.js';
import { pwaAsk } from './pwa-apps.js';
import { encerraOutras, encerraSessao, loginFlow, logout, recarregaSessoes } from './senha.js';
import { recarregaUso } from './uso-cf.js';
document.addEventListener('click', async e => {
  const b = /** @type {HTMLButtonElement} */ (
    /** @type {HTMLElement} */ (e.target).closest('[data-a]')
  );
  if (!b) return;
  /* data-* do botão (o HTML do app sempre põe os que cada ação usa) */
  const ds = /** @type {Record<string, string>} */ (b.dataset);
  const a = ds.a;
  if (a === 'commit' || a === 'pr') commitDoCard(ds.k, a);
  else if (a === 'pcommit' || a === 'ppr') applyProject(ds.k, a === 'ppr' ? 'pr' : 'commit');
  else if (a === 'cont') cont();
  else if (a === 'home') genHome(b);
  else if (a === 'undo')
    undoCommit(
      ds.sha,
      ds.br,
      () => {
        const st = b.closest('.st');
        if (st) {
          const h = html`<span style="color:var(--brand)">Commit desfeito.</span>`;
          st.innerHTML = h;
          estado.statusCards[st.id.slice(2)] = h;
        }
      },
      b
    );
  else if (a === 'conectores') await gerenciarConectores();
  else if (a === 'auto') {
    prefs.auto = prefs.auto === false;
    salvar('pf', prefs);
    desenhaAjustes();
  } else if (a === 'lerauto') {
    prefs.ler = prefs.ler === false;
    salvar('pf', prefs);
    desenhaAjustes();
  } else if (a === 'skauto') {
    prefs.skAuto = !prefs.skAuto;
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
  } else if (a === 'actrun') actRun(ds.br, ds.dir);
  else if (a === 'actfix') actFix(+ds.run, ds.br, ds.dir);
  else if (a === 'wfmake') wfMake();
  else if (a === 'prev') preview(ds.k);
  else if (a === 'mergepr')
    mergePR(
      +ds.n,
      () => {
        const st = b.closest('.st');
        if (st) {
          const h = html`<span style="color:var(--brand)">PR #${ds.n} aceito e branch apagada.</span><div class="hint">O site atualiza em cerca de 1 minuto.</div>`;
          st.innerHTML = h;
          estado.statusCards[st.id.slice(2)] = h;
        }
      },
      b
    );
  else if (a === 'closepr') {
    if (await closePR({ number: +ds.n })) {
      const st = b.closest('.st');
      if (st) {
        const h = html`<span style="color:var(--brand)">PR #${ds.n} fechado sem aceitar.</span><div class="hint">A branch continua existindo; para apagá-la use 🗑 Apagar branch no seletor do topo.</div>`;
        st.innerHTML = h;
        estado.statusCards[st.id.slice(2)] = h;
      }
    }
  } else if (a === 'rmimg') {
    estado.imgs.splice(+ds.i, 1);
    desenhaAnexos();
  } else if (a === 'fmenu') {
    e.preventDefault();
    fileMenu(ds.p);
  } else if (a === 'newchat') newChat();
  else if (a === 'clearchats') limpaTodosChats();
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
  } else if (a === 'patch') preparePatch(ds.k, b);
  else if (a === 'mkrepo') mkRepo(ds.k, ds.v === 'priv');
  else if (a === 'openrepo') openRepo(ds.r, ds.b);
  else if (a === 'bkimp') importBackup();
  else if (a === 'pwa') pwaAsk(ds.d, b);
  else if (a === 'tam') escolherTamanho();
  else if (a === 'pens') escolherPensamento();
  else if (a === 'imgger') escolheGerador(desenhaAjustes);
  else if (a === 'skills') abreTodasSkills();
  else if (a === 'skillsel') escolheSkill();
  else if (a === 'skilltira') tiraFixa(ds.p);
  else if (a === 'skillsalva') salvaDoCard(ds.k, b);
  else if (a === 'ate') ateToggle();
  else if (a === 'missao') missaoToggle();
  else if (a === 'equipe') await equipeToggle();
  else if (a === 'missao-aprovar') executaMissao(+ds.i);
  else if (a === 'missao-cancelar') {
    if (cancelarMissao(+ds.i)) {
      saveChat();
      desenhaChat();
    }
  } else if (a === 'cmds') cmdMenu();
  else if (a === 'ateprev') previewPR({ number: +ds.n, head: { ref: ds.br } });
  else if (a === 'cmdusar') cmdUsar(ds.i);
  else if (a === 'resauto') {
    prefs.res = prefs.res === false;
    salvar('pf', prefs);
    desenhaAjustes();
  } else if (a === 'openchat') useChat(ds.id);
  else if (a === 'chatmenu') {
    e.preventDefault();
    chatMenu(ds.id);
  } else if (a === 'diff') showDiff(ds.k);
  else if (a === 'cbtog') alternaBloco(b);
  else if (a === 'cbdl') {
    const code = estado.blocosCodigo[+ds.n];
    if (code == null) return;
    baixaArquivo(ds.f || 'codigo.txt', code, 'text/plain;charset=utf-8');
    toast('Arquivo baixado: ' + (ds.f || 'codigo.txt') + '. Procure na pasta Downloads.', 5000);
  } else if (a === 'msgcopy') copiaMensagem(ds.i, b);
  else if (a === 'msgedit') editaMensagem(ds.i);
  else if (a === 'copy') {
    try {
      await navigator.clipboard.writeText(estado.blocosCodigo[ds.n]);
      b.textContent = 'Copiado';
      setTimeout(() => (b.textContent = 'Copiar'), 1200);
    } catch {
      toast('Não foi possível copiar');
    }
  } else if (a === 'use') {
    e.preventDefault();
    prefs.prov = ds.p;
    salvar('pf', prefs);
    desenhaCabecalho();
    desenhaAjustes();
  } else if (a === 'models') {
    e.preventDefault();
    prefs.prov = ds.p;
    salvar('pf', prefs);
    desenhaCabecalho();
    pickModel();
  } else if (a === 'pw') {
    estado.askedPw = 1;
    if (await loginFlow()) loadCfg(true);
  } else if (a === 'logout') logout();
  else if (a === 'sessend') encerraSessao(ds.id);
  else if (a === 'sessout') encerraOutras();
  else if (a === 'sessrel') recarregaSessoes();
  else if (a === 'usorel') recarregaUso();
  else if (a === 'testgh') {
    try {
      const u = await (await gh('/user')).json();
      toast('Conectado como ' + u.login);
    } catch (x) {
      toast(x.message);
    }
  }
});
