/* Base do app (MÓDULO): utilidades ($, L, Sv, esc, toast, logErr), provedores de IA, chaves dos chats, painel de teste das IAs,
   chamadas ao GitHub pelo proxy (gh, readFile...) e o ESTADO compartilhado do app (repo, branch, chat, busy...). */
/* ESTADO compartilhado do app: o que vários arquivos leem E trocam. Ler e trocar sempre por aqui (estado.repo, estado.chat=[]...).
   repo/branch: repositório e branch ativos | free: Chat livre | CI: lista de chats do repositório | chatKey/chat: chat aberto e suas mensagens
   ctx: arquivos marcados no contexto | tree: arquivos da branch | CH/CB/CS: cards, blocos de código e status dos cards desenhados
   busy: a IA (ou o app) está trabalhando | stopReq: o usuário tocou em ⏹ | live: texto da resposta chegando | TEL: painel de teste das IAs
   askedPw: já pediu a senha | imgs: imagens anexadas à próxima mensagem
   pvErrs/pvFiles/pvPR: erros, arquivos e PR da prévia aberta. Os valores iniciais são postos no arquivo de cada assunto, ao carregar. */
const estado={};
/* GANCHOS: funções da tela que a base precisa chamar. A base não pode importar da tela (a tela usa a base ao carregar: seria um ciclo),
   então cada tela se pendura aqui ao carregar (ganchos.rSet=rSet no painel-apis.js etc.). Antes disso, não fazem nada. */
const ganchos={hdr(){},rFiles(){},rSet(){},async loginFlow(){return false},ctxSync(){}};
const $=s=>document.querySelector(s);
const L=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v??d}catch{return d}};
let svWarn=0;
/* grava no navegador; devolve false se não coube (armazenamento cheio). q=1 não avisa na tela */
const Sv=(k,v,q)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{if(!q&&Date.now()-svWarn>20000){svWarn=Date.now();try{toast('Não consegui salvar no navegador (armazenamento cheio). Apague chats antigos.',8000)}catch{}}return false}};
/* Erros que não aparecem na tela: guarda os últimos ERRMAX (aba Ajustes → Últimos erros). onde = texto curto; aviso = texto de toast (opcional) */
const ERRMAX=20;let ERRS=L('errs',[]);if(!Array.isArray(ERRS))ERRS=[];
function logErr(onde,e,aviso){try{ERRS.push({t:Date.now(),w:String(onde).slice(0,60),m:String((e&&e.message)||e||'erro').slice(0,200)});if(ERRS.length>ERRMAX)ERRS.splice(0,ERRS.length-ERRMAX);Sv('errs',ERRS,1);if(aviso)toast(aviso,6000)}catch{}}
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const PROV={
 gemini:{n:'Gemini',m:'gemini-2.5-flash',u:'https://aistudio.google.com/apikey',e:'GEMINI_API_KEY'},
 groq:{n:'Groq',m:'llama-3.3-70b-versatile',u:'https://console.groq.com/keys',e:'GROQ_API_KEY'},
 openrouter:{n:'OpenRouter',m:'meta-llama/llama-3.3-70b-instruct:free',u:'https://openrouter.ai/keys',e:'OPENROUTER_API_KEY'}
};
const CHIPS=['🐛 Revisar bugs|Revise os arquivos em contexto e liste bugs e riscos, com correções.','🧹 Organizar o código|Organize o código do arquivo em contexto (nomes mais claros, partes repetidas juntas, funções menores) sem mudar o que ele faz, e explique as mudanças de forma simples.','🚀 Adicionar uma função|Adicione esta nova função ao app: ','📖 Explicar código|Explique como o código em contexto funciona, de forma resumida.'];
let pf=L('pf',{prov:'',models:{}}),SRV={github:false,protected:false,ai:{},ok:null};
/* IAs personalizadas: o app guarda nome, endereço, modelo, formato (f) e autenticação (a) em pf.custom; a chave fica no Cloudflare como segredo CUSTOM_..._KEY.
   Cada uma entra em PROV com a chave 'c_<id>' e c:1, então o resto do app trata como qualquer provedor. */
