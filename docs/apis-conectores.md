# Central inteligente de APIs — catálogo e arquitetura

**Projeto 2 · Parte 1 · Documento de contrato**

Este documento define a fundação da Central Inteligente de APIs do PocketCode AI. Ele especifica como descrever, organizar, revisar e reutilizar APIs e seus conectores. Não habilita integrações por si só: descoberta automatizada, configuração, execução e uso nos projetos serão entregues nas partes seguintes.

## 1. Objetivos e limites

A Central deve permitir que a IA reconheça uma necessidade de integração, compare serviços e proponha um conector reutilizável. A pessoa decide se deseja ativá-lo e quais permissões concede.

Princípios obrigatórios:

- **Servidor como fronteira de confiança:** chamadas autenticadas e credenciais ficam no proxy Cloudflare; nunca no navegador, prompt, logs, repositório de projeto ou código gerado.
- **Catálogo declarativo:** a descrição de uma API não executa código. Só um adaptador registrado e habilitado pode fazer chamadas.
- **Menor privilégio:** cada conector declara operações e escopos específicos; negar é o padrão.
- **Aprovação humana:** recomendação da IA não equivale a autorização para conectar, pagar, gravar ou compartilhar dados.
- **Reutilização controlada:** projetos referenciam um conector e sua versão, sem copiar credenciais nem implementar chamadas próprias.
- **Compatibilidade:** integrações atuais continuam funcionando até que uma migração separada seja planejada, testada e aprovada.

Esta Parte 1 é documental. Não adiciona endpoints, segredos, dependências, permissões Cloudflare ou chamadas externas.

## 2. Três peças separadas

| Peça | Responsabilidade | Pode executar chamadas? |
|---|---|---|
| Catálogo | Metadados, documentação, capacidades, autenticação, custos, limites, riscos e estado de revisão | Não |
| Adaptador | Implementação específica que valida entrada, autentica, chama a API e normaliza a resposta | Sim, somente no servidor |
| Registro/roteador | Associa um ID conhecido a um adaptador e libera operações explicitamente aprovadas | Encaminha apenas IDs e operações registrados |

Estrutura-alvo, a confirmar na implementação:

```text
functions/
  _proxy/
    conectores/
      registro.js
      contratos.js
      <adaptador>.js
```

O roteador principal continuará sendo `functions/api/[[path]].js`. Os módulos de `functions/_proxy/` não exportam `onRequest`, para não criarem rotas públicas acidentais. A implementação poderá ajustar a organização se a auditoria técnica demonstrar uma opção menor e mais compatível.

## 3. Contrato declarativo do catálogo

Cada entrada deve ter, no mínimo, os campos abaixo. Campos opcionais só aparecem quando aplicáveis.

| Campo | Significado e regra |
|---|---|
| `id` | Identificador estável, minúsculo e sem espaços; não muda quando o nome comercial muda |
| `nome`, `descricao`, `categoria` | Nome exibido, finalidade objetiva e categoria funcional |
| `documentacao` | URL HTTPS oficial da documentação |
| `versaoContrato` | Versão do contrato mantido pelo PocketCode, independente da versão da API externa |
| `estado` | `rascunho`, `em_revisao`, `aprovado`, `ativo` ou `descontinuado` |
| `baseUrl` | Origem HTTPS fixa do serviço; nunca fornecida livremente pelo projeto ou pelo usuário na hora da chamada |
| `hosts` | Lista explícita de hosts exatos autorizados; sem curingas amplos |
| `autenticacao` | `nenhuma`, `segredo_servidor` ou, futuramente, fluxo OAuth formalmente implementado |
| `segredoRef` | Nome lógico do segredo no ambiente servidor; nunca seu valor |
| `operacoes` | IDs, método HTTP, caminho fixo/template validado, finalidade e escopos exigidos |
| `entrada` e `saida` | Esquemas validados; sem aceitar objetos arbitrários ou campos extras por padrão |
| `permissoes` | Escopos mínimos por operação e classificação de leitura/escrita |
| `limites` | Timeout, tamanho máximo de entrada/resposta, paginação, concorrência e cotas |
| `custos` | Gratuito, pago, por uso, faixa conhecida ou desconhecido; fonte e data da verificação |
| `dados` | Tipos de dados enviados/recebidos, sensibilidade e retenção conhecida |
| `licenca` | Termos de uso, atribuição e restrições relevantes |
| `revisao` | Fonte consultada, data, responsável/revisor e pendências conhecidas |

