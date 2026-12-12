# Estrutura do código

O que há em cada pasta e arquivo do repositório e como os módulos JavaScript se ligam.

## Convenções do código

- **Tipos:** `jsconfig.json` liga a checagem do TypeScript em `js/*.js` (`checkJs`; `strict` desligado, mas `strictNullChecks` ligado: valor que pode ser `null`/`undefined` — `localStorage.key()`, `querySelector()`, `getContext()`, `dataset.x`, campo opcional — precisa ser conferido ou ter um padrão (`|| ''`, `?? 0`) antes de usar) e `tipos/app.d.ts` descreve as formas globais: `Estado` (o objeto `estado`; um campo novo do estado precisa entrar lá, senão a checagem acusa), `Prefs` (`prefs`, localStorage `pf`), `Servidor`, `Mensagem`, `ArquivoArvore`, `Card`, `ListaChats`, `Provedor`, `IaPersonalizada`, mais `Error.st/status/stopped` e a tela cheia `webkit*`. Funções principais têm JSDoc (base.js, `pedeIa`, `buildSys`, `commitDoCard`). Elementos da página que o código usa como botão/campo levam conversão de tipo em comentário: `/** @type {HTMLInputElement} */ (d.querySelector('#x'))`. Propriedades guardadas em funções (`toast.t`, `gh.w`, `onLive.t`, `hiddenRun.stop`) são declaradas logo depois da função. No CI é o passo *Conferir os tipos* (bloqueia o deploy).
- **Nomes e formatação:** os nomes curtos mais usados ganharam (em 23/11/2026) nomes descritivos, sem mudar o que o código faz. As chaves guardadas no aparelho (localStorage `pf`, `tel`, `texp`…) continuam as mesmas, então nada se perde. Antigo → novo: `pf` → `prefs` · `Sv` → `salvar` · `L` → `carregar` · `SRV` → `servidor` · `H` → `cabecalhosApp` · `TEXP` → `tokenExpiraEm` · `ck`/`ik`/`cidx` → `chaveChat`/`chaveIndiceChats`/`indiceChats` · `cr` → `donoDosChats` · `versaoCurta` → `versaoCurta` · `pq`/`pbody` → `consultaProvedor`/`corpoProvedor` · `hdr`/`rSet`/`rFiles`/`rChat` → `desenhaCabecalho`/`desenhaAjustes`/`desenhaArquivos`/`desenhaChat` · `tab` → `abreAba` · `estado.CH`/`CB`/`CS`/`CI`/`TEL` → `estado.cards`/`blocosCodigo`/`statusCards`/`listaChats`/`telemetria` · `aiTh`/`aiT0`/`aiT1`/`aiR` → `pensamentoIa`/`inicioTentativa`/`primeiroTextoEm`/`ultimoSinalRaciocinio` · `PA`/`psig` → `patchesPreparados`/`assinaturaPatch` · `curA` → `ultimaRespostaIa` · `aMsg` → `mensagemIa` · `ai` → `pedeIa` · `md`/`txt` → `markdownParaHtml`/`textoParaHtml` · `setSt` → `mostraStatusCard` · `apply` → `commitDoCard` · `histOf` → `historicoParaIa` · `rPrev`/`rPlan`/`rCmds`/`rChats` → `desenhaAnexos`/`desenhaBotaoTamanho`/`desenhaComandos`/`desenhaListaChats` · `FMT`/`AUTHN` → `FORMATOS_IA`/`AUTENTICACOES_IA` · imagens `g*` → `geraImagem`, `cardImagem`, `guardaImagem`… Textos longos (prompts e HTML dos cards) ficam em partes: `[…].join('')` para prosa e `juntaHtml(…)` entre pedaços de HTML; os cards de arquivo, projeto, repositório e PR do 🔁 montam os botões em variáveis com nome. O código é formatado com Prettier (`.prettierrc.json`, linhas de até 100 caracteres; só os textos longos, como prompts e HTML, passam disso). `embeddedLanguageFormatting: off`: o Prettier não mexe no conteúdo dos `html`...`` (ele reformataria como HTML, quebrando linhas e mudando espaços entre as tags).
- **HTML seguro (`html`...``):** todo HTML do app é montado com a tag `html` do base.js, que escapa cada `${valor}` (inclusive `'` e `"`). Entram sem escapar só o resultado de outro `html`...``, listas (`${itens.map(i => html`<li>${i}</li>`)}`), `juntaHtml(a, b, c)` (junta pedaços no lugar de `a + b + c`) e `bruto(texto)` (HTML que o app já montou e escapou por outro caminho, como o Markdown; use pouco e comente). O resultado é um objeto `HtmlSeguro` que se comporta como texto (vai direto no `innerHTML`); somar com `+` ou usar `.join('')` devolve texto comum, que outro `html`...`` escaparia de novo (aparece o código na tela, nunca abre brecha). `mostraStatusCard` também escapa o que não vier de `html`...``. `null`/`undefined` viram nada; `true`/`false` viram texto (bom para `aria-checked="${on}"`). O teste *HTML só com html``* (`tests/literais.mjs` lê os textos de cada arquivo) falha se aparecer HTML montado à mão ou `esc()` fora do base.js e do markdown.js; os poucos casos de propósito (páginas que viram arquivo, moldura da prévia e do diff, textos para a IA) estão contados em `HTML_A_MAO`.

