/* Tratamento central dos cliques (data-a) de todo o app. */
import{ERRS,Sv,estado,gh,loadCfg,pf,toast}from'./base.js';
import{rPrev}from'./anexos.js';
import{chatProteger}from'./armazem-chats.js';
import{fileMenu}from'./arquivos.js';
import{exportBackup,importBackup,telClear,telExport}from'./backup.js';
import{escolherTamanho,hdr}from'./cabecalho-abas.js';
import{mkRepo,openRepo}from'./cards-repo-projeto.js';
import{chatMenu,newChat,useChat}from'./chats-lista.js';
import{ateToggle}from'./ate-terminar.js';
import{apply}from'./commit-pr.js';
import{menu as cmdMenu,usar as cmdUsar}from'./comandos.js';
import{cont,undoCommit}from'./continuar-desfazer.js';
import{showDiff}from'./diff.js';
import{applyProject}from'./entrega-projeto.js';
import{actFix,actRun,wfMake}from'./github-actions.js';
import{pickModel}from'./modelos-ia.js';
import{genHome}from'./pagina-inicial.js';
import{rSet}from'./painel-apis.js';
import{preparePatch}from'./patch-diagnostico.js';
import{preview}from'./previa-eventos.js';
import{closePR,mergePR,previewPR}from'./pull-requests.js';
import{pwaAsk}from'./pwa-apps.js';
import{loginFlow,logout}from'./senha.js';
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;
 if(a==='commit'||a==='pr')apply(b.dataset.k,a);
 else if(a==='pcommit'||a==='ppr')applyProject(b.dataset.k,a==='ppr'?'pr':'commit');
 else if(a==='cont')cont()
 else if(a==='home')genHome(b)
 else if(a==='undo')undoCommit(b.dataset.sha,b.dataset.br,()=>{const st=b.closest('.st');if(st){const h='<span style="color:var(--g2)">Commit desfeito.</span>';st.innerHTML=h;estado.CS[st.id.slice(2)]=h}},b)
 else if(a==='auto'){pf.auto=pf.auto===false;Sv('pf',pf);rSet()}
 else if(a==='lerauto'){pf.ler=pf.ler===false;Sv('pf',pf);rSet()}
 else if(a==='chkauto'){pf.chk=pf.chk===false;Sv('pf',pf);rSet()}
 else if(a==='actauto'){pf.act=pf.act===false;Sv('pf',pf);rSet()}
 else if(a==='actfixauto'){pf.actfix=pf.actfix!==true;Sv('pf',pf);rSet()}
 else if(a==='actrun')actRun(b.dataset.br,b.dataset.dir)
 else if(a==='actfix')actFix(+b.dataset.run,b.dataset.br,b.dataset.dir)
 else if(a==='wfmake')wfMake()
 else if(a==='prev')preview(b.dataset.k)
 else if(a==='mergepr')mergePR(+b.dataset.n,()=>{const st=b.closest('.st');if(st){const h='<span style="color:var(--g2)">PR #'+b.dataset.n+' aceito e branch apagada.</span><div class="hint">O site atualiza em cerca de 1 minuto.</div>';st.innerHTML=h;estado.CS[st.id.slice(2)]=h}},b)
 else if(a==='closepr'){if(await closePR({number:+b.dataset.n})){const st=b.closest('.st');if(st){const h='<span style="color:var(--g2)">PR #'+b.dataset.n+' fechado sem aceitar.</span><div class="hint">A branch continua existindo; para apagá-la use 🗑 Apagar branch no seletor do topo.</div>';st.innerHTML=h;estado.CS[st.id.slice(2)]=h}}}
 else if(a==='rmimg'){estado.imgs.splice(+b.dataset.i,1);rPrev()}
 else if(a==='fmenu'){e.preventDefault();fileMenu(b.dataset.p)}
 else if(a==='newchat')newChat()
 else if(a==='bkexp')exportBackup()
 else if(a==='telexp')telExport()
 else if(a==='telclr')telClear()
 else if(a==='errclr'){ERRS.length=0;Sv('errs',ERRS,1);rSet()}
 else if(a==='proteger'){const r=await chatProteger(true);rSet();toast(r==='sim'?'Pronto: os chats estão protegidos.':'O navegador não liberou a proteção agora. Instalar o app na tela inicial costuma ajudar.',7000)}
 else if(a==='patch')preparePatch(b.dataset.k,b)
 else if(a==='mkrepo')mkRepo(b.dataset.k,b.dataset.v==='priv')
 else if(a==='openrepo')openRepo(b.dataset.r,b.dataset.b)
 else if(a==='bkimp')importBackup()
 else if(a==='pwa')pwaAsk(b.dataset.d,b)
 else if(a==='tam')escolherTamanho()
 else if(a==='ate')ateToggle()
 else if(a==='cmds')cmdMenu()
 else if(a==='ateprev')previewPR({number:+b.dataset.n,head:{ref:b.dataset.br}})
 else if(a==='cmdusar')cmdUsar(b.dataset.i)
 else if(a==='resauto'){pf.res=pf.res===false;Sv('pf',pf);rSet()}
 else if(a==='openchat')useChat(b.dataset.id)
 else if(a==='chatmenu'){e.preventDefault();chatMenu(b.dataset.id)}
 else if(a==='diff')showDiff(b.dataset.k)
 else if(a==='copy'){try{await navigator.clipboard.writeText(estado.CB[b.dataset.n]);b.textContent='Copiado';setTimeout(()=>b.textContent='Copiar',1200)}catch{toast('Não foi possível copiar')}}
 else if(a==='use'){e.preventDefault();pf.prov=b.dataset.p;Sv('pf',pf);hdr();rSet()}
 else if(a==='models'){e.preventDefault();pf.prov=b.dataset.p;Sv('pf',pf);hdr();pickModel()}
 else if(a==='pw'){estado.askedPw=1;if(await loginFlow())loadCfg()}
 else if(a==='logout')logout()
 else if(a==='testgh'){try{const u=await(await gh('/user')).json();toast('Conectado como '+u.login)}catch(x){toast(x.message)}}
});