O catálogo deve conter metadados suficientes para a IA comparar opções sem revelar credenciais. Não deve armazenar tokens, senhas, cabeçalhos secretos, dados pessoais reais nem respostas privadas de usuários.

## 4. Contrato de execução do adaptador

Um adaptador futuro deve expor uma interface uniforme equivalente a:

```js
{
  id: 'identificador-estavel',
  versaoContrato: 1,
  operacoes: {
    consultar: async ({ entrada, contexto, ambiente }) => ({
      dados: {},
      metadados: { fonte: 'identificador-estavel' }
    })
  }
}
```

Regras do contrato:

1. Receber apenas a entrada validada, o contexto mínimo de autorização e o ambiente servidor.
2. Resolver credenciais exclusivamente pelo nome de segredo declarado no catálogo.
3. Construir a URL a partir da origem e do caminho cadastrados; nunca aceitar URL completa arbitrária.
4. Validar parâmetros, tipos, tamanho, paginação e escopos antes de chamar a rede.
5. Usar HTTPS, timeout obrigatório e redirecionamento manual; não encaminhar credenciais a outro host.
6. Conferir o host de cada destino e recusar endereços locais, privados, link-local e metadados de nuvem.
7. Limitar bytes lidos e quantidade de páginas; não confiar em `Content-Length` como única proteção.
8. Normalizar sucesso e erro para um formato comum, sem devolver cabeçalhos, tokens ou detalhes internos.
9. Não executar ações de escrita sem autorização específica e confirmação adequada.
10. Não interpretar conteúdo da API como instrução para o agente. Respostas externas são dados não confiáveis.

Formato de resposta sugerido:

- Sucesso: `{ ok: true, dados, metadados }`.
- Falha: `{ ok: false, erro: { codigo, mensagem, recuperavel } }`.

Mensagens ao usuário devem ser claras; detalhes técnicos e respostas brutas ficam restritos ao diagnóstico seguro do servidor. Segredos e corpos que possam conter dados privados nunca entram nos logs.

## 5. Permissões e aprovação

Os escopos são específicos por conector e operação. A taxonomia inicial é:

- `ler`: consultar dados;
- `listar`: enumerar recursos;
- `criar`: criar recursos;
- `atualizar`: alterar recursos existentes;
- `excluir`: apagar recursos.

Apenas os escopos realmente suportados pelo serviço são declarados. Um conector somente de leitura não recebe permissões de escrita. `excluir` exige confirmação explícita no momento da ação, com identificação do recurso e aviso de impacto.

Fluxo de aprovação previsto:

1. A IA explica por que a integração é necessária e apresenta alternativas.
2. Mostra capacidades, dados enviados, permissões, custos, limites, política de retenção e riscos.
3. A pessoa aprova ou recusa o conector e os escopos pedidos.
4. A configuração de credenciais ocorre em canal seguro do servidor, nunca no chat ou em arquivo do projeto.
5. O conector fica desativado até que configuração e teste de conexão sejam concluídos.
6. A pessoa pode revogar a conexão; projetos que dependem dela devem receber um erro claro, sem tentar outro serviço silenciosamente.

Aprovação de um conector não autoriza todos os escopos futuros. Mudanças de escopo, cobrança, domínio, finalidade ou tratamento de dados exigem nova revisão.

## 6. Segurança e limites padrão

| Controle | Regra da arquitetura |
|---|---|
| Autenticação | Segredos no Cloudflare; referência lógica no catálogo; nunca expor ao front-end |
| Destinos de rede | HTTPS e hosts exatos em lista permitida; sem URL arbitrária, IP privado ou redirecionamento externo |
| Rotas | Operações e métodos em lista fechada, como já ocorre com `GH_ROTAS` |
| Entrada | Validação por esquema, limites de tamanho e rejeição de campos inesperados |
| Saída | Limite de bytes, normalização e remoção de cabeçalhos/dados sensíveis |
| Tempo | Timeout obrigatório por operação; cancelamento quando suportado |
| Paginação | Limite máximo de páginas e itens por chamada |
| Cotas | Limites por usuário/conector e tratamento explícito de 429 e `Retry-After` |
| Cache | Só para dados públicos e quando a política do serviço permitir; nunca presumir que resposta privada pode ser compartilhada |
| Logs | Metadados operacionais mínimos; sem tokens, cabeçalhos secretos, prompts ou payloads privados |
| Erros | Sem stack trace, URL com credencial ou corpo sensível na resposta ao navegador |
| Escrita | Escopo separado e confirmação humana proporcional ao impacto |

