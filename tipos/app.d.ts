/* Tipos do PocketCode para a checagem do jsconfig.json (o editor e o GitHub Actions usam; o navegador nunca carrega este arquivo).
   O app continua JavaScript puro, sem build: estes tipos só descrevem as formas que o código já usa, para o TypeScript achar
   erro de digitação de campo, argumento a mais ou a menos e uso errado de elemento da página.
   Os campos com "?" podem não existir. [k: string]: any = a forma aceita campos extras (o app guarda alguns só às vezes). */

export {};

declare global {
  /** Uma mensagem do chat (guardada no IndexedDB). role 'err' = aviso vermelho do app, não vai para a IA. */
  interface Mensagem {
    role: 'user' | 'assistant' | 'err' | string;
    content: string;
    /** texto mostrado no lugar de content (ex.: "🔎 App enviou à IA…") */
    show?: string;
    /** raciocínio do modelo (bloco 💭), até 20.000 caracteres; não volta para a IA */
    th?: string;
    /** imagens anexadas (só na mensagem em que foram enviadas) */
    images?: { mime: string; data: string; name?: string }[];
    /** resposta cortada pelo limite de tamanho */
    cut?: number | boolean;
    /** mensagem automática (leitura de arquivos, Até terminar, correção pedida pelo app...) */
    auto?: boolean | number | string;
    ate?: any;
    /** estado do cartão de plano de missão: aprovado ou cancelado */
    missaoStatus?: 'aprovada' | 'cancelada';
    /** resposta recebida na fase de planejamento: bloqueia cards que executariam alterações */
    missaoPlano?: boolean;
    missaoRepo?: string;
    missaoBranch?: string;
    via?: string;
    tid?: any;
    gimg?: string;
    [k: string]: any;
  }

  /** Um arquivo da branch (lista do GitHub, git/trees). size e sha podem faltar em arquivo recém-criado pelo app. */
  interface ArquivoArvore {
    path: string;
    type: 'blob' | 'tree' | string;
    size?: number;
    sha?: string;
    mode?: string;
    [k: string]: any;
  }

  /** O que um card de arquivo guarda (estado.cards[chave]) para commit, prévia e diff. */
  interface Card {
    path?: string;
    code?: string;
    files?: { path: string; code: string }[];
    msg?: string;
    [k: string]: any;
  }

  /** Lista de chats de um dono (repositório ou '_livre'): localStorage 'chats:<dono>'. */
  interface ListaChats {
    list: { id: string; name: string; [k: string]: any }[];
    cur: string;
  }

  /** IA personalizada cadastrada pela pessoa (prefs.custom). A chave fica no Cloudflare (segredo e). */
  interface IaPersonalizada {
    id: string;
    /** nome */ n: string;
    /** endereço */ u: string;
    /** modelo */ m: string;
    /** nome do segredo CUSTOM_..._KEY */ e: string;
    /** formato: openai, anthropic, gemini, cohere */ f?: string;
    /** autenticação: bearer, x-api-key... */ a?: string;
  }

  /** Um provedor de IA no menu (PROV): os embutidos e os personalizados (c: 1). */
  interface Provedor {
    /** nome */ n: string;
    /** modelo padrão */ m: string;
    /** onde criar a chave */ u?: string;
    /** nome do segredo no Cloudflare */ e: string;
    /** 1 = IA personalizada */ c?: number;
    url?: string;
    f?: string;
    a?: string;
  }

  /** Preferências guardadas no aparelho (localStorage 'pf'). */
  interface Prefs {
    /** provedor em uso (gemini, groq, openrouter ou c_<id>) */
    prov: string;
    /** modelo escolhido por provedor */
    models: Record<string, string>;
    custom?: IaPersonalizada[];
    /** modelos que responderam ao teste, por provedor */
    ok?: Record<string, string[]>;
    /** modelos sem cota no último teste */
    cota?: Record<string, string[]>;
    /** modelos que responderam "limit: 0" (sem plano grátis nesta conta), por provedor */
    zero?: Record<string, string[]>;
    /** motivo de falha no último teste: provedor → modelo → motivo */
    falha?: Record<string, Record<string, string>>;
    /** fontes de dados cadastradas na aba Fontes do Vídeo */
    fontesExtras?: { id: string; nome: string; host: string; oque?: string; exemplo?: string }[];
    /** tempo da resposta no último teste (ms): provedor → modelo → ms */
    ms?: Record<string, Record<string, number>>;
    /** janela de contexto (tokens): provedor → modelo → tokens */
    ctx?: Record<string, Record<string, number>>;
    /** quando a lista de modelos foi buscada, por provedor */
    ctxT?: Record<string, number>;
    /** leitura automática de arquivos (padrão ligado) */
    ler?: boolean;
    /** 📚 enviar sem perguntar as skills que a IA pede (bloco ```skill) */
    skAuto?: boolean;
    /** resumo automático de conversa longa */
    res?: boolean;
    /** modo 🔁 Até terminar */
    ate?: boolean;
    /** modo 🎯 Missão: planejar antes de executar */
    missao?: boolean;
    /** tela guiada do primeiro acesso já vista (não aparece de novo) */
    guiaVista?: boolean;
    /** ids dos especialistas selecionados na equipe híbrida */
    equipeAgentes?: string[];
    /** tamanho dos apps gerados (📐) */
    tam?: string;
    /** pensamento das IAs: auto (provedor decide) | off | low | medium | high */
    pensamento?: string;
    /** Safe Search da busca de imagens do Brave (padrão ligado; false desliga) */
    safeSearch?: boolean;
    /** gerador de imagens: gemini (Nano Banana) ou cloudflare (FLUX) */
    img?: string;
    /** modelo de imagem do Gemini (vazio = padrão do app) */
    imgModelo?: string;
    /** comandos ⚡ /nome */
    cmds?: { n: string; t: string; f?: boolean }[];
    act?: any;
    actfix?: any;
    auto?: any;
    chk?: any;
    [k: string]: any;
  }

  /** Resposta do /api/config (o que o servidor tem configurado). ok=false: proxy fora do ar; locked: falta entrar com a senha. */
  interface Servidor {
    ok: boolean | null;
    github: boolean;
    protected: boolean;
    ai: Record<string, boolean>;
    locked?: boolean;
    setup?: boolean;
    err?: number;
    image?: boolean;
    custom?: string[];
    hosts?: string[];
    /** domínios extras liberados no /api/dados (segredo DADOS_HOSTS) */
    dadosHosts?: string[];
    /** o Cloudflare tem o KV LOCK: dá para listar e encerrar aparelhos */
    sessoes?: boolean;
    /** binding KV CONNECTORS para aprovações e concessões de conectores por projeto */
    conectores?: boolean;
    /** binding Durable Object LIMITE_CONECTORES: limite público atômico por projeto */
    limiteAtomico?: boolean;
    /** há CF_ACCOUNT_ID e CF_ANALYTICS_TOKEN: dá para ver o uso do Workers AI */
    uso?: boolean;
    /** há GEMINI_API_KEY: dá para gerar imagens pelo Gemini */
    imageGemini?: boolean;
    /** há BRAVE_API_KEY: busca de imagens do Brave (motor principal) */
    brave?: boolean;
    /** há PIXABAY_API_KEY: busca de fotos no Pixabay (fallback) */
    pixabay?: boolean;
    /** a APP_PASSWORD tem menos de 16 caracteres (o painel avisa) */
    senhaCurta?: boolean;
    [k: string]: any;
  }

  /** ESTADO compartilhado do app (base.js): o que vários arquivos leem e trocam. */
  interface Estado {
    repo: string;
    branch: string;
    /** Chat livre (sem repositório) */
    free: boolean;
    listaChats: ListaChats;
    chatKey: string;
    chat: Mensagem[];
    /** arquivos marcados no contexto */
    ctx: string[];
    /** arquivos da branch */
    tree: ArquivoArvore[];
    /** o GitHub mandou a lista de arquivos incompleta (repositório muito grande) */
    treeCut: boolean;
    cards: Record<string, Card>;
    blocosCodigo: string[];
    statusCards: Record<string, string>;
    /** a IA (ou o app) está trabalhando */
    busy: boolean;
    /** a pessoa tocou em ⏹ */
    stopReq: boolean;
    /** texto da resposta chegando */
    live: any;
    telemetria: any[];
    askedPw: number | boolean;
    /** imagens anexadas à próxima mensagem (url = prévia na tela) */
    imgs: { mime: string; data: string; name?: string; url?: string }[];
    pvErrs: any[];
    /** 🧾 console da prévia: {n: log|info|warn|error|debug, m: texto} (até 200) */
    pvLog: { n: string; m: string }[];
    pvFiles: { path: string; code: string }[];
    pvPR: any;
  }

  /** Erros do app levam às vezes o código HTTP (st, status) ou a marca de "parado por você" (stopped). */
  interface Error {
    st?: number;
    status?: number;
    stopped?: number | boolean;
  }

  /** Tela cheia no Safari/iPhone (prefixo webkit). */
  interface Document {
    webkitFullscreenElement?: Element | null;
    webkitFullscreenEnabled?: boolean;
    webkitExitFullscreen?: () => Promise<void> | void;
  }
  interface HTMLElement {
    webkitRequestFullscreen?: () => Promise<void> | void;
  }
}
