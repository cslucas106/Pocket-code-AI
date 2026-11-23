const $=s=>document.querySelector(s);
const L=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v??d}catch{return d}};
let svWarn=0;
/* grava no navegador; devolve false se não coube (armazenamento cheio). q=1 não avisa na tela */
const Sv=(k,v,q)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{if(!q&&Date.now()-svWarn>20000){svWarn=Date.now();try{toast('Não consegui salvar no navegador (armazenamento cheio). Apague chats antigos.',8000)}catch{}}return false}};
/* Erros que não aparecem na tela: guarda os últimos ERRMAX (aba APIs → Últimos erros). onde = texto curto; aviso = texto de toast (opcional) */
const ERRMAX=20;let ERRS=L('errs',[]);if(!Array.isArray(ERRS))ERRS=[];
function logErr(onde,e,aviso){try{ERRS.push({t:Date.now(),w:String(onde).slice(0,60),m:String((e&&e.message)||e||'erro').slice(0,200)});if(ERRS.length>ERRMAX)ERRS.splice(0,ERRS.length-ERRMAX);Sv('errs',ERRS,1);if(aviso)toast(aviso,6000)}catch{}}
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const PROV={
 gemini:{n:'Gemini',m:'gemini-2.5-flash',u:'https://aistudio.google.com/apikey',e:'GEMINI_API_KEY'},
 groq:{n:'Groq',m:'llama-3.3-70b-versatile',u:'https://console.groq.com/keys',e:'GROQ_API_KEY'},
 openrouter:{n:'OpenRouter',m:'meta-llama/llama-3.3-70b-instruct:free',u:'https://openrouter.ai/keys',e:'OPENROUTER_API_KEY'}
};
const CHIPS=['🐛 Revisar bugs|Revise os arquivos em contexto e liste bugs e riscos, com correções.','✨ Refatorar arquivo|Refatore o arquivo em contexto mantendo o comportamento, e explique as mudanças.','🚀 Criar nova feature|Crie uma nova feature: ','📖 Explicar código|Explique como o código em contexto funciona, de forma resumida.'];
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
const ck=(r,id)=>'chat:'+(r||'')+(id&&id!=='c1'?'#'+id:'');
const ik=r=>'chats:'+(r||'');
const cidx=r=>{let x=L(ik(r),null);if(!x||!Array.isArray(x.list)||!x.list.length){x={list:[{id:'c1',name:'Chat 1'}],cur:'c1'};Sv(ik(r),x)}if(!x.list.some(c=>c.id===x.cur)){x.cur=x.list[0].id;Sv(ik(r),x)}return x};
/* Chat livre: conversa com a IA sem repositório. Usa o espaço de chats '_livre' (chat:_livre, chats:_livre) em vez do repositório. */
const FREE='_livre';let free=L('free',false);
const exitFree=()=>{if(free){free=false;Sv('free',false)}};
let CI=cidx(free?FREE:L('repo',''));
let repo=L('repo',''),branch=L('branch',''),ctx=L('ctx',[]),chat=L(ck(free?FREE:L('repo',''),CI.cur),null);
const cr=()=>free?FREE:repo;/* dono dos chats: '_livre' ou o repositório */
let chatKey=ck(cr(),CI.cur);
if(chat===null){const first=chatKey===ck(repo);chat=first?L('chat',[]):[];Sv(chatKey,chat);if(first){try{localStorage.removeItem('chat')}catch{}}}
const chatName=()=>(CI.list.find(c=>c.id===CI.cur)||{}).name||'';
let tree=[],CH={},CB=[],CS={},busy=false;
/* versão curta de uma resposta antiga: blocos de código com mais de 8 linhas viram uma linha de aviso (economiza limite da IA e espaço salvo) */
const lite=t=>String(t).replace(/```([^\n]*)\n([\s\S]*?)```/g,(m,info,code)=>{const n=code.replace(/\n$/,'').split('\n').length;if(n<=8)return m;const f=info.trim().match(/^(file|patch|repo):\s*(.+)$/i);return '[trecho de código antigo omitido pelo app: '+(f?f[1].toLowerCase()+' '+f[2].trim()+', ':'')+n+' linhas]'});
/* histórico enviado à IA: últimas 20 mensagens; só a última resposta da IA vai inteira (as antigas ficam resumidas) */
const histOf=()=>{const a=chat.filter(m=>m.role!=='err'&&m.role!=='info').slice(-20),li=a.map(m=>m.role).lastIndexOf('assistant');return a.map((m,i)=>({role:m.role,content:m.role==='assistant'&&i!==li?lite(m.content):m.content}))};
/* salva o chat atual; se o armazenamento estiver cheio, tenta uma versão mais leve e depois uma mais curta */
function saveChat(){
 const a=chat.slice(-60);if(Sv(chatKey,a,1))return true;
 const n=a.length,b=a.map((m,i)=>m.role==='assistant'&&i<n-4?{...m,content:lite(m.content)}:m);
 if(Sv(chatKey,b,1)){toast('Armazenamento quase cheio: guardei os chats com código antigo resumido. Apague chats que não usa mais.',8000);return true}
 if(Sv(chatKey,b.slice(-20),1)){toast('Armazenamento cheio: guardei só as últimas 20 mensagens. Apague chats antigos.',8000);return true}
 return Sv(chatKey,b.slice(-20));
}
/* Etapa 1: painel de teste das IAs (telemetria local). Guarda no aparelho (chave 'tel', fora do backup) os últimos TELMAX registros de resposta:
   k=tipo (chat, ler, corr, cont, teste), p=provedor, m=modelo, t1=ms até o 1º texto (só streaming), tt=ms total, e=tipo do erro, c=1 se cortada,
   pa=patch ('ok'|'falhou'), ver=autoverificação ('ok'|'erro'|'nao'), cor=correções feitas. Nunca guarda texto do chat, código nem chaves. */