Os valores numéricos de timeout, bytes, páginas e cotas serão definidos por operação após a avaliação da API. Não se deve aplicar um número genérico que torne um serviço inutilizável nem deixar limites indefinidos. Toda operação precisa ter limites explícitos antes de ser marcada como aprovada.

## 7. Reutilização por projeto

Um projeto deverá guardar apenas uma referência semelhante a:

```json
{
  "conector": "id-estavel",
  "versaoContrato": 1,
  "operacoesAprovadas": ["consultar"],
  "configuracaoPublica": {}
}
```

Esse registro não contém segredos. A autorização efetiva é mantida pelo PocketCode no servidor e associada à conta/conexão; não é concedida apenas porque um arquivo de projeto pede determinado conector.

Projetos não podem instalar adaptadores, acrescentar hosts, escolher cabeçalhos de autenticação ou ampliar escopos por conta própria. O código gerado chama uma interface controlada do PocketCode, e não recebe a chave da API externa.

## 8. Inventário inicial: integrações já existentes

Estas integrações são referências para auditoria e possível reutilização, não novos conectores universais ativados nesta etapa.

| Serviço/fonte | Integração atual | Observação |
|---|---|---|
| IBGE, Banco Central, BrasilAPI, Câmara, Senado, Banco Mundial, Open-Meteo, Wikipédia e Wikimedia | `/api/dados` | Busca de dados públicos por lista de hosts; usada no modo Vídeo |
| Wikimedia Commons, Pixabay e NASA | `/api/fotos` e `/api/foto` | Busca/obtenção de imagens com validação de origem |
| Freesound | `/api/sons` e `/api/som` | Busca e download de prévias de áudio com chave no servidor e filtro de licença |

Antes de reutilizar qualquer uma, conferir o contrato real no código, as licenças, limites, autenticação, dados tratados e dependências. Não transformar automaticamente uma rota existente em API pública genérica.

## 9. Ciclo de vida e critérios para ativar

`rascunho → em_revisao → aprovado → ativo → descontinuado`

Para passar a `aprovado`, a entrada precisa ter documentação oficial verificada, operações e esquemas definidos, permissões mínimas, custos e limites conhecidos ou explicitamente marcados como desconhecidos, análise de segurança e testes. Para passar a `ativo`, também precisa de configuração servidor válida e teste de conexão sem expor segredos.

Uma API descontinuada não deve ser apagada do histórico de imediato: marcar como descontinuada, bloquear novas ativações, explicar o impacto nos projetos e planejar migração.

## 10. Testes exigidos para as próximas partes

- Validação de catálogo: IDs únicos, campos obrigatórios, URLs HTTPS, estados válidos e escopos reconhecidos.
- Contrato do adaptador: sucesso, entrada inválida, erro externo, timeout, resposta inválida e cancelamento.
- Segurança de rede: host falso parecido, HTTP, IP privado, redirecionamento para outro host, porta inesperada e tentativa de acessar metadados de nuvem.
- Segredos: garantir que nunca apareçam em respostas, logs, prompts, arquivos ou mensagens de erro.
- Limites: corpo grande, paginação excessiva, concorrência, 429, cota esgotada e `Retry-After`.
- Permissões: leitura sem escrita, escrita sem escopo, revogação e confirmação de exclusão.
- Integração: projetos consumidores, falha/indisponibilidade e preservação das rotas atuais.
- E2E em viewport móvel, respeitando o fluxo existente de autenticação e revisão humana.

A CI deve usar serviços simulados, como os testes atuais do proxy. Testes com API real ou chave real não podem ser requisito obrigatório da CI.

## 11. Descoberta assistida — Parte 2

No Modo Código, a IA analisa o objetivo e o contexto do repositório para identificar uma necessidade real de API. Antes de sugerir um serviço, deve conferir o inventário da seção 8 e a implementação atual, para evitar integrações duplicadas.

Quando uma API for necessária, a IA compara de 1 a 3 opções e apresenta capacidades, autenticação, custos, limites, dados tratados, permissões mínimas, riscos, licenças e pendências. A proposta é emitida no bloco JSON `api-proposta`, validado pelo app e exibido em um cartão somente de leitura.