## Estrutura do repositório

```
index.html                  estrutura da tela (HTML) e lista de scripts
css/style.css               todo o visual (CSS)
js/base.js                  HTML seguro (esc, html``, juntaHtml, bruto), objeto estado (estado compartilhado) e ganchos (a tela se pendura para a base chamar), estado inicial (inclui Chat livre: free, FREE, donoDosChats()), registro de erros (ERRS, logErr), sha de arquivo do GitHub (ghSha), limite de contexto por modelo (ctxTok, ctxLim, ctxLista, ctxBusca), funções auxiliares, histórico leve, registro do service worker (PWA do próprio app), proxy (gh, `cabecalhosApp()` com o cabeçalho `X-Requested-With`), config (`loadCfg`), leitura do PROJETO.md (loadProjeto), base das IAs personalizadas (mergeCustom, syncCustom, corpoProvedor, consultaProvedor; levam formato `f` e autenticação `a`), registro do painel de teste das IAs (telemetria, telAdd, telMark, telErr, telSum)
js/dialogos.js              janelas próprias no lugar de confirm/prompt/alert (janela, pergunta, pedeTexto, escolhe, avisa); todas devolvem Promise
js/avisos-sensiveis.js       aviso de arquivos sensíveis (SENS, sensivel, sensiveis, avisoSens, avisoTxt)
js/sheet.js                 janela de escolha (sheet, closeSh)
js/tamanhos.js              tamanho dos apps que a IA cria (TAMS, tamAtual, tamTxt; botão 📐)
js/pensamento.js            nível de pensamento das IAs (NIVEIS_PENSAMENTO, pensamentoAtual, aplicaPensamento, sequenciaDescida); módulo puro, sem rede
js/senha.js                 login por cookie: janela de senha (askPw), doLogin, loginFlow (migra a senha antiga do localStorage), logout
js/repos-menu.js            Chat livre e menu de repositórios (setFree, openRepos)
js/entrega-projeto.js       site publicado (siteUrl, siteLink), card de projeto novo (projCard, HOLD), applyProject
js/pagina-inicial.js        página inicial (genHome), GitHub Pages (enablePages, statusPages, siteSheet)
js/branches.js              novo repositório e branches (newRepo, openBranches, delBranches)
js/modelos-ia.js            escolha e teste de provedor/modelo (menu do topo, pickModel com separa/etiquetas/custo, testModel, testAll; tempo da resposta em prefs.ms e ⚡ rápidos)
js/central-ia.js             seleção inteligente de reservas por sucesso, latência, testes e contexto (candidatosReserva); módulo puro, sem rede
js/apis-descoberta.js        instruções da Central de APIs (API_DESC_TXT) e validação do contrato de proposta (parseApiProposal); módulo puro, sem rede
js/cabecalho-abas.js        cabeçalho (desenhaCabecalho), abas (abreAba), botões Tamanho e Pensamento (desenhaBotaoTamanho/escolherTamanho, desenhaBotaoPensamento/escolherPensamento)
js/lista-arquivos.js        lista de arquivos da aba Arquivos (desenhaArquivos)
js/continuar-desfazer.js    continuar resposta (cont), desfazer commit recente (undoCommit)
js/historico.js             histórico da branch (openHistory), comparação com o diff existente e restauração por novo commit (restaurarCommit)
js/previa.js                prévia isolada e execução escondida (previewDoc, pvLoad, showPreview, hiddenRun, webBlocks, testFiles, checkSet); previaCompleta/arquivoParaPrevia/htmlQueUsa/refsDe: o botão 👁 dos cards (também em cards só de .css/.js) acha o HTML que usa os arquivos e junta os .css/.js que faltam (chat aberto, depois branch, com os patch: seguintes)
js/diff.js                  ver mudanças (diffLines, diffHtml, showDiff)
js/previa-eventos.js        botões e eventos da prévia (preview, cprev, mensagens do iframe, pvfix); 🧾 console da prévia (desenhaConsole, estado.pvLog); ⛶ tela cheia da prévia (#pvfs: requestFullscreen no #pvw; #pvsair e "Fechar prévia" saem; o iframe tem allow="fullscreen" para o app gerado usar a tela cheia dele)
js/pull-requests.js         Pull Requests (previewPR, mergePR, closePR, prMenu, openPRs)
js/github-actions.js        GitHub Actions (WFTXT com os passos de verificação e de testes, actRun, actReport, actFix, actBtns, wfMake)
js/anexos.js                anexos: imagens para a IA e upload de arquivos (pickFile, shrink, addImgs, uploadFile)
js/imagens.js               gerar imagem: Gemini ou Cloudflare (geradorImagem, geradorTxt, escolheGerador, geraImagem, cardImagem, baixaImagem, salvaImagemNoRepo, IndexedDB: guardaImagem/carregaImagem/pegaImagem)
js/arquivos.js              renomear e apagar arquivos (commitTree, fileMenu, renameFile, removeFiles)
js/painel-apis.js           aba Ajustes (desenhaAjustes, grupos que abrem, ABERTOS), painel de teste das IAs (telHtml, telSeg, TELERR), últimos erros e espaço usado (errsHtml) e 🔄 Atualizar o app (appReload)
js/ias-personalizadas.js    IAs personalizadas (FORMATOS_IA, AUTENTICACOES_IA, fixAddr, adicionaIaPersonalizada/addAI2/addAI3, removeIaPersonalizada) e cliques da aba Ajustes
js/chamada-ia.js            chamada à IA (pedeIaMedindo = medição/telemetria, pedeIaNaRede = rede, pedeIa = descida de nível de pensamento em resposta vazia + troca de provedor; aiAbort e stopReq servem ao botão ⏹)
js/markdown.js              Markdown (formataTrecho, textoParaHtml, markdownParaHtml), card somente de leitura para propostas de API (apiProposalCard), bloco de código comum recolhido (blocoCodigo, alternaBloco, nomeDoBloco) e scrollEnd
js/chat-render.js           textos de boas-vindas (WELCOME, WELCOME_FREE, FREESYS) e desenho do chat (msgHtml, desenhaChat)
js/prompts.js               instruções enviadas à IA (inclui API_DESC_TXT no Modo Código), buildSys e cutWarn
js/motores-jogos.js       registro dos adaptadores de jogos e seleção de motor no Chat livre
js/chat-envio.js            resposta ao vivo (paintLive, onLive), send, troca de chat (swChat), botão ⏹ (setStop, stopAi) e 📋/✏️ das mensagens (copiaMensagem, editaMensagem)
js/armazem-chats.js         mensagens dos chats no IndexedDB (cacheChats em memória; carregarChats, chatInicial, chatLer, chatGravar, chatApagar, saveChat, chatChaves, chatEsperando; migra do localStorage; BroadcastChannel entre abas)
js/chats-lista.js           aba Chats: vários chats por repositório (desenhaListaChats, useChat, newChat, chatMenu) e 🔍 busca nas mensagens (buscaNoChat)
js/ate-tarefas.js           🔁 Até terminar, parte 1: limites (ATEMAX, CORTEMAX, PEDMAX), texto para a IA (ATETXT), fim da tarefa (FIMRE) e lista de tarefas (parseTarefas, tarefasCard, tarefasTxt)
js/ate-entregas.js          🔁 Até terminar, parte 2: o que a IA entregou (entregas, resolver, norm), raiz de repositórios de vários apps (RAIZAPP, raizRecusada), commit na branch de trabalho (slug, commitar) e verificação (verificar)
js/ate-terminar.js          🔁 Até terminar, o ciclo: ateOn, ateLoop, finalizar, cleanPr, ateBtns, rAte, ateToggle (reexporta o que vem das partes 1 e 2)
js/missao-plano.js          contrato puro, prompt e validação do plano de missão (parseMissao, missaoExecTxt)
js/missao.js               chip 🎯, cartão de plano, estado de aprovação/cancelamento (missaoToggle, missaoCard)
js/comandos.js              ⚡ comandos seus (cmds, expande, desenhaComandos, usar, novo, menu)
js/resumo-auto.js           🧠 resumo automático de conversa longa (resumoAuto, resumoTxt, resLer, resApagar)
js/leitura-auto.js          leitura automática de arquivos e busca no código (lerTxt, parseLer, lerCard, lerFetch, parseBuscar, buscaCodigo, buscarCard, lerLoop, packAuto, mensagemIa)
js/autoverificacao.js       autoverificação (checkLoop, CHKMAX, chkOn)
js/resumo-chat.js           resumo do chat para o PROJETO.md, pedido pelo ⋯ do chat (userMsgs, resumirChat)
js/cards-repo-projeto.js    card da memória do projeto (memCard) e criar repositório pela IA (repoCard, mkRepo, openRepo)
js/patch.js                 alterações em trechos (parsePatch, findFuzzy, applyPairs, patchCard)
js/patch-diagnostico.js     patch que não bate: diagnóstico e novo pedido (diagPatch, pairStat, anchorOf, motivoTxt, winRanges, fixMsg, failHtml, preparePatch)
js/backup.js                backup dos chats (cleanMsgs preserva estados de missão) e exportar/limpar o painel de teste das IAs (telExport, telClear)
js/editor-manual.js         editar arquivo na mão
js/pwa-apps.js              app instalável (PWA) dos apps gerados
js/aviso-contexto.js        aviso de tamanho do contexto (ctxInfo)
js/commit-pr.js             commit/PR (commitDoCard)
js/cliques.js               tratamento dos cliques data-a de todo o app
js/skills.js                📚 skills: manuais em .pocketcode/skills/ que a IA lê quando precisa (skillsDaArvore, cabecalhoSkill, listaSkills, skillsTxt, abreSkills)
js/minhas-skills.js         📚 minhas skills (repositório central minhas-skills, todos os modos): lista, fixadas, prompt, bloco skill e skill-nova (carregaCentral, centralTxt, lerSkills, salvaSkill, criaRepoSkills)
js/skills-tela.js           📚 telas das minhas skills: botão 📚 Skill, etiquetas das fixadas, card de salvar e Ajustes (escolheSkill, desenhaFixas, salvaDoCard, abreTodasSkills)
js/skills-iniciais.js       📚 skills que entram no minhas-skills quando o app cria o repositório (SKILLS_INICIAIS)
js/voz.js                   🎤 ditado por voz na caixa de mensagem (juntaDitado, ditar)
js/compartilhar.js          compartilhar para o PocketCode: texto que chega pelo share_target do manifesto (textoCompartilhado)
js/modos.js                 modos do app (🧑‍💻 Código, 💬 Chat livre, 🎬 Vídeo, 🎨 Mídia, 🎞️ Cinematic, 🗂️ Repositórios): botão do cabeçalho, body[data-modo] e o menu de baixo de cada modo (trocaModo, abreModos)
js/repositorios.js          modo Repositórios: lista com busca, criar de ZIP (prévia, progresso, retomar/apagar/manter em caso de falha), novo vazio e excluir com confirmação digitada (protegidos sem botão)
js/zip-importacao.js        parser ZIP próprio sem biblioteca (diretório central, store/deflate, ZIP64) e plano de importação com limpezas, limites e trava anti zip-bomba; módulo puro, testado no Node
js/repos-protegidos.js      os 6 repositórios que não podem ser excluídos pelo app (cópia no proxy, com teste de igualdade das listas)
js/video.js                 🎬 telas do modo Vídeo: pedido → dados e roteiro → gerando → pronto; abas Vídeos, Fontes e Ajustes do vídeo (estado no localStorage 'vid')
js/video-ia.js              🎬 a IA do Vídeo: plano de buscas, /api/dados, roteiro, correção e a conferência (checaPedido, valorNaFonte, compacta)
js/video-github.js          🎬 o GitHub do Vídeo e da Mídia: pastas videos/ audios/ imagens/ do meus-videos (pastaDoItem, enviaArquivos), dispara video.yml/voz.yml, acompanha, acha o Release, lê o storyboard (storyboardDoRelease), apaga (apagaItem, apagaStoryboard, apagaCaminhos) e salva imagens
js/video-regras.js          🎬 regras do pedido (validaPedido, numerosDoTexto, bateComTabela, calcula sem eval): CÓPIA de meus-videos/scripts/regras.mjs
js/video-sons.js            🔊 sons de ambiente do Freesound para as cenas (buscaSons, baixaSom, poeSons)
js/video-sons-ranking.js    🔊 ranking sem ouvir das candidatas a ambiente (pontuaSom, penalidadeSom: voz/música/efeito pontual, som curto, repetição; CC0 e duração boa ganham bônus) e a grade manual ordenada (ordenarSons)
js/video-sons-juiz.js       ⚖️ juiz de sons: 1 chamada extra de IA de texto por vídeo (mesmo modelo do roteiro, sem ouvir) julgando as melhores candidatas contra a narração, só quando há dúvida real; falha/demora/resposta inválida = vale o ranking (poeSonsComJuiz)
js/video-fotos.js           🎬 fotos (Brave principal; Wikimedia Commons, Pixabay, NASA fallback) para as cenas (FONTES_FOTO, safeSearchLigado, urlBuscaCommons, fotosDaResposta, buscaFotos por fonte e página, baixaFoto, fontesFotoLiberadas, poeFotos)
js/video-fotos-fallback.js  📷 ranking sem visão das candidatas (pontuaFoto, penalidadeFoto: stock com marca d'água, logo/mapa, tamanho/proporção, repetição; nome próprio pesa mais que palavra genérica) e a busca com fallback (buscaFotoComFallback; parada cedo só com nota alta e sem penalidade)
js/video-fotos-juiz.js      ⚖️ juiz de fotos: 1 chamada extra de IA de texto por vídeo (mesmo modelo do roteiro, sem visão) julgando as melhores candidatas contra a narração, só quando há dúvida real; falha/demora/resposta inválida = vale o ranking
js/video-fontes.js          🎬 fontes de dados liberadas (FONTES, fontesTxt); a lista de domínios também está em functions/_proxy/dados.js
js/midia.js                 🎨 modo Mídia: imagem, narração e galeria
js/gasto.js                 📊 gasto por chat em tokens aproximados (somaGasto, gastoDe, gastoCurto, gastoTxt, apagaGasto)
js/acessibilidade.js       acessibilidade (anunciaLeitorTela: aviso para leitor de tela; janelas que prendem o foco, escondem o fundo com `inert` e fecham com Esc)
js/iniciar.js               início do app (última linha; carregar por último)
functions/api/[[path]].js   proxy seguro (Cloudflare Pages Functions): só confere a sessão e o cabeçalho do app, responde /api/config e encaminha
functions/_proxy/           partes do proxy (não viram rota, porque não exportam onRequest): sessao.js (login, cookie, limite de tentativas, aparelhos), github.js (lista fechada GH_ROTAS, force, branch principal, ghBuscar), ia.js (provedores, formatos, streaming, modelos, imagem), dados.js (/api/dados: fontes públicas do modo Vídeo, FONTES_HOSTS; /api/foto: baixa a foto escolhida, FOTO_HOSTS), fotos.js (/api/fotos: busca no Brave — principal, Safe Search —, no Pixabay e na NASA), sons.js (/api/sons e /api/som: Freesound), resposta.js (J)
tests/app.test.mjs          testes automáticos (node:test): proxy (pickProv, hostOk, buildReq, evText, fullText, ghPermitido, ghCaminho, sessão) e front (parsePatch, findFuzzy, applyPairs, markdownParaHtml, esc, html``, teste-guarda do HTML; carrega todos os scripts na ordem do index.html)
tests/literais.mjs          ajuda do teste-guarda: lista os textos fixos de um arquivo JS (entende templates aninhados, regex e comentários)
.github/workflows/testes.yml  roda a sintaxe (`node --check`), os testes de lógica e os testes no navegador a cada commit; na main, publica no Cloudflare Pages (wrangler) só se todos passarem
tests/navegador/              testes no navegador (Playwright + Chrome com tela de celular): app.e2e.mjs (os testes), servidor.mjs (arquivos com o _headers e /api com o proxy de verdade), github-falso.mjs (GitHub na memória)
tests/navegador/capturas.mjs  gera as capturas do README (docs/img/*.png) com o mesmo servidor de teste
README.md                   apresentação do projeto (visão geral, recursos, arquitetura, configuração)
docs/guia-de-uso.md         guia de uso passo a passo, solução de problemas e como pedir ajuda a uma IA
amostras/                   trechos de 13 s de cada trilha (gerados pelo musica.py do meus-videos) para o ▶ Testar com a voz
GUIA-COMPLETO.md            instalação, configuração, segurança e limitações
_headers                    cabeçalhos do Cloudflare Pages (segurança, Content-Security-Policy só na página principal; sw.js e manifesto sem cache)
previa-quadro.html  previa-quadro.js   quadro em branco que recebe o app gerado pela IA por postMessage (pvLoad); sem CSP de propósito e com `sandbox` forçado no `_headers`
manifest.webmanifest        manifesto do PWA do próprio app (nome, cores, ícones)
sw.js                       service worker do próprio app (rede primeiro, cópia só offline; `previa-quadro.html?<n>` é guardado sem o parâmetro; versão do cache `pocketcode-v2`)
icon-192.png  icon-512.png  icon-maskable-512.png   ícones PNG do app instalado
LICENSE  .gitignore         licença e arquivos ignorados pelo Git
ARQUITETURA.md              arquitetura: componentes, fluxos, módulos, dados, segurança e qualidade (aponta para a pasta docs/)
docs/                       documentação técnica por tema: agente, telas, código, proxy, guia para continuar
CHANGELOG.md                o que mudou em cada versão (a versão aparece em Ajustes)
jsconfig.json  tipos/       checagem de tipos do TypeScript sobre o JavaScript (ver Convenções acima)
.prettierrc.json            formatação do código (Prettier)
```