function mergeCustom(){
 for(const k of Object.keys(PROV))if(PROV[k].c)delete PROV[k];
 for(const c of (pf.custom||[]))PROV['c_'+c.id]={n:c.n,m:c.m,u:'',e:c.e,c:1,url:c.u,f:c.f||'openai',a:c.a||''};
 if(pf.prov&&!PROV[pf.prov]){pf.prov='gemini';Sv('pf',pf)}
}
const syncCustom=()=>{mergeCustom();for(const k in PROV)if(PROV[k].c)SRV.ai[k]=(SRV.custom||[]).includes(PROV[k].e)};
/* o que o proxy precisa saber sobre o provedor (corpo do /api/chat e consulta do /api/models) */
const pbody=k=>{const p=PROV[k];return p&&p.c?{provider:'custom',custom:{u:p.url,k:p.e,f:p.f||'openai',a:p.a||''}}:{provider:k}};
const pq=k=>{const p=PROV[k];return p&&p.c?'provider=custom&u='+encodeURIComponent(p.url)+'&k='+encodeURIComponent(p.e)+'&f='+encodeURIComponent(p.f||'openai')+'&a='+encodeURIComponent(p.a||''):'provider='+encodeURIComponent(k)};
mergeCustom();
/* preferências de funções que saíram do app (planejar, plano em tarefas, fila de modelos, teste junto, oferta de resumo): apaga do aparelho */
if(['plan','task','fila','perfis','teste','resumo'].some(k=>k in pf)){for(const k of ['plan','task','fila','perfis','teste','resumo'])delete pf[k];Sv('pf',pf)}
const ck=(r,id)=>'chat:'+(r||'')+(id&&id!=='c1'?'#'+id:'');
const ik=r=>'chats:'+(r||'');
const cidx=r=>{let x=L(ik(r),null);if(!x||!Array.isArray(x.list)||!x.list.length){x={list:[{id:'c1',name:'Chat 1'}],cur:'c1'};Sv(ik(r),x)}if(!x.list.some(c=>c.id===x.cur)){x.cur=x.list[0].id;Sv(ik(r),x)}return x};
/* Chat livre: conversa com a IA sem repositório. Usa o espaço de chats '_livre' (chat:_livre, chats:_livre) em vez do repositório. */
const FREE='_livre';estado.free=L('free',false);
const exitFree=()=>{if(estado.free){estado.free=false;Sv('free',false)}};
estado.CI=cidx(estado.free?FREE:L('repo',''));
/* chat começa vazio: as mensagens são carregadas do IndexedDB (armazem-chats.js) e postas aqui por chatInicial(), chamado pelo iniciar.js */
estado.repo=L('repo','');estado.branch=L('branch','');estado.ctx=L('ctx',[]);estado.chat=[];
const cr=()=>estado.free?FREE:estado.repo;/* dono dos chats: '_livre' ou o repositório */
estado.chatKey=ck(cr(),estado.CI.cur);
const chatName=()=>(estado.CI.list.find(c=>c.id===estado.CI.cur)||{}).name||'';
estado.tree=[];estado.treeCut=false;estado.CH={};estado.CB=[];estado.CS={};estado.busy=false;
/* Blocos de código cercados (```) de uma resposta, lidos linha a linha (mais tolerante que um regex com os erros das IAs).
   Abre numa linha que começa com ```. Fecha numa linha que é só ```. Dentro de um bloco:
   - uma linha ```file:…/```patch:…/```ler… (abertura de entrega) fecha o bloco anterior que a IA esqueceu de fechar e abre o novo;
   - num arquivo .md, uma linha ```bash (palavra) abre um bloco INTERNO (exemplo de código do README), fechado por uma linha ```;
   - fora disso, ``` seguido de texto na mesma linha fecha o bloco (o resto da linha volta a ser texto).
   Devolve [{info, code, a, b, ok}]: a = início da linha de abertura, b = fim do bloco no texto, ok = fechado (false = a resposta acabou dentro dele). */