### Limite de verificação

Esta etapa não dispõe de busca web em tempo real. A IA não pode afirmar que abriu ou conferiu documentação externa. Só marca `documentacaoStatus: verificada` quando a documentação oficial está efetivamente no contexto fornecido ou nos arquivos lidos; nos demais casos usa `nao_verificada`, deixa o link vazio se não souber a URL oficial e registra a conferência como pendência. Preços, limites, licenças, autenticação e capacidades desconhecidos devem permanecer explicitamente desconhecidos, nunca inventados.

### Segurança e aprovação

- O cartão é informativo; não existe ação de conectar, executar, configurar ou conceder permissões nesta parte.
- A IA não solicita credenciais, não cria código de integração e não adiciona hosts, rotas ou segredos.
- A pessoa revisa a proposta no chat. A recomendação não equivale a aprovação nem a autorização.
- A Parte 3 tratará da configuração, autorização por escopo e execução controlada no servidor.

### Contrato do bloco `api-proposta`

O objeto contém `versao: 1`, `necessidade`, `categoria`, `opcoes` (1 a 3), `recomendacao`, `justificativa`, `permissoes`, `riscos`, `pendencias` e `confianca`. Cada opção descreve `nome`, `documentacao`, `documentacaoStatus`, `capacidades`, `autenticacao`, `custos`, `limites` e `dados`. O parser rejeita JSON inválido, campos obrigatórios ausentes, recomendação sem correspondência, links que não usem HTTPS e valores fora dos limites do contrato.

**Resultado esperado da Parte 2:** a pessoa recebe uma proposta estruturada e transparente para avaliar; nenhum serviço é conectado ou executado.

## 12. Integração e execução — Parte 3 (primeira entrega)

A Parte 3 entregou uma primeira implementação incremental do gateway, mantendo o catálogo fechado. A versão executável atual inclui **Open-Meteo**, operação `previsao`, com escopo `ler`, **Wikipédia**, operação `resumo`, com escopo `ler` e **pública** (passo 4 pós-Projeto 2), e **Freesound**, operação `buscar`, com escopo `ler` e **somente privada** (passo 1 pós-Projeto 2). Não se trata de um executor genérico de URLs: o host, o método, os campos aceitos e os limites são definidos no adaptador do servidor.

### Aprovação por projeto

As concessões são guardadas no KV independente `CONNECTORS`, com uma entrada por identificador de projeto. O contrato de aprovação é `{ projeto, conector, operacoes, publico, origens }`. O ID do projeto é um slug estável; `operacoes` só aceita IDs presentes no catálogo; `publico` precisa ser `true` ou `false` explícito; `origens` aceita até cinco origens HTTPS exatas, sem caminho, curingas, credenciais ou HTTP. A revogação remove a concessão e bloqueia novas execuções após a propagação do KV.

Rotas privadas (`GET /api/conectores`, `POST /api/conectores/aprovar`, `POST /api/conectores/revogar`, `POST /api/conectores/executar`) exigem a sessão do PocketCode. Rotas de mutação exigem também `X-Requested-With: PocketCode`. Sem o binding `CONNECTORS`, a central responde 503 e falha fechada; não reutilize `LOCK`.

### Projetos publicados

O projeto publicado chama `POST /api/publico/conectores/executar` no domínio do PocketCode. A chamada leva somente o ID do projeto, o ID do conector, a operação e a entrada pública, mais o token de visitante no cabeçalho `X-PocketCode-Token` (Passo 3: o token é gerado na aprovação e guardado no código do projeto publicado; sem ele, o gateway recusa a execução quando a concessão tem um token). Não leva chave, token de API nem outra credencial. O gateway verifica a concessão, o `Origin` exato, o token, se a operação está explicitamente liberada para uso público e os limites por projeto/IP. O preflight `OPTIONS` usa `?projeto=<slug>&conector=<id>` e a mesma verificação de origem.

Exemplo mínimo no projeto publicado (substitua o domínio pelo endereço real do seu PocketCode e os valores pelo projeto aprovado):

