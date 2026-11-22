const $=s=>document.querySelector(s);
const L=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v??d}catch{return d}};
const Sv=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const PROV={
 gemini:{n:'Gemini',m:'gemini-2.5-flash',u:'https://aistudio.google.com/apikey',e:'GEMINI_API_KEY'},
 groq:{n:'Groq',m:'llama-3.3-70b-versatile',u:'https://console.groq.com/keys',e:'GROQ_API_KEY'},
 openrouter:{n:'OpenRouter',m:'meta-llama/llama-3.3-70b-instruct:free',u:'https://openrouter.ai/keys',e:'OPENROUTER_API_KEY'}
};
const CHIPS=['🐛 Revisar bugs|Revise os arquivos em contexto e liste bugs e riscos, com correções.','✨ Refatorar arquivo|Refatore o arquivo em contexto mantendo o comportamento, e explique as mudanças.','🚀 Criar nova feature|Crie uma nova feature: ','📖 Explicar código|Explique como o código em contexto funciona, de forma resumida.'];
let pf=L('pf',{prov:'',models:{}}),SRV={github:false,protected:false,ai:{},ok:null};
/* IAs personalizadas: o app guarda nome, endereço e modelo (pf.custom); a chave fica no Cloudflare como segredo CUSTOM_..._KEY.
   Cada uma entra em PROV com a chave 'c_<id>' e c:1, então o resto do app trata como qualquer provedor. */
function mergeCustom(){
 for(const k of Object.keys(PROV))if(PROV[k].c)delete PROV[k];
 for(const c of (pf.custom||[]))PROV['c_'+c.id]={n:c.n,m:c.m,u:'',e:c.e,c:1,url:c.u};
 if(pf.prov&&!PROV[pf.prov]){pf.prov='gemini';Sv('pf',pf)}
}
const syncCustom=()=>{mergeCustom();for(const k in PROV)if(PROV[k].c)SRV.ai[k]=(SRV.custom||[]).includes(PROV[k].e)};
/* o que o proxy precisa saber sobre o provedor (corpo do /api/chat e consulta do /api/models) */
const pbody=k=>{const p=PROV[k];return p&&p.c?{provider:'custom',custom:{u:p.url,k:p.e}}:{provider:k}};
const pq=k=>{const p=PROV[k];return p&&p.c?'provider=custom&u='+encodeURIComponent(p.url)+'&k='+encodeURIComponent(p.e):'provider='+encodeURIComponent(k)};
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
const model=()=>pf.models[pf.prov]||(PROV[pf.prov]||{}).m||'';
function toast(m,ms=3200){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',ms)}

/* PWA */
(function(){
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="110" fill="#0d1117"/><path d="M190 170l-90 86 90 86M322 170l90 86-90 86" fill="none" stroke="#10b981" stroke-width="40" stroke-linecap="round" stroke-linejoin="round"/><circle cx="256" cy="256" r="22" fill="#6366f1"/></svg>';
 const icon='data:image/svg+xml,'+encodeURIComponent(svg),base=location.href.split('#')[0].split('?')[0];
 const mf={name:'PocketCode AI',short_name:'PocketCode',display:'standalone',orientation:'portrait',background_color:'#0d1117',theme_color:'#0d1117',start_url:base,scope:base.replace(/[^/]*$/,''),icons:[{src:icon,sizes:'any',type:'image/svg+xml',purpose:'any maskable'}]};
 for(const [rel,href] of [['manifest',URL.createObjectURL(new Blob([JSON.stringify(mf)],{type:'application/manifest+json'}))],['icon',icon],['apple-touch-icon',icon]]){const l=document.createElement('link');l.rel=rel;l.href=href;document.head.appendChild(l)}
})();

let pw=L('pw',''),askedPw=0;const H=()=>pw?{'X-App-Password':encodeURIComponent(pw)}:{};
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
 if(!r.ok){let m=r.status;try{const j=await r.json();m=j.message||j.error||m}catch{}throw Error('GitHub: '+m)}
 return r;
}
const offMsg=()=>SRV.locked?(SRV.setup?'Defina o segredo APP_PASSWORD no Cloudflare e faça novo deploy.':'App bloqueado: toque em Definir senha na aba APIs.'):SRV.err==429?'Muitas senhas erradas seguidas: este aparelho foi bloqueado por 15 minutos. Espere e tente de novo.':'Proxy /api não respondeu (código '+(SRV.err||'?')+'). Confira a pasta functions/ e o deploy.';
async function loadCfg(){
 try{const r=await fetch('/api/config',{headers:H()});if(!r.ok){SRV.err=r.status;throw 0}SRV={ai:{},...(await r.json()),ok:true}}catch{SRV.ok=false}
 syncCustom();
 if(SRV.locked&&!SRV.setup&&!askedPw){askedPw=1;const v=prompt('Senha do app:');if(v){pw=v.trim();Sv('pw',pw);return loadCfg()}}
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