const ENTREGA=/^(file|patch|repo):|^(ler|buscar|projeto|tarefas)\s*$/i;
function blocos(t){
 t=String(t||'');const out=[];let pos=0,cur=null,prof=0;
 const fim=(b,ok)=>{cur.b=b;cur.ok=ok;cur.code=cur.ls.join('\n');delete cur.ls;out.push(cur);cur=null};
 for(const l of t.split('\n')){
  const ini=pos,nl=pos+l.length;pos=nl+1;
  const f=/^([ \t]{0,3})```(.*)$/.exec(l);
  if(!cur){if(f){cur={info:f[2].trim(),a:ini,ls:[]};prof=0}continue}
  if(!f){cur.ls.push(l);continue}
  const inf=f[2].trim();
  if(!inf){if(prof){prof--;cur.ls.push(l)}else fim(Math.min(nl+1,t.length),true);continue}
  if(!prof&&ENTREGA.test(inf)){fim(ini,true);cur={info:inf,a:ini,ls:[]};continue}
  if(/\.(md|markdown)$|^(md|markdown)$/i.test(cur.info)&&/^[\w+#.-]+$/.test(inf)){prof++;cur.ls.push(l);continue}
  if(prof){cur.ls.push(l);continue}
  const c=ini+f[1].length+3;fim(c,true);
  if(inf.startsWith('```')){cur={info:inf.slice(3).trim(),a:c,ls:[]};prof=0} /* ``````file:x: fechou e já abriu outro na mesma linha */
 }
 if(cur)fim(t.length,false);
 return out;
}
/* versão curta de uma resposta antiga: blocos de código com mais de 8 linhas viram uma linha de aviso (economiza limite da IA e espaço salvo) */
const lite=t=>{t=String(t);let o='',p=0;for(const k of blocos(t)){const n=k.code.split('\n').length;if(n<=8)continue;const f=k.info.match(/^(file|patch|repo):\s*(.+)$/i);o+=t.slice(p,k.a)+'[trecho de código antigo omitido pelo app: '+(f?f[1].toLowerCase()+' '+f[2].trim()+', ':'')+n+' linhas]'+(t[k.b-1]==='\n'?'\n':'');p=k.b}return o+t.slice(p)};
/* histórico enviado à IA: últimas 20 mensagens; só a última resposta da IA vai inteira (as antigas ficam resumidas) */
const histOf=()=>{const a=estado.chat.filter(m=>m.role!=='err'&&m.role!=='info').slice(-20),li=a.map(m=>m.role).lastIndexOf('assistant');return a.map((m,i)=>({role:m.role,content:m.role==='assistant'&&i!==li?lite(m.content):m.content}))};
/* Etapa 1: painel de teste das IAs (telemetria local). Guarda no aparelho (chave 'tel', fora do backup) os últimos TELMAX registros de resposta:
   k=tipo (chat, ler, corr, cont, teste), p=provedor, m=modelo, t1=ms até o 1º texto (só streaming), tt=ms total, e=tipo do erro, c=1 se cortada,
   pa=patch ('ok'|'falhou'), ver=autoverificação ('ok'|'erro'|'nao'), cor=correções feitas. Nunca guarda texto do chat, código nem chaves. */