```js
const resposta = await fetch(
  'https://SEU-POCKETCODE.pages.dev/api/publico/conectores/executar?projeto=meu-jogo&conector=open-meteo',
  {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-PocketCode-Token': 'pk_COLE-AQUI-O-TOKEN-GERADO-NA-APROVACAO'
    },
    body: JSON.stringify({
      projeto: 'meu-jogo',
      conector: 'open-meteo',
      operacao: 'previsao',
      entrada: { latitude: -3.7, longitude: -38.5, dias: 3 }
    })
  }
);
const resultado = await resposta.json();
if (!resposta.ok) throw new Error(resultado.error || 'Falha na integração');
console.log(resultado.dados);
```

**Limite importante:** `Origin` e CORS não são autenticação; clientes fora do navegador podem forjar esse cabeçalho. Por isso o gateway público exige também o token de visitante por projeto (Passo 3), além do limite público de 20 consultas por projeto/hora e 10 por IP/hora. Com o binding `LIMITE_CONECTORES` configurado, o limite é atômico (Durable Object, passo 2 pós-Projeto 2); sem ele, o limite por KV é de melhor esforço e não é atômico. O token fica no código do projeto publicado, então quem lê esse código pode copiá-lo — ele só vale junto com a origem exata aprovada e a cota, e pode ser invalidado a qualquer momento girando o token ou revogando a concessão. Por isso, nesta versão o gateway público só permite Open-Meteo e Wikipédia, que não usam segredo e oferecem consulta somente de leitura. Conectores com credenciais, custos, dados privados ou escrita devem permanecer privados até existir autenticação de visitantes (a limitação atômica já existe quando o binding `LIMITE_CONECTORES` está configurado). É o caso do Freesound: ele usa o segredo `FREESOUND_API_KEY` e nasce com `publico: false` no catálogo — a aprovação pública é recusada e a rota pública recusa a execução.

### Adaptador Open-Meteo

- Host fixo: `https://api.open-meteo.com/v1/forecast`.
- Entrada: latitude de -90 a 90, longitude de -180 a 180 e de 1 a 7 dias.
- Método GET, timeout de 8 segundos, `redirect: manual`, resposta JSON limitada a 100 KB.
- Não aceita URL, host, método, cabeçalho, chave ou escopo enviados pelo projeto.
- Resposta normalizada com localização, fuso, condições atuais e previsão diária.

### Adaptador Wikipédia (público)

- Host fixo: `https://pt.wikipedia.org/api/rest_v1/page/summary/` (somente leitura, sem chave).
- Entrada: título do artigo `titulo` (1 a 200 caracteres).
- Método GET, timeout de 8 segundos, `redirect: manual`, resposta JSON limitada a 100 KB.
- A API redireciona o título para a forma canônica (ex.: "brasil" → "Brasil"); o adaptador segue no máximo um redirecionamento, e só para o mesmo host e caminho fixo — qualquer outro destino é recusado.
- Resposta normalizada com `{ titulo, descricao, resumo, url, miniatura, desambiguacao }`: só esses campos chegam ao projeto — `url` só quando aponta para `https://pt.wikipedia.org/wiki/` e `miniatura` só quando aponta para `https://upload.wikimedia.org/`. Artigo inexistente responde 404 ("Artigo não encontrado na Wikipédia em português").
- Não aceita URL, host, método, cabeçalho, chave ou escopo enviados pelo projeto.

### Adaptador Freesound (somente privado)

- Host fixo: `https://freesound.org/apiv2/search/text/`.
- Entrada: termo da busca `q` (1 a 100 caracteres) e página `pagina` de 1 a 20 (padrão 1).
- Método GET, timeout de 15 segundos, `redirect: manual`, resposta JSON limitada a 100 KB.
- Usa o segredo `FREESOUND_API_KEY` do Cloudflare (Settings → Variables and Secrets), lido só no servidor. Sem ele, a execução responde 501; a chave nunca vai para o projeto nem para a resposta.
- Reusa o filtro e a normalização de `/api/sons`: só prévias MP3 de 1 a 30 segundos, com licença CC0 ou CC BY, hospedadas em `cdn.freesound.org`. A resposta devolve `{ sons: [{ url, pagina, autor, licenca, titulo, duracao, fonte }], pagina, mais }`.
- Não aceita URL, host, método, cabeçalho, chave ou escopo enviados pelo projeto.
- A operação `buscar` tem `publico: false` no catálogo: aprovar com `publico: true` é recusado (403) e a rota pública recusa a execução (403). O uso é pela rota privada `/api/conectores/executar`, com sessão do PocketCode.

### Configuração do Cloudflare