const TELMAX=300;
let TEL=L('tel',[]);if(!Array.isArray(TEL))TEL=[];
TEL=TEL.filter(x=>x&&typeof x==='object'&&typeof x.id==='string').slice(-TELMAX);
function telSave(){
 try{localStorage.setItem('tel',JSON.stringify(TEL))}
 catch{try{TEL.splice(0,Math.ceil(TEL.length/2));localStorage.setItem('tel',JSON.stringify(TEL))}catch{}} /* cheio: descarta a metade mais antiga; nunca atrapalha o chat */
}
function telAdd(r){
 r.id=Date.now().toString(36)+Math.random().toString(36).slice(2,6);r.ts=Date.now();TEL.push(r);
 while(TEL.length>TELMAX){const i=TEL.findIndex(x=>x.k==='teste');TEL.splice(i<0?0:i,1)} /* sobrando, sai primeiro o registro de teste mais antigo */
 telSave();return r.id;
}
function telMark(id,o){const r=id&&TEL.find(x=>x.id===id);if(!r)return;Object.assign(r,o);telSave()}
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
/* limite de contexto de arquivos: 120.000 caracteres só quando a IA ativa é o Gemini embutido; as demais (e as personalizadas) usam 40.000 */
/* Fila de modelos por tarefa: pf.fila liga; pf.perfis guarda {rapido,forte,reserva}, cada um {k:provedor,m:modelo}. perfil() devolve {k,m} ou null (vazio, provedor removido ou sem chave no Cloudflare). */
const PERFIS=['rapido','forte','reserva'];
function perfil(id){
 const d=(pf.perfis||{})[id];
 if(!d||!d.k||!PROV[d.k]||!SRV.ai[d.k])return null;
 return{k:d.k,m:d.m||pf.models[d.k]||PROV[d.k].m};
}
/* limite de contexto de arquivos: 120.000 caracteres só se a IA ativa E todos os perfis definidos (com a fila ligada) forem o Gemini embutido; senão 40.000 */
const gemCtx=()=>pf.prov==='gemini'&&(!pf.fila||PERFIS.every(id=>{const p=perfil(id);return !p||p.k==='gemini'}));
function toast(m,ms=3200){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',ms)}

/* PWA */
(function(){
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="110" fill="#0d1117"/><path d="M190 170l-90 86 90 86M322 170l90 86-90 86" fill="none" stroke="#10b981" stroke-width="40" stroke-linecap="round" stroke-linejoin="round"/><circle cx="256" cy="256" r="22" fill="#6366f1"/></svg>';
 const icon='data:image/svg+xml,'+encodeURIComponent(svg),base=location.href.split('#')[0].split('?')[0];
 const mf={name:'PocketCode AI',short_name:'PocketCode',display:'standalone',orientation:'portrait',background_color:'#0d1117',theme_color:'#0d1117',start_url:base,scope:base.replace(/[^/]*$/,''),icons:[{src:icon,sizes:'any',type:'image/svg+xml',purpose:'any maskable'}]};
 for(const [rel,href] of [['manifest',URL.createObjectURL(new Blob([JSON.stringify(mf)],{type:'application/manifest+json'}))],['icon',icon],['apple-touch-icon',icon]]){const l=document.createElement('link');l.rel=rel;l.href=href;document.head.appendChild(l)}
})();

/* A senha do app não fica mais no aparelho: o login (senha.js) cria um cookie protegido no servidor. X-Requested-With prova ao proxy que o pedido veio do app. */
let askedPw=0;const H=()=>({'X-Requested-With':'PocketCode'});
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
 if(!SRV.github)throw Error('Configure GITHUB_TOKEN no Cloudflare (aba APIs).');
 const r=await fetch('/api/github'+path,{...o,headers:{Accept:'application/vnd.github+json','Content-Type':'application/json',...H(),...(o.headers||{})}});
 const ex=r.headers.get('X-Token-Expiry');
 if(ex){if(ex!==TEXP){TEXP=ex;Sv('texp',ex);rSet()}const t=tokTime();if(t&&t-Date.now()<14*864e5&&!gh.w){gh.w=1;toast('O token do GitHub expira em breve. Veja a aba APIs.',8000)}}
 if(!r.ok){let m=r.status;try{const j=await r.json();m=j.message||j.error||m}catch{}const er=Error('GitHub: '+m);er.st=r.status;throw er}
 return r;
}
/* sha do arquivo na branch (para atualizar em vez de criar). Arquivo novo (404) = undefined; qualquer outro erro é lançado, em vez de esconder */
async function ghSha(path,ref){try{return(await(await gh(`/repos/${repo}/contents/${encodeURI(path)}?ref=${encodeURIComponent(ref)}`)).json()).sha}catch(e){if(e&&e.st===404)return undefined;throw e}}
const offMsg=()=>SRV.locked?(SRV.setup?'Defina o segredo APP_PASSWORD no Cloudflare e faça novo deploy.':'App bloqueado: toque em Definir senha na aba APIs.'):SRV.err==429?'Muitas senhas erradas seguidas: este aparelho foi bloqueado por 15 minutos. Espere e tente de novo.':'Proxy /api não respondeu (código '+(SRV.err||'?')+'). Confira a pasta functions/ e o deploy.';
async function loadCfg(){
 try{const r=await fetch('/api/config',{headers:H()});if(!r.ok){SRV.err=r.status;throw 0}SRV={ai:{},...(await r.json()),ok:true}}catch{SRV.ok=false}
 syncCustom();
 if(SRV.locked&&!SRV.setup&&!askedPw){askedPw=1;if(await loginFlow())return loadCfg()}
 if(!SRV.ok||!pf.prov||!SRV.ai[pf.prov]){const f=Object.keys(PROV).find(k=>SRV.ai[k]);pf.prov=f||pf.prov||'gemini';Sv('pf',pf)}
 hdr();rSet();if(SRV.ok&&SRV.github&&repo&&!free)loadTree();
}
async function loadTree(){
 tree=[];rFiles();if(!repo||!branch)return;
 try{const j=await(await gh(`/repos/${repo}/git/trees/${encodeURI(branch)}?recursive=1`)).json();tree=j.tree.filter(x=>x.type==='blob')}catch(e){toast(e.message)}
 rFiles();
}
const readFile=async p=>(await gh(`/repos/${repo}/contents/${encodeURI(p)}?ref=${encodeURIComponent(branch)}`,{headers:{Accept:'application/vnd.github.raw+json'}})).text();
const b64=s=>btoa(unescape(encodeURIComponent(s)));
/* Memória do projeto: PROJETO.md na raiz da branch ativa (opcional). Devolve o texto, ou null se não existir (o app segue normal). */
async function loadProjeto(){
 if(free||!repo||!branch)return null;
 if(tree.length&&!tree.some(f=>f.path==='PROJETO.md'))return null;
 try{const c=await readFile('PROJETO.md');return c.trim()?c:null}catch{return null}
}

