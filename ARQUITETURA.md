# Arquitetura do PocketCode AI

Este documento descreve como o sistema é montado: os componentes, como os dados circulam entre eles, onde cada coisa fica guardada e as decisões de projeto por trás disso. Os detalhes de cada assunto, função por função, estão na pasta [docs/](docs/README.md).

## Sumário

1. [Princípios](#1-princípios)
2. [Componentes](#2-componentes)
3. [Fluxo do agente de código](#3-fluxo-do-agente-de-código)
4. [Fluxo do modo Vídeo](#4-fluxo-do-modo-vídeo)
5. [Front-end](#5-front-end)
6. [Proxy (Cloudflare Pages Functions)](#6-proxy-cloudflare-pages-functions)
7. [Motor de vídeo (repositório meus-videos)](#7-motor-de-vídeo-repositório-meus-videos)
8. [Onde os dados ficam](#8-onde-os-dados-ficam)
9. [Segurança em camadas](#9-segurança-em-camadas)
10. [Qualidade: testes, tipos e publicação](#10-qualidade-testes-tipos-e-publicação)
11. [Documentação técnica por assunto](#11-documentação-técnica-por-assunto)

## 1. Princípios

| Princípio | Consequência no projeto |
|---|---|
| **Celular primeiro, sem computador** | Toda configuração é feita por navegador (Cloudflare, GitHub). Não há build, terminal nem dependências no app. |
| **Nenhum segredo no aparelho** | Chaves e tokens vivem só no Cloudflare; o navegador fala apenas com `/api/*`. |
| **Revisão humana antes de publicar** | A IA propõe; o app mostra prévia e diff; commit, PR e merge são sempre um toque seu. |
| **Custo zero no uso pessoal** | Planos grátis: Cloudflare Pages, cotas gratuitas de IA, GitHub Actions em repositório público, vozes do Edge, trilhas e efeitos gerados por código. |
| **Números conferíveis** | No modo Vídeo, nenhum número aparece sem estar numa tabela com fonte, link e data, conferida duas vezes (no app e no GitHub). |

## 2. Componentes

```mermaid
flowchart TB
  subgraph Aparelho["Celular (navegador / PWA instalado)"]
    UI["Interface: index.html + css + js/*.js<br/>módulos ES, sem build"]
    IDB[(IndexedDB<br/>chats, imagens)]
    LS[(localStorage<br/>preferências, estado do vídeo)]
    UI --- IDB
    UI --- LS
  end
  subgraph CF["Cloudflare Pages"]
    STATIC[Arquivos estáticos<br/>CSP em _headers]
    FN["Proxy /api/*<br/>functions/api/[[path]].js<br/>+ functions/_proxy/"]
    KV[(KV LOCK<br/>sessões e tentativas)]
    KVC[(KV CONNECTORS<br/>concessões de APIs)]
    WAI[Workers AI<br/>FLUX]
    FN --- KV
    FN --- KVC
    FN --- WAI
  end
  subgraph Ext["Serviços externos"]
    GH[GitHub API]
    AI[Gemini · Groq · OpenRouter<br/>IAs personalizadas]
    DATA[IBGE · BCB · Banco Mundial<br/>Câmara · Senado · Wikipédia…]
    MED[Brave · Wikimedia · Pixabay · NASA<br/>Freesound]
  end
  subgraph Repos["Repositórios do GitHub"]
    APPS[(meus-apps<br/>+ GitHub Pages)]
    VID[(meus-videos<br/>Actions + Releases)]
    SK[(minhas-skills)]
  end
  UI -->|HTTPS, cookie de sessão| FN
  UI --> STATIC
  FN --> GH
  FN --> AI
  FN --> DATA
  FN --> MED
  GH --> APPS
  GH --> VID
  GH --> SK
```

| Componente | Tecnologia | Responsabilidade |
|---|---|---|
| Interface | HTML, CSS e JavaScript em módulos ES | Telas, estado da conversa, cards, prévia isolada, modo Vídeo e Mídia. |
| Proxy | Cloudflare Pages Functions | Login, sessões, GitHub, IAs, dados, mídia e gateway de conectores. Único lugar com segredos. |
| Repositório de apps | GitHub + GitHub Pages | Destino do código gerado e publicação dos sites. |
| Motor de vídeo | GitHub Actions, Node 22, Remotion, Python, ffmpeg | Confere o pedido, narra, desenha as cenas, mistura o áudio e publica no Release. |
| Skills | Repositório Git com Markdown | Manuais que a IA lê sob demanda, em todos os modos. |

## 3. Fluxo do agente de código

```mermaid
sequenceDiagram
  actor U as Você
  participant A as App (celular)
  participant P as Proxy
  participant I as IA
  participant G as GitHub
  U->>A: pedido no chat
  A->>P: POST /api/chat (instruções + histórico + arquivos marcados)
  P->>I: pedido no formato do provedor (com a chave)
  I-->>P: resposta em streaming
  P-->>A: texto aos poucos
  opt a IA pede arquivos ou busca (até 3 rodadas)
    A->>P: GET /api/github/... (ler)
    A->>P: POST /api/chat (com o conteúdo lido)
  end
  A->>A: cards, autoverificação na prévia escondida
  U->>A: Commit ou Branch + PR
  A->>P: API de dados do Git (blobs, árvore, commit, ref)
  P->>G: rota da lista permitida
  G-->>A: commit / PR criado
```

Pontos de projeto:
- **Streaming** com limites de tempo no app e no proxy; se o provedor falha antes do primeiro texto, o app tenta **um** provedor reserva.
- **Contexto controlado**: só as últimas 20 mensagens vão à IA; as anteriores viram um resumo; blocos de código antigos são encurtados; o limite por arquivo segue a janela do modelo.
- **Modo 🔁 Até terminar**: cada rodada vira um commit numa branch `ai/tarefa-…`; o resultado volta como Pull Request.
- **Modo 🎯 Missão**: primeiro a IA propõe um plano estruturado, sem escrever arquivos. O usuário aprova ou cancela no cartão. A execução aprovada reutiliza o ciclo de rodadas do Até terminar, com branch própria, revisão e Pull Request; não duplica o mecanismo de commits.

## 3.1. Equipe híbrida de agentes (Etapa 5)

No modo Código, o chip **🤝 Equipe** pede ao modelo ativo uma sugestão de especialistas. A pessoa pode alterar os papéis marcados antes de salvar a seleção local. Cada especialista selecionado recebe uma chamada independente com o mesmo contexto de trabalho e instruções de função específicas; os relatórios são reunidos no prompt do agente principal como dados de apoio. Falhas individuais não impedem a resposta principal, e o botão de parar interrompe a sequência. Os papéis não executam operações GitHub: arquivos, commits, branches e Pull Requests continuam sob os fluxos existentes e suas confirmações. A mesma equipe pode ser consultada nas rodadas seguintes do Até terminar e da execução de uma missão aprovada.

## 3.2. Motores de jogos no PocketCode

A seleção de motor é compartilhada entre Chat livre e Modo Código. Quando o pedido é um jogo, `js/motores-jogos.js` consulta `ADAPTADORES_JOGOS`: Phaser 3.90.0 é o padrão; tecnologias alternativas explicitamente solicitadas seguem suas skills existentes; motores sem adaptador são recusados como integração, sem substituição silenciosa. `js/prompts.js` injeta a mesma orientação nos dois modos. O Chat livre mantém o HTML único; o Modo Código organiza os arquivos na pasta do projeto.

A autoverificação funcional também aceita contratos declarativos para jogos Phaser: boot, cena, toque, teclado, posição de entidades, dados de jogo e corpos Arcade Physics. O contrato não executa código arbitrário e as falhas seguem o ciclo existente de correção da IA.

A prévia de `js/previa.js` usa `previa-quadro.html` em iframe sandbox. Para jogos Phaser no Modo Código, identifica recursos estáticos da branch, busca os dados pelo proxy autenticado e os envia ao quadro por `postMessage`; os endereços blob são criados dentro do iframe, sem expor o token do GitHub. A prévia visível e a autoverificação escondida reutilizam esse carregamento.

Depois do commit ou da criação de um PR, `verificaDependenciasPublicacao` em `js/entrega-projeto.js` compara referências locais estáticas conhecidas com os arquivos entregues e a árvore da branch. O status do card orienta a conferência no GitHub Pages. Essa análise não executa o jogo publicado e não identifica todo caminho calculado dinamicamente; o teste final no endereço publicado permanece manual. Os formatos, limites e exemplos estão em [docs/motores-jogos.md](docs/motores-jogos.md) e [docs/exemplos-phaser.md](docs/exemplos-phaser.md).

O fluxo de publicação usa o repositório e a branch selecionados. Não há cópia automática entre repositórios diferentes: para publicar em `meus-apps`, selecione esse repositório antes de enviar e mantenha cada jogo numa pasta própria.
 
## 3.3. Descoberta assistida de APIs (Projeto 2, Parte 2)

No Modo Código, `js/prompts.js` inclui as instruções `API_DESC_TXT` de `js/apis-descoberta.js`. A IA analisa o objetivo e o contexto do repositório, confere o inventário de integrações já existentes e, quando há necessidade concreta, pode emitir um bloco estruturado `api-proposta`. O parser valida o formato, os campos, as opções e aceita somente links HTTPS; `js/markdown.js` apresenta um cartão de leitura com capacidades, autenticação, custos, limites, dados, permissões, riscos e pendências.

Esta etapa não possui busca web em tempo real: a IA não pode afirmar que consultou documentação externa. Links e características sem fonte no contexto ficam explicitamente como não verificados ou pendentes. O cartão é informativo; não conecta APIs, não executa chamadas, não solicita credenciais e não concede permissões. A decisão humana continua obrigatória, e configuração/execução pertencem à Parte 3.

## 4. Fluxo do modo Vídeo

```mermaid
sequenceDiagram
  actor U as Você
  participant A as App
  participant P as Proxy
  participant I as IA
  participant R as meus-videos (GitHub)
  participant W as Actions (motor/)
  U->>A: tema + opções da gaveta
  A->>I: plano de buscas (via proxy)
  A->>P: GET /api/dados (só fontes liberadas)
  A->>I: roteiro em JSON (dados, cenas, ganchos, post)
  A->>A: conferência dos números (video-regras.js)
  A->>P: fotos (Brave principal; Wikimedia/Pixabay/NASA fallback) e sons (/api/sons)
  U->>A: revisão, trocas de foto e som, Aprovar
  A->>P: /api/foto e /api/som (baixa os arquivos)
  A->>R: commit único: pedido.json + fundos/ + sons/
  A->>R: workflow_dispatch (video.yml)
  R->>W: verifica.mjs → narrar.py → Remotion → juntar.py
  W->>R: Release com vídeo, narração, legendas, capa, post
  A->>R: acompanha a execução e mostra o resultado
```

As regras do pedido existem em dois lugares idênticos: `js/video-regras.js` (no app, para mostrar os problemas antes) e `motor/scripts/regras.mjs` (no GitHub, como garantia). Se mudar uma, mude a outra.

## 5. Front-end

- **Sem build**: cada arquivo de `js/` é um módulo carregado pelo `index.html`, na ordem; `js/iniciar.js` é sempre o último.
- **Estado compartilhado** num único objeto `estado` (`js/base.js`); a base nunca importa das telas, que se registram em `ganchos`.
- **HTML seguro**: todo HTML é montado com a tag `html```, que escapa cada valor; um teste bloqueia HTML montado à mão.
- **Prévia isolada**: o app gerado roda em `previa-quadro.html`, num `iframe` com `sandbox` e sem acesso ao PocketCode, recebendo o código por `postMessage`. O inspetor visual troca mensagens com o quadro, destaca um elemento e aplica estilos temporários por uma lista permitida; não recebe acesso ao DOM da página isolada.
- **PWA**: `manifest.webmanifest` e `sw.js` com estratégia *rede primeiro* (sempre a versão nova quando há internet; cópia só para abrir offline).
- **Identidade visual**: tokens e componentes em `css/style.css` (`:root`), documentados em [docs/design.md](docs/design.md) — direção Opção B, Estúdio criativo: fundo azulado `#0b1220`, verde-água `#10b981` como marca, escala de tipografia 12/13/15/17/20 px, alvos de toque de no mínimo 44 px e largura máxima de 720 px no desktop. Sem tema claro e sem biblioteca de interface.

Grupos de módulos (lista completa em [docs/codigo.md](docs/codigo.md)):

| Grupo | Arquivos principais |
|---|---|
| Base e utilidades | `base.js`, `dialogos.js`, `sheet.js`, `acessibilidade.js`, `iniciar.js` |
| Conversa com a IA | `chamada-ia.js`, `prompts.js`, `chat-envio.js`, `chat-render.js`, `markdown.js`, `leitura-auto.js`, `resumo-auto.js` |
| Entrega de código | `commit-pr.js`, `entrega-projeto.js`, `patch.js`, `patch-diagnostico.js`, `pull-requests.js`, `continuar-desfazer.js`, `historico.js`, `ate-*.js` |
| Qualidade | `previa.js`, `previa-eventos.js`, `autoverificacao.js`, `github-actions.js`, `avisos-sensiveis.js`, `diff.js` |
| Configuração | `painel-apis.js`, `modelos-ia.js`, `ias-personalizadas.js`, `senha.js`, `backup.js` |
| Skills | `skills.js`, `minhas-skills.js`, `skills-tela.js`, `skills-iniciais.js` |
| Vídeo e Mídia | `video.js`, `video-ia.js`, `video-github.js`, `video-regras.js`, `video-fotos.js`, `video-sons.js`, `video-fontes.js`, `midia.js`, `modos.js` |
| Repositórios | `repositorios.js` (tela do modo), `zip-importacao.js` (parser ZIP próprio e plano de importação, puro e testável), `repos-protegidos.js` (lista de protegidos do cliente) |

## 6. Proxy (Cloudflare Pages Functions)

O roteador `functions/api/[[path]].js` confere a sessão e encaminha; cada assunto fica num arquivo de `functions/_proxy/` (que não exporta `onRequest` e, por isso, não vira rota).

| Arquivo | Rotas | Função |
|---|---|---|
| `sessao.js` | `/api/login`, `/api/logout`, `/api/sessoes` | Senha, cookie assinado (HMAC), limite de tentativas, aparelhos conectados. |
| `github.js` | `/api/github/*` | Lista fechada de rotas (`GH_ROTAS`), bloqueio de `force`, proteção da branch principal, redirecionamentos sem token. Apagar repositório (`DELETE repos/dono/nome`, exato) tem proteções próprias: confirmação no corpo igual ao dono/nome, dono igual ao usuário do token e recusa dos protegidos (`REPOS_PROTEGIDOS_PROXY`, cópia de `js/repos-protegidos.js` com teste de igualdade). A lista só intercepta esse DELETE exato: apagar arquivo/pasta (commit com `sha: null`), branch não principal, release e tag dentro de um protegido segue como antes. |
| `ia.js` | `/api/models`, `/api/chat`, `/api/image` | Provedores, quatro formatos de API, streaming, domínios liberados para chaves, geração de imagem. |
| `dados.js` | `/api/dados`, `/api/foto` | Fontes de dados públicos (lista fechada) e download de fotos (Brave assinada, Commons, Pixabay, NASA). |
| `fotos.js` | `/api/fotos` | Busca de imagens no Brave (motor principal, chave no servidor, Safe Search ligável/desligável), no Pixabay e na NASA (fallback), no formato das fotos do Commons. |
| `sons.js` | `/api/sons`, `/api/som` | Busca e download de sons de ambiente do Freesound (CC0 e CC BY). |
| `conectores.js` | `/api/conectores/*`, `/api/publico/conectores/*` | Catálogo fechado, concessões por projeto, execução privada/pública e adaptadores Open-Meteo, Wikipédia e Freesound. Usa KV `CONNECTORS`; limite público atômico com o Durable Object `LIMITE_CONECTORES` (`do-limite/`), ou por KV sem ele. Identidade de visitante por token de projeto (passo 3): token `pk_...` gerado na aprovação, guardado só como hash SHA-256, conferido no cabeçalho `X-PocketCode-Token` junto com origem exata e cota, com rotação em `POST /api/conectores/token`. |

Referência completa de cada rota: [docs/proxy.md](docs/proxy.md).

### 6.1. Central inteligente de APIs (Projeto 2)

A arquitetura implementada separa **descoberta** (propostas da IA), **catálogo** (IDs e operações permitidas), **adaptadores** (integração específica) e **concessões** (aprovação explícita por projeto). O app apresenta a gestão em Ajustes → Central de APIs; a execução ocorre somente no servidor, nunca com URLs ou segredos escolhidos pelo código gerado.

O catálogo executável atual é fechado e contém Open-Meteo, operação `previsao`, somente leitura e sem chave, Wikipédia, operação `resumo`, somente leitura e sem chave, e Freesound, operação `buscar`, somente leitura e somente privada (com chave no servidor). O gateway privado exige sessão do PocketCode; o gateway público exige concessão explícita, origem HTTPS exata, operação marcada como pública e, quando a concessão tem token, o token de visitante no cabeçalho `X-PocketCode-Token`. As concessões ficam no KV `CONNECTORS`, separado do KV `LOCK`. Os limites públicos (20 por projeto/hora e 10 por IP/hora) são atômicos quando o binding Durable Object `LIMITE_CONECTORES` está configurado; sem ele, são de melhor esforço no KV — por isso não são uma proteção suficiente para conectores pagos, privados ou com escrita.

A IA pode identificar necessidades, comparar opções e recomendar uma API, mas não consulta documentação externa em tempo real nesta etapa, não pede credenciais, não conecta serviços e não concede permissões. A pessoa confirma cada autorização. As rotas antigas de dados e mídia (`/api/dados`, `/api/fotos`, `/api/sons` e relacionadas) mantêm seus contratos próprios; não foram migradas para o catálogo. Contratos e exemplos: [docs/apis-conectores.md](docs/apis-conectores.md) e [docs/proxy.md](docs/proxy.md).
## 7. Motor de vídeo (repositório meus-videos)

```
meus-videos/
├── videos/<nome>/      pedido.json, fundos/ (imagens e fotos), sons/ (ambiente), LEIAME.md
├── audios/<nome>/      pedido de narração (modo Mídia)
├── imagens/<nome>/     imagens salvas pela Galeria
├── motor/              scripts/ (Python e Node), src/ (cenas Remotion), tests/, package.json
└── .github/workflows/  video.yml, voz.yml, testes.yml
```

Etapas do `video.yml` (executadas dentro de `motor/`):

1. **Conferência** (`verifica.mjs`): as mesmas regras do app; pedido com número fora da tabela não vira vídeo.
2. **Mídia**: copia fundos, fotos e sons gravados pelo app; baixa as fotos que faltarem; contornos de municípios do IBGE.
3. **Narração** (`narrar.py`, Edge TTS): a duração de cada cena sai do tempo da fala; gera legendas e o texto do Release.
4. **Cenas** (Remotion): transições, legenda no estilo escolhido, números que aparecem quando a voz os fala.
5. **Áudio** (`juntar.py`): trilha gerada (`musica.py`), efeitos (`efeitos.py`), sons de ambiente por cena e a voz por cima.
6. **Publicação**: Release com `video.mp4`, `video-sem-audio.mp4`, `narracao.mp3`, `legendas.srt`, `trilha.mp3`, `capa.jpg` e `post.txt`; o `LEIAME.md` da pasta ganha o link.

O modo **storyboard** para depois da narração e publica uma foto de cada cena para conferência, antes de gastar o render completo.

## 8. Onde os dados ficam

| Dado | Local | Observação |
|---|---|---|
| Chaves, token, senha | Segredos do Cloudflare | Nunca chegam ao navegador. |
| Sessão de login | Cookie `HttpOnly` + KV `LOCK` | 30 dias; pode ser encerrada à distância. |
| Mensagens dos chats | IndexedDB do navegador | Até 200 por chat; entram no backup. |
| Preferências, IAs cadastradas, estado do vídeo | `localStorage` | Pequenos; limpar os dados do site apaga. |
| Imagens geradas | IndexedDB | As 30 mais recentes; fora do backup. |
| Código e sites | `meus-apps` (ou o repositório escolhido) | Histórico completo no Git. |
| Pedidos de vídeo | `meus-videos/videos/` | Os arquivos grandes ficam nos Releases. |
| Skills | `minhas-skills` | Lidas pelo app e cacheadas por `sha`. |

## 9. Segurança em camadas

1. **Autenticação**: senha longa + cookie assinado; limite progressivo de tentativas; `SESSION_SECRET` impede descobrir a senha a partir de um cookie copiado.
2. **Requisições que mudam algo** exigem o cabeçalho `X-Requested-With: PocketCode` (proteção contra uso do cookie por outros sites).
3. **Menor privilégio no proxy**: rotas do GitHub em lista fechada; chaves de IA só para domínios liberados; dados e mídia só de domínios fixos; sem seguir redirecionamentos para fora.
4. **Navegador**: Content-Security-Policy estrita; código gerado só em `iframe` com `sandbox`; texto vindo de fora sempre escapado.
5. **Revisão humana**: diff e prévia antes de publicar; aviso de arquivo sensível no card e no merge.
6. **Token com permissões mínimas** e validade, com aviso de vencimento no app.

Modelo de ameaças e detalhes: [GUIA-COMPLETO.md → Segurança](GUIA-COMPLETO.md#segurança).

## 10. Qualidade: testes, tipos e publicação

| Verificação | Onde | Bloqueia o deploy |
|---|---|---|
| Sintaxe (`node --check`) | `testes.yml` | sim |
| Testes unitários do proxy e do front (`tests/app.test.mjs`) | `testes.yml` | sim |
| Tipos (TypeScript sobre JSDoc, `jsconfig.json`) | `testes.yml` | sim |
| Ponta a ponta num Chrome de celular (`tests/navegador/`) | `testes.yml` | sim |
| Formatação (Prettier) | `testes.yml` | não (só aviso) |
| Regras e estrutura do motor de vídeo (`motor/tests/`) | `meus-videos/testes.yml` | — |
| Vídeo de exemplo renderizado a cada mudança no motor | `meus-videos/video.yml` | — |

A publicação no Cloudflare acontece pelo próprio workflow (`wrangler pages deploy`), **somente depois** que todas as verificações passam.

## 11. Documentação técnica por assunto

| Arquivo | Leia quando quiser saber… |
|---|---|
| [docs/continuar.md](docs/continuar.md) | **por onde começar** a mexer no projeto (pessoa ou IA): regras de trabalho, glossário e mapa de assunto → arquivo |
| [docs/agente.md](docs/agente.md) | a conversa com a IA: cards, commit e PR, patch, leitura automática, busca, Até terminar, autoverificação, limite de contexto |
| [docs/telas.md](docs/telas.md) | modos, Chat livre, imagens, repositórios e branches, Arquivos, site, IA e modelos, Ajustes, skills, Vídeo e Mídia |
| [docs/codigo.md](docs/codigo.md) | cada arquivo e pasta, como os módulos se ligam, convenções de nomes, tipos e formatação |
| [docs/proxy.md](docs/proxy.md) | as rotas do servidor (`/api/*`), login, sessões e aparelhos conectados |
| [docs/guia-de-uso.md](docs/guia-de-uso.md) | o uso do app passo a passo e a solução de problemas |
| [docs/design.md](docs/design.md) | a identidade visual: tokens, tipografia, componentes e convenções do Redesign |

O que mudou em cada versão está no [CHANGELOG.md](CHANGELOG.md).