const TELMAX=300;
estado.TEL=L('tel',[]);if(!Array.isArray(estado.TEL))estado.TEL=[];
estado.TEL=estado.TEL.filter(x=>x&&typeof x==='object'&&typeof x.id==='string').slice(-TELMAX);
function telSave(){
 try{localStorage.setItem('tel',JSON.stringify(estado.TEL))}
 catch{try{estado.TEL.splice(0,Math.ceil(estado.TEL.length/2));localStorage.setItem('tel',JSON.stringify(estado.TEL))}catch{}} /* cheio: descarta a metade mais antiga; nunca atrapalha o chat */
}
function telAdd(r){
 r.id=Date.now().toString(36)+Math.random().toString(36).slice(2,6);r.ts=Date.now();estado.TEL.push(r);
 while(estado.TEL.length>TELMAX){const i=estado.TEL.findIndex(x=>x.k==='teste');estado.TEL.splice(i<0?0:i,1)} /* sobrando, sai primeiro o registro de teste mais antigo */
 telSave();return r.id;
}
function telMark(id,o){const r=id&&estado.TEL.find(x=>x.id===id);if(!r)return;Object.assign(r,o);telSave()}
function telErr(e){
 if(e&&e.stopped)return 'parado';
 const m=String((e&&e.message)||''),s=e&&e.status;
 if(/demorou|parou de chegar/i.test(m))return 'tempo';
 if(/terminou sem escrever/i.test(m))return 'vazia';
 if(s===429||/quota|rate.?limit|exhaust/i.test(m))return 'cota';
 if(s===401||s===403)return 'chave';
 if(s>=500)return 'servidor';
 if(s>=400)return 'pedido';
 return 'outro';
}
const telMed=a=>{if(!a.length)return null;const b=[...a].sort((x,y)=>x-y),n=b.length;return n%2?b[(n-1)/2]:(b[n/2-1]+b[n/2])/2};
/* resumo por provedor+modelo. Registros de teste e respostas paradas por você ficam fora das contas. */
function telSum(list){
 const g={};
 for(const r of list){
  if(!r||r.k==='teste'||r.e==='parado')continue;
  const key=r.p+'\n'+r.m,x=g[key]||(g[key]={p:r.p,m:r.m,n:0,ok:0,err:{},cut:0,t1:[],tt:[],paOk:0,paN:0,vOk:0,vN:0,cor:0});
  x.n++;
  if(r.e)x.err[r.e]=(x.err[r.e]||0)+1;
  else{
   if(r.c)x.cut++;else x.ok++;
   if(typeof r.t1==='number')x.t1.push(r.t1);
   if(typeof r.tt==='number')x.tt.push(r.tt);
  }
  if(r.pa){x.paN++;if(r.pa==='ok')x.paOk++}
  if(r.ver==='ok'||r.ver==='erro'){x.vN++;if(r.ver==='ok')x.vOk++;x.cor+=+r.cor||0}
 }
 return Object.values(g).map(x=>({...x,rate:x.n?Math.round(100*x.ok/x.n):0,m1:telMed(x.t1),mt:telMed(x.tt)})).sort((a,b)=>b.n-a.n);
}
const model=()=>pf.models[pf.prov]||(PROV[pf.prov]||{}).m||'';
/* Limite de contexto por modelo. pf.ctx[provedor][modelo] = janela do modelo em tokens, como o provedor informa no /api/models
   (Gemini inputTokenLimit, OpenRouter context_length, Groq context_window...; guardada por listaModelos em modelos-ia.js).
   ctxLim() = caracteres por arquivo enviados à IA: ~35% da janela, a ~3,5 caracteres por token (sobra espaço para o histórico,
   o prompt e a resposta), entre CTXMIN e CTXMAX. Sem a janela conhecida: 120.000 no Gemini embutido e 40.000 nos demais.
   Groq embutido: no máximo 40.000, porque a conta grátis limita os tokens por minuto e recusa um pedido maior que isso. */