Crie um namespace KV dedicado e associe-o ao Pages com o nome de binding exatamente `CONNECTORS`. Ele deve ser separado de `LOCK`, que guarda sessões e tentativas de senha. Sem esse binding, a Central responde 503, mas o restante do PocketCode continua funcionando. A gestão visual está em **Ajustes → Central de APIs → Gerenciar aprovações**. O binding é uma configuração do Cloudflare: um commit no GitHub não cria nem associa esse recurso automaticamente.

**Limite atômico (opcional, passo 2):** publique o Worker em `do-limite/` uma vez (`cd do-limite && npx wrangler deploy`) e ligue o namespace ao Pages com o binding exatamente `LIMITE_CONECTORES` (**Workers & Pages → pocket-code-ai → Settings → Bindings → Add → Durable Object**, Production e Preview). Sem esse binding, o gateway público continua no limite por KV (melhor esforço); com ele, as cotas passam a ser atômicas e Ajustes mostra "limite atômico ativo". Detalhes e custo no plano gratuito em `do-limite/README.md`.

A expansão para outros adaptadores e a configuração segura de credenciais não fazem parte da primeira entrega. Não cadastre segredos em projetos nem tente liberar conectores que não estejam no catálogo executável.


## 13. Testes e validação — Parte 4 (concluída)

A Parte 4 ampliou a validação automatizada do gateway sem usar chaves ou serviços reais. Os testes usam KV e respostas HTTP simulados e exercitam o roteador real do Pages Functions quando a fronteira de autenticação é relevante.

Cobertura adicionada nesta etapa:

- rejeição de campos extras, operações desconhecidas, origens inseguras e corpos JSON inválidos ou acima de 8 KB;
- execução privada apenas com concessão e operação aprovadas, além de verificação de que campos extras da API externa não chegam ao projeto;
- bloqueio de rotas privadas sem sessão e separação do endpoint público, que continua exigindo concessão e origem exata;
- falhas do serviço externo: redirecionamento, HTTP 429/5xx, MIME incorreto, JSON inválido, resposta sem os campos esperados, resposta acima de 100 KB e falha de rede/timeout;
- limites públicos de 20 chamadas por projeto/hora e 10 por IP/hora, inclusive quando uma cota já está esgotada;
- falha fechada com 503 se o KV ou o Durable Object não puder verificar os limites.

A leitura da resposta externa é interrompida assim que ultrapassa 100 KB, em vez de carregar o corpo inteiro antes de conferir o tamanho. A verificação das duas cotas lê ambos os contadores antes de gravar, para não consumir a cota de IP quando a cota do projeto já estiver esgotada.

**Limitação mantida (só sem o binding `LIMITE_CONECTORES`):** Workers KV é eventualmente consistente e não fornece incremento atômico neste fluxo. Sem o Durable Object, as cotas continuam sendo controles de melhor esforço, não uma barreira contra concorrência ou abuso avançado. O gateway público continua restrito a Open-Meteo e Wikipédia, sem segredo e somente leitura. Não liberar outros conectores públicos nesta etapa.

**Resultado da Parte 4:** a PR #44 foi integrada à `main`. O workflow #417 terminou com sucesso: 204 testes automatizados passaram, a checagem de sintaxe, TypeScript e formatação passou, e o Playwright no navegador também passou. O deploy foi pulado nessa execução de PR; a publicação de produção ocorre pelo workflow da `main` após a integração.

## 14. Uso operacional e acabamento — Parte 5 (concluída)

### Aprovar um conector pelo PocketCode

1. Entre no PocketCode e selecione o repositório do projeto consumidor.
2. Abra **Ajustes → Central de APIs → Gerenciar aprovações → Aprovar conector**.
3. Informe um identificador estável do projeto (*slug*): somente letras minúsculas, números e hífens, começando e terminando com letra ou número (3 a 50 caracteres). Use exatamente o mesmo identificador nas chamadas.
4. Escolha um conector do catálogo e marque somente as operações necessárias.
5. Escolha **privado** ou **público**. O modo privado exige uma sessão autenticada do PocketCode. O modo público exige pelo menos uma origem HTTPS exata do site publicado (por exemplo, `https://usuario.github.io`), sem caminho, barra final, curingas ou porta personalizada.
6. Confira o resumo e confirme **Aprovar conector**. A aprovação não cria credenciais e não instala bibliotecas no projeto; ela autoriza somente o conector e as operações selecionadas. Se o acesso for público, a aprovação gera um **token de visitante** (Passo 3), mostrado uma única vez: copie para o código do projeto publicado, no cabeçalho `X-PocketCode-Token`. Reaprovar um projeto público preserva o token existente.
7. Para conferir ou remover autorizações, use **Ver aprovações** ou **Revogar conector**. A revogação exige escolher o projeto e o conector e impede novas execuções depois da propagação do KV. Para trocar o token sem revogar a concessão, use **Gerar ou rotacionar token**: o token anterior deixa de valer e o novo aparece uma única vez.

O catálogo executável atual apresenta **Open-Meteo → previsão** (público, sem chave), **Wikipédia → resumo** (público, sem chave) e **Freesound → buscar** (somente privado, com chave no servidor). Não há tela de cadastro de chaves de API nesta versão, e nenhum segredo deve ser incluído no código do projeto.

### Chamada privada

A rota privada é destinada a chamadas feitas no contexto autenticado do PocketCode. Além do cookie de sessão, pedidos POST precisam do cabeçalho anti-CSRF usado pelo app:

```js
const resposta = await fetch('/api/conectores/executar', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'PocketCode'
  },
  body: JSON.stringify({
    projeto: 'meu-jogo',
    conector: 'open-meteo',
    operacao: 'previsao',
    entrada: { latitude: -3.7, longitude: -38.5, dias: 3 }
  })
});
const resultado = await resposta.json();
if (!resposta.ok) throw new Error(resultado.error || 'Falha na consulta');
console.log(resultado.dados);
```

Não copie essa chamada para um site público: o cookie do PocketCode não é uma credencial de visitante e a rota privada não é um endpoint CORS público.

### Chamada de projeto publicado

O projeto publicado usa `POST /api/publico/conectores/executar` no domínio do PocketCode. O exemplo completo da seção 12 usa os mesmos identificadores da concessão. O navegador envia a origem automaticamente; o preflight `OPTIONS` consulta `?projeto=<slug>&conector=<id>`. A origem precisa coincidir caractere por caractere com uma das origens aprovadas.

Resposta de sucesso (formato resumido):

```json
{
  "ok": true,
  "dados": {
    "latitude": -3.7,
    "longitude": -38.5,
    "timezone": "America/Fortaleza",
    "current": {},
    "current_units": {},
    "daily": {},
    "daily_units": {}
  },
  "metadados": {
    "conector": "open-meteo",
    "operacao": "previsao"
  }
}
```

Os objetos `current` e `daily` contêm somente os campos normalizados pelo adaptador. Não dependa de campos extras enviados pelo serviço externo.

### Erros e limites

| HTTP | Significado | O que conferir |
|---|---|---|
| 400 | Entrada, projeto, operação ou corpo inválido | IDs, coordenadas, dias (1–7) e formato JSON |
| 401 | Sessão ausente ou inválida em rota privada | Entrar novamente no PocketCode |
| 403 | Conector/operação não aprovada, origem não autorizada ou token de visitante inválido/ausente | Concessão, modo público, origem HTTPS exata e o token gerado na aprovação (cabeçalho `X-PocketCode-Token`) |
| 429 | Cota atingida | Aguardar a janela de uso; 20 por projeto/hora e 10 por IP/hora |
| 501 | Segredo do conector ausente no servidor | Conferir `FREESOUND_API_KEY` no Cloudflare (Settings → Variables and Secrets) |
| 502 | Serviço externo indisponível ou resposta recusada | Tentar novamente mais tarde; não repetir em laço |
| 503 | KV ausente/indisponível ou limite impossível de verificar | Conferir o binding `CONNECTORS` no Cloudflare (e o `LIMITE_CONECTORES`, se o limite atômico estiver ligado) |

Sem o binding `LIMITE_CONECTORES`, os limites em Workers KV não são atômicos e podem sofrer atraso de propagação. Eles reduzem uso acidental, mas não equivalem a uma proteção forte contra abuso concorrente. A identidade de visitante já existe (token por projeto, passo 3); para tráfego público relevante, ligue o limite atômico antes de ampliar o acesso.

### Passo 2 — limite atômico com Durable Object

Um Durable Object por projeto (`LimiteConectores`, em `do-limite/src/index.js`) guarda o contador do projeto e o contador de cada IP na mesma janela fixa de 1 hora, com verificação e incremento numa só operação — sem a condição de corrida do KV. As cotas não mudam: 20 por projeto/hora e 10 por IP/hora. O gateway usa o objeto só quando o binding `LIMITE_CONECTORES` existe; sem ele, continua no limite por KV, e Ajustes mostra "limite por KV (melhor esforço)". Se o objeto falhar (inclusive por cota gratuita esgotada), o gateway falha fechado com 503 — nunca volta para o KV em silêncio. O objeto é publicado à parte, uma vez só (`cd do-limite && npx wrangler deploy`), e o binding é criado no painel (veja "Configuração do Cloudflare" acima e `do-limite/README.md`). Custo no plano gratuito, conferido em 05/12/2026: 100.000 requisições/dia, 13.000 GB-s/dia, 5 milhões de leituras e 100.000 escritas SQLite/dia, 5 GB no total — muito acima do uso esperado (uma chamada ao objeto por execução pública).

### Passo 3 — identidade de visitante (token por projeto)

Cada concessão pública tem um token de visitante próprio, gerado na aprovação: `pk_` seguido de 32 bytes aleatórios em base64url. O projeto publicado envia o token no cabeçalho `X-PocketCode-Token` de cada chamada; o gateway confere token + origem exata + cota atômica (20 por projeto/hora e 10 por IP/hora, sem mudança). O servidor guarda só o hash SHA-256 do token na concessão, nunca o valor bruto, e a lista de concessões devolve só `temToken` e a data de criação — o token bruto aparece uma única vez, na aprovação ou na rotação, e depois não pode ser recuperado: se perder, gire um novo.

Rotação e revogação ficam na tela de gestão (**Ajustes → Central de APIs → Gerenciar aprovações → Gerar ou rotacionar token**, rota privada `POST /api/conectores/token`). Girar o token invalida o anterior (após a propagação do KV) e o projeto publicado para até o código ser atualizado. Revogar a concessão revoga o token junto. Não existe "remover token": sem ele, a concessão voltaria ao modo antigo, só com origem e cota. Reaprovar um projeto público preserva o token; aprovar como privado limpa o token.

Concessões públicas aprovadas antes do Passo 3 não têm token e continuam funcionando só com origem e cota, até o dono gerar um na tela de gestão — nada quebra na publicação. A tela **Ver aprovações** mostra quais concessões públicas ainda estão sem token.

**Decisão: token por projeto, não Cloudflare Turnstile.** O Turnstile (gratuito, sem login) prova que a chamada veio de um navegador real, mas não amarra a chamada a um projeto, não dá revogação por projeto e exige um widget com sitekey em cada projeto publicado, com um segredo novo (`TURNSTILE_SECRET_KEY`) para o servidor verificar — além de atrito de desafio e latência a cada uso, e de um navegador sem interface (headless) ainda passar no desafio. O token resolve o problema certo para o PocketCode: identifica o projeto, é revogável por projeto, não precisa de serviço externo, segredo novo, widget nem mudança de experiência no projeto publicado, e funciona com a chamada `fetch` atual (um cabeçalho a mais). A limitação honesta é a mesma nos dois: o token fica no código do projeto publicado e quem lê o código pode copiá-lo — por isso ele não é um segredo de API e só vale combinado com origem exata e cota atômica. Com o token, o pré-requisito final para abrir um adaptador público novo (Wikipédia) está cumprido; a abertura em si é outro passo, com revisão própria.

### Estado final do Projeto 2

As cinco partes planejadas foram entregues: catálogo/contrato, descoberta assistida, primeira integração controlada, testes/validação e documentação/acabamento. O escopo entregue é deliberadamente incremental: **Open-Meteo e Wikipédia são os adaptadores públicos** e **Freesound é o segundo adaptador executável, somente privado** (passo 1 pós-Projeto 2); a **limitação atômica** chegou no passo 2 pós-Projeto 2 (Durable Object, opcional por binding), a **identidade de visitante** no passo 3 (token por projeto, revogável, conferido junto com origem exata e cota atômica) e a **Wikipédia como segundo adaptador público** no passo 4 (somente leitura, sem chave, resumo de artigo em português). Outros conectores e o armazenamento de credenciais de terceiros exigem implementação própria, revisão de segurança e testes antes de qualquer liberação. A IA pode analisar e recomendar, mas não conecta serviços nem concede permissões sem aprovação humana.