**Como os arquivos se encaixam:** o `index.html` carrega `css/style.css` e depois os arquivos da pasta `js/`, todos como módulos (`<script type="module">`), na ordem em que aparecem no `index.html` (base → armazem-chats → dialogos → … → cliques → acessibilidade → iniciar). Cada arquivo importa o que usa (veja **Módulos**, abaixo); nada é compartilhado por variável global. Módulos rodam na ordem das tags, então o código solto (fora de funções) de um arquivo não deve usar, ao carregar, algo de um arquivo que vem depois. O `js/iniciar.js` desenha as telas (`desenhaCabecalho`, `desenhaArquivos`, `desenhaAjustes`, `desenhaChat`), chama `loadCfg()` e carrega os chats do IndexedDB; por isso tem de ser sempre o ÚLTIMO script. Arquivo JS novo precisa de `<script type="module" src>` no `index.html`, antes do `iniciar.js`.

## Módulos

Todos os arquivos de `js/` são **módulos** (`import`/`export`): cada um diz de onde vem tudo o que usa, e nada do app fica no objeto global (`window`). A passagem foi feita em 5 grupos (base, GitHub, IA, telas, limpeza), com os `import` gerados por análise de escopo (`eslint-scope`, usado só durante a conversão; o projeto continua sem dependências).

