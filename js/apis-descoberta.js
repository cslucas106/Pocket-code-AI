/* Descoberta assistida de APIs: instruções do agente e validação do bloco estruturado. */
const API_DESC_TXT = [
  " CENTRAL INTELIGENTE DE APIS — DESCOBERTA (Projeto 2, Parte 2). " ,
  "Analise o objetivo e os arquivos do projeto para perceber se existe uma necessidade real de API externa. Não recomende API por moda: se os recursos locais ou uma integração já existente resolvem, explique isso e não proponha uma conexão nova. " ,
  "Inventário já existente no PocketCode: dados públicos de IBGE, Banco Central, BrasilAPI, Câmara, Senado, Banco Mundial, Open-Meteo, Wikipédia e Wikimedia via /api/dados; imagens do Brave (motor principal, com Safe Search ligável/desligável) e de Wikimedia Commons, Pixabay e NASA (fallback) via /api/fotos e /api/foto; sons do Freesound via /api/sons e /api/som. Consulte o código e docs/apis-conectores.md antes de dizer que uma integração já atende ao caso. Não confunda esta Central com central-ia.js, que seleciona provedores de modelos de IA. " ,
  "Limitação importante: este fluxo não dispõe de navegação nem busca web em tempo real. Portanto, não afirme que abriu, leu ou verificou documentação externa. Use apenas fatos de contexto e conhecimento geral como hipóteses iniciais. Só marque documentacaoStatus como verificada quando o conteúdo oficial estiver efetivamente presente no contexto fornecido pelo usuário ou nos arquivos lidos; caso contrário use nao_verificada. Nunca invente URL, endpoint, preço, limite, licença, escopo ou requisito de autenticação. Se não souber a URL oficial, deixe documentacao vazia e registre a verificação como pendência. " ,
  "Quando houver necessidade concreta, apresente de 1 a 3 opções comparáveis, incluindo a integração já existente mais próxima quando aplicável. Compare capacidades, autenticação, custos, limites, dados enviados/recebidos, permissões mínimas, riscos, licenças e questões ainda não resolvidas. Diferencie fatos conhecidos, hipóteses e itens não verificados. Prefira APIs oficiais, estáveis e documentadas; evite serviços que exijam pagamento ou dados sensíveis sem explicar isso. " ,
  "Não conecte, não chame, não configure e não peça credenciais. Não crie código de integração nem arquivos de conector nesta etapa. A proposta é apenas informativa e não concede permissão. Aguarde a pessoa revisar e decidir; a futura Parte 3 tratará da configuração e execução. " ,
  "Se houver proposta, inclua exatamente um bloco cercado com a linha de abertura ```api-proposta e JSON válido, sem comentários nem vírgulas finais, neste formato: " ,
  '{"versao":1,"necessidade":"...","categoria":"...","opcoes":[{"nome":"...","documentacao":"","documentacaoStatus":"nao_verificada","capacidades":["..."],"autenticacao":"...","custos":"...","limites":"...","dados":"..."}],"recomendacao":"nome exato de uma opção","justificativa":"...","permissoes":["ler"],"riscos":["..."],"pendencias":["..."],"confianca":"media"}',
  "Use somente as chaves e tipos desse formato. Opcoes: de 1 a 3; permissoes, riscos e pendencias: listas curtas. Se não houver necessidade de API, responda normalmente e não produza o bloco. Não coloque segredos ou dados pessoais no bloco."
].join("");

const texto = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max;
const lista = (v, maxItens, maxTexto) =>
  Array.isArray(v) && v.length <= maxItens && v.every(x => texto(x, maxTexto));
function parseApiProposal(raw) {
  let p;
  try {
    p = JSON.parse(String(raw || "").trim());
  } catch {
    return null;
  }
  if (!p || typeof p !== "object" || Array.isArray(p) || p.versao !== 1) return null;
  if (!texto(p.necessidade, 600) || !texto(p.categoria, 80)) return null;
  if (!Array.isArray(p.opcoes) || p.opcoes.length < 1 || p.opcoes.length > 3) return null;
  const opcoes = [];
  for (const op of p.opcoes) {
    if (!op || typeof op !== "object" || Array.isArray(op) || !texto(op.nome, 120)) return null;
    const documentacao = typeof op.documentacao === "string" ? op.documentacao.trim() : "";
    if (documentacao) {
      try {
        const u = new URL(documentacao);
        if (u.protocol !== "https:" || !u.hostname || u.username || u.password) return null;
      } catch {
        return null;
      }
    }
    if (!["verificada", "nao_verificada"].includes(op.documentacaoStatus)) return null;
    if (op.documentacaoStatus === "verificada" && !documentacao) return null;
    if (!lista(op.capacidades, 6, 180)) return null;
    if (!texto(op.autenticacao, 300) || !texto(op.custos, 300) || !texto(op.limites, 300) || !texto(op.dados, 300)) return null;
    opcoes.push({
      nome: op.nome.trim(), documentacao, documentacaoStatus: op.documentacaoStatus,
      capacidades: op.capacidades.map(x => x.trim()), autenticacao: op.autenticacao.trim(),
      custos: op.custos.trim(), limites: op.limites.trim(), dados: op.dados.trim()
    });
  }
  if (!texto(p.recomendacao, 120) || !opcoes.some(o => o.nome === p.recomendacao.trim())) return null;
  if (!texto(p.justificativa, 1000) || !lista(p.permissoes, 6, 80)) return null;
  if (!lista(p.riscos, 6, 240) || !lista(p.pendencias, 6, 240)) return null;
  if (!["baixa", "media", "alta"].includes(p.confianca)) return null;
  return {
    versao: 1, necessidade: p.necessidade.trim(), categoria: p.categoria.trim(), opcoes,
    recomendacao: p.recomendacao.trim(), justificativa: p.justificativa.trim(),
    permissoes: p.permissoes.map(x => x.trim()), riscos: p.riscos.map(x => x.trim()),
    pendencias: p.pendencias.map(x => x.trim()), confianca: p.confianca
  };
}
export { API_DESC_TXT, parseApiProposal };