// Proxy seguro (/api/*): as chaves ficam como segredos do Cloudflare e nunca chegam ao navegador.
// Este arquivo só confere a sessão e encaminha. Cada assunto fica em functions/_proxy/ (sem onRequest, então não vira rota):
//   sessao.js  login, cookie de sessão, limite de tentativas e aparelhos conectados
//   github.js  /api/github/*: lista fechada de chamadas, bloqueios e redirecionamentos
//   ia.js      /api/models, /api/chat e /api/image: provedores, formatos, streaming
//   dados.js   /api/dados: dados públicos (IBGE, Banco Central...) para o modo Vídeo, só fontes liberadas;
//              /api/foto: baixa a foto (Brave, Commons, Pixabay ou NASA) que vai no vídeo
//   fotos.js   /api/fotos: busca fotos no Brave (motor principal, segredo BRAVE_API_KEY), no Pixabay (fallback) e na NASA (fallback)
//   sons.js    /api/sons e /api/som: sons de ambiente do Freesound (segredo FREESOUND_API_KEY)
//   uso.js     /api/uso: neurons do Workers AI gastos hoje (segredos CF_ACCOUNT_ID e CF_ANALYTICS_TOKEN)
//   resposta.js  a resposta JSON (J)
import { J } from '../_proxy/resposta.js';
import {
  SESS_DIAS,
  chaveSessao,
  criaSessao,
  estadoSegredo,
  rotaLogin,
  rotaSessoes,
  sessaoDoPedido,
  setCookie
} from '../_proxy/sessao.js';
import { rotaGitHub } from '../_proxy/github.js';
import { AI, CK, hostsLiberados, rotaChat, rotaImagem, rotaModelos } from '../_proxy/ia.js';
import { dadosExtras, rotaDados, rotaFoto } from '../_proxy/dados.js';
import { rotaFotos } from '../_proxy/fotos.js';
import { rotaSom, rotaSons } from '../_proxy/sons.js';
import { rotaTts } from '../_proxy/tts.js';
import { rotaUso } from '../_proxy/uso.js';
import { rotaConectores } from '../_proxy/conectores.js';

export async function onRequest({ request, env, params }) {
  // Trava de segurança (fecha por padrão): só entra quem tem a sessão por cookie criada em POST /api/login com a senha do app (APP_PASSWORD).
  // Não existem outras portas: o cabeçalho antigo X-App-Password e o e-mail do Cloudflare Access (ALLOWED_EMAIL) foram removidos. O e-mail
  // vinha num cabeçalho comum (Cf-Access-Authenticated-User-Email), que qualquer um pode mandar se o Access não estiver mesmo na frente do app.
  const pw = (env.APP_PASSWORD || '').trim();
  const chave = chaveSessao(env, pw);
  const sessao = pw ? await sessaoDoPedido(env, request, chave) : null;
  const authed = !!sessao;

  const path = [].concat(params.path || []).join('/');
  const url = new URL(request.url);

  // Projetos publicados: endpoint público separado, somente quando o proprietário aprovou explicitamente.
  // O registro no KV e a lista exata de origens são conferidos antes de qualquer execução.
  if (path.startsWith('publico/conectores/')) {
    const publico = await rotaConectores(path, request, env);
    if (publico) return publico;
    return J({ error: 'Rota pública não encontrada' }, 404);
  }

  // Login e saída da sessão (não exigem estar autenticado)
  const entrada = await rotaLogin(path, request, env, pw, chave, sessao);
  if (entrada) return entrada;

  // Narração Fish: sessão por cookie OU X-Video-Token (o rotaTts confere); antes do bloqueio 401
  if (path === 'tts' && request.method === 'POST') return rotaTts(request, env);

  if (path === 'config' && !authed) return J({ locked: true, setup: !pw });
  if (!authed) return J({ error: 'Não autorizado' }, 401);
  // O cookie é enviado sozinho pelo navegador: para mudar algo (POST, PUT...) o app precisa mandar este cabeçalho,
  // que um site de fora não consegue incluir.
  if (
    !['GET', 'HEAD'].includes(request.method) &&
    request.headers.get('X-Requested-With') !== 'PocketCode'
  )
    return J(
      {
        error: 'Pedido recusado: falta o cabeçalho do app. Atualize a página (🔄) e tente de novo.'
      },
      403
    );
  // Aparelhos conectados: listar, encerrar um, encerrar todos os outros
  const rs = await rotaSessoes(path, request, env, chave, sessao);
  if (rs) return rs;
  if (path === 'config') {
    // cookie do formato antigo com o KV ligado: troca por um com id, para este aparelho aparecer na lista
    const novo =
      env.LOCK && !sessao.id
        ? { 'Set-Cookie': setCookie(await criaSessao(env, request, chave), SESS_DIAS * 86400) }
        : {};
    return J(
      {
        github: !!env.GITHUB_TOKEN,
        protected: true,
        image: !!env.AI,
        imageGemini: !!env.GEMINI_API_KEY,
        brave: !!env.BRAVE_API_KEY,
        pixabay: !!env.PIXABAY_API_KEY,
        freesound: !!env.FREESOUND_API_KEY,
        uso: !!(env.CF_ACCOUNT_ID && env.CF_ANALYTICS_TOKEN),
        ai: Object.fromEntries(Object.entries(AI).map(([n, p]) => [n, !!env[p.k]])),
        custom: Object.keys(env).filter(k => CK.test(k) && env[k]),
        hosts: hostsLiberados(env),
        dadosHosts: dadosExtras(env),
        session: true,
        segredoSessao: estadoSegredo(env),
        senhaCurta: pw.length < 16,
        sessoes: !!env.LOCK,
        conectores: !!env.CONNECTORS,
        limiteAtomico: !!env.LIMITE_CONECTORES
      },
      200,
      novo
    );
  }

  if (path.startsWith('conectores')) {
    const conector = await rotaConectores(path, request, env);
    if (conector) return conector;
  }
  if (path.startsWith('github/')) return rotaGitHub(request, env, url);
  if (path === 'models') return rotaModelos(env, url);
  if (path === 'chat' && request.method === 'POST') return rotaChat(request, env);
  if (path === 'image' && request.method === 'POST') return rotaImagem(request, env);
  if (path === 'dados') return rotaDados(request, env, url);
  if (path === 'foto') return rotaFoto(request, url, env);
  if (path === 'fotos') return rotaFotos(request, env, url);
  if (path === 'sons') return rotaSons(request, env, url);
  if (path === 'som') return rotaSom(request, url);
  if (path === 'uso') return rotaUso(request, env);
  return J({ error: 'Rota não encontrada' }, 404);
}