Regras:
- **Arquivo novo é módulo:** no `index.html`, `<script type="module" src="js/novo.js">` (antes do `iniciar.js`, que liga o app e é o último). No topo, `import{...}from'./outro.js'` de tudo o que ele usa; no fim, `export{...}` do que ele oferece.
- **Estado compartilhado** (o que vários arquivos leem **e trocam**) fica no objeto `estado` do base.js: `import{estado}from'./base.js'` e use `estado.repo`, `estado.chat=[]`, `estado.busy=true`... São: `repo`, `branch`, `free`, `listaChats`, `chatKey`, `chat`, `ctx`, `tree`, `cards`, `blocosCodigo`, `statusCards`, `busy`, `stopReq`, `live`, `telemetria`, `askedPw`, `imgs`, `pvErrs`, `pvFiles`, `pvPR` (o comentário de `estado` no base.js diz o que é cada um). Variável que só o próprio arquivo troca (ex.: `prefs`, `servidor`, `ERRS`, `CHATLS`, `chatPronto`) é exportada com `let` e os outros fazem `import` (só leitura: o `import` sempre mostra o valor atual).
- **Ganchos** (`ganchos`, base.js): a base precisa chamar 4 funções da tela (`desenhaCabecalho`, `desenhaArquivos`, `desenhaAjustes`, `loginFlow`), mas não pode importá-las, porque a tela usa a base ao carregar (seria um ciclo). Também `cabecalhoModo` e `abaAberta` (modos.js: cabeçalho e abas do Vídeo e da Mídia). Cada tela se pendura no gancho ao carregar (`ganchos.desenhaAjustes=desenhaAjustes` no fim do painel-apis.js) e a base chama `ganchos.desenhaAjustes()`. Regra geral: **a base nunca importa de outro arquivo**.
- **Módulo é sempre "modo estrito":** gravar numa variável que não existe é erro (num script comum criaria uma global sem avisar).
- **Ciclos de import** (A importa B e B importa A) funcionam desde que nenhum dos dois **use** algo do outro ao carregar (só dentro de funções). Usar ao carregar dá erro, e os testes pegam: veja o teste "front: todos os scripts... carregam".
- **Testes:** `carregarApp` carrega os módulos de verdade (`vm.SourceTextModule`; `import` de nome que não existe falha). As expressões dos testes (`run`/`vmApp`) rodam dentro de `with(__app)`, um objeto só dos testes que junta tudo o que os módulos exportam e o `estado` (por isso dá para escrever `repo="a/b"` ou `parsePatch(...)` no teste). Os módulos não enxergam o `__app`: um `import` esquecido continua dando erro. Testes de fluxo simulam só as fronteiras: a rede (`redeFalsa`, `arquivosNoGitHub`), as janelas (`janelasAuto`), o download (`URL.createObjectURL`), o seletor de arquivo (`<input type=file>`) e o que é desenhado no chat (`__telas`). Variável que só o módulo troca não pode ser trocada pelo teste (dá erro): mude por propriedade (ex.: `Object.assign(servidor,{...})`).

---
[← Índice da documentação técnica](README.md)