const CTXMIN=12000,CTXMAX=240000,CTXPAD=40000;
const ctxTok=(k=pf.prov,m=model())=>+(((pf.ctx||{})[k]||{})[m])||0;
function ctxLim(){
 const t=ctxTok();let c=t?Math.round(t*3.5*0.35):pf.prov==='gemini'?120000:CTXPAD;
 c=Math.max(CTXMIN,Math.min(CTXMAX,c));
 return pf.prov==='groq'?Math.min(c,CTXPAD):c;
}
/* limites derivados: lista de caminhos da leitura automática e resultado do bloco buscar (mesmos valores de antes com 40.000 e 120.000) */
const ctxLista=()=>{const c=ctxLim();return Math.round(c>=120000?c/6:c/10)};
const ctxBusca=()=>{const c=ctxLim();return Math.round(c>=120000?c/2:c*0.375)};
/* "1,2 mil", "1 milhão" etc., para os avisos */
const milTxt=n=>n>=1e6?(Math.round(n/1e5)/10).toLocaleString('pt-BR')+(n<2e6?' milhão':' milhões'):n>=1000?(Math.round(n/100)/10).toLocaleString('pt-BR')+' mil':String(n);
/* aviso rápido no rodapé (#toast): some sozinho depois de ms, ou no ✕ (#toast-x) */
function toast(m,ms=3200){const t=$('#toast');$('#toast-t').textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',ms)}
document.addEventListener('click',e=>{if(e.target&&e.target.closest&&e.target.closest('#toast-x')){clearTimeout(toast.t);$('#toast').style.display='none'}});

/* PWA: manifest.webmanifest, ícones PNG e sw.js são arquivos reais na raiz (index.html liga o manifesto) */
if('serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(e=>logErr('service worker',e)));

/* A senha do app não fica mais no aparelho: o login (senha.js) cria um cookie protegido no servidor. X-Requested-With prova ao proxy que o pedido veio do app. */
estado.askedPw=0;const H=()=>({'X-Requested-With':'PocketCode'});
let TEXP=L('texp','');
function tokTime(){
 const m=String(TEXP).match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) ?(UTC|[+-]\d{4})?/);
 if(!m)return NaN;const z=m[3];
 return Date.parse(m[1]+'T'+m[2]+(!z||z==='UTC'?'Z':z.slice(0,3)+':'+z.slice(3)));
}
function tokExp(){
 if(!TEXP)return '';
 const t=tokTime();
 if(isNaN(t))return '<div class="hint">Validade do token: '+esc(TEXP)+'</div>';
 const d=Math.ceil((t-Date.now())/864e5),c=d<=14?'var(--r)':d<=30?'#f0b429':'var(--g2)';
 return '<div class="hint" style="color:'+c+'">Token expira em '+new Date(t).toLocaleDateString('pt-BR')+(d>=0?' ('+d+' dia'+(d===1?'':'s')+')':' (já expirou)')+'</div>';
}
/* Proxy (as chaves ficam no Cloudflare) */
async function gh(path,o={}){
 if(SRV.ok===false||SRV.locked)throw Error(offMsg());
 if(!SRV.github)throw Error('Configure GITHUB_TOKEN no Cloudflare (aba Ajustes).');
 const r=await fetch('/api/github'+path,{...o,headers:{Accept:'application/vnd.github+json','Content-Type':'application/json',...H(),...(o.headers||{})}});
 const ex=r.headers.get('X-Token-Expiry');
 if(ex){if(ex!==TEXP){TEXP=ex;Sv('texp',ex);ganchos.rSet()}const t=tokTime();if(t&&t-Date.now()<14*864e5&&!gh.w){gh.w=1;toast('O token do GitHub expira em breve. Veja a aba Ajustes.',8000)}}
 if(!r.ok){let m=r.status;try{const j=await r.json();m=j.message||j.error||m}catch{}const er=Error('GitHub: '+m);er.st=r.status;throw er}
 return r;
}
/* sha do arquivo na branch (para atualizar em vez de criar). Arquivo novo (404) = undefined; qualquer outro erro é lançado, em vez de esconder */
async function ghSha(path,ref){try{return(await(await gh(`/repos/${estado.repo}/contents/${encodeURI(path)}?ref=${encodeURIComponent(ref)}`)).json()).sha}catch(e){if(e&&e.st===404)return undefined;throw e}}
const offMsg=()=>SRV.locked?(SRV.setup?'Defina o segredo APP_PASSWORD no Cloudflare e faça novo deploy.':'App bloqueado: toque em Definir senha na aba Ajustes.'):SRV.err==429?'Muitas senhas erradas seguidas: este aparelho foi bloqueado por 15 minutos. Espere e tente de novo.':'Proxy /api não respondeu (código '+(SRV.err||'?')+'). Confira a pasta functions/ e o deploy.';
async function loadCfg(){
 try{const r=await fetch('/api/config',{headers:H()});if(!r.ok){SRV.err=r.status;throw 0}SRV={ai:{},...(await r.json()),ok:true}}catch{SRV.ok=false}
 syncCustom();
 if(SRV.locked&&!SRV.setup&&!estado.askedPw){estado.askedPw=1;if(await ganchos.loginFlow())return loadCfg()}
 if(!SRV.ok||!pf.prov||!SRV.ai[pf.prov]){const f=Object.keys(PROV).find(k=>SRV.ai[k]);pf.prov=f||pf.prov||'gemini';Sv('pf',pf)}
 ganchos.hdr();ganchos.rSet();if(SRV.ok)ganchos.ctxSync();if(SRV.ok&&SRV.github&&estado.repo&&!estado.free)loadTree();
}
async function loadTree(){
 estado.tree=[];estado.treeCut=false;ganchos.rFiles();if(!estado.repo||!estado.branch)return;
 /* repositório muito grande (mais de 100 mil itens ou 7 MB de lista): o GitHub devolve a lista incompleta (truncated). O app usa o que veio,
    avisa, e a leitura automática completa sob demanda (pasta pela API de conteúdo; arquivo fora da lista é lido direto) */
 try{const j=await(await gh(`/repos/${estado.repo}/git/trees/${encodeURI(estado.branch)}?recursive=1`)).json();estado.tree=j.tree.filter(x=>x.type==='blob');estado.treeCut=!!j.truncated;
  if(estado.treeCut)toast('Repositório muito grande: o GitHub mandou a lista de arquivos incompleta ('+estado.tree.length+' arquivos). A IA ainda pode ler pastas e arquivos fora dela.',9000)}catch(e){toast(e.message)}
 ganchos.rFiles();
}
/* Lista paginada do GitHub (repositórios, branches, PRs, arquivos de PR): pede página por página, 100 por vez, até vir uma página
   incompleta ou juntar max itens. O proxy não repassa o cabeçalho Link, então a última página é a que vem com menos de 100. */
const PAGMAX=100;
async function ghAll(path,max=1000){
 const sep=path.includes('?')?'&':'?',out=[];
 for(let pg=1;out.length<max;pg++){
  const a=await(await gh(path+sep+'per_page='+PAGMAX+'&page='+pg)).json();
  if(!Array.isArray(a))break;out.push(...a);if(a.length<PAGMAX)break;
 }
 return out.slice(0,max);
}
const readFile=async p=>(await gh(`/repos/${estado.repo}/contents/${encodeURI(p)}?ref=${encodeURIComponent(estado.branch)}`,{headers:{Accept:'application/vnd.github.raw+json'}})).text();
const b64=s=>btoa(unescape(encodeURIComponent(s)));
/* Memória do projeto: PROJETO.md na raiz da branch ativa (opcional). Devolve o texto, ou null se não existir (o app segue normal). */
async function loadProjeto(){
 if(estado.free||!estado.repo||!estado.branch)return null;
 if(estado.tree.length&&!estado.tree.some(f=>f.path==='PROJETO.md'))return null;
 try{const c=await readFile('PROJETO.md');return c.trim()?c:null}catch{return null}
}

export{ENTREGA,blocos,estado,ganchos,$,L,Sv,ERRMAX,logErr,esc,PROV,CHIPS,mergeCustom,syncCustom,pbody,pq,ck,ik,cidx,FREE,exitFree,cr,chatName,lite,histOf,TELMAX,telSave,telAdd,telMark,telErr,telMed,telSum,model,ctxTok,ctxLim,ctxLista,ctxBusca,milTxt,CTXPAD,toast,H,tokTime,tokExp,gh,ghSha,offMsg,loadCfg,loadTree,ghAll,PAGMAX,readFile,b64,loadProjeto,svWarn,ERRS,pf,SRV,TEXP};

