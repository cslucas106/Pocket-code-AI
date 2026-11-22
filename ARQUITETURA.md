# PocketCode API: arquitetura e guia técnico

Como o PocketCode funciona por dentro: recursos em detalhe, estrutura do código, rotas do proxy e orientações para quem for continuar o projeto. Para instalar e configurar, veja o [README.md](README.md).

## Funcionalidades

### Agente (chat)
- **Resposta em tempo real (streaming).** Os botões dos cards (commit, PR, prévia, criar repositório, preparar patch) só aparecem quando a IA termina; antes disso o card mostra "⏳ Recebendo…" (`HOLD` no app2; `md()` recebe `hold`). Commit, PR e preparar patch também ficam bloqueados enquanto a IA responde (exceto o editor manual). Os testes de modelo recebem a resposta inteira de uma vez.
- **▶ Continuar resposta**: se a IA parar no meio (limite de tamanho ou queda de conexão), o texto recebido é guardado e o botão pede que ela continue de onde parou. O texto novo é colado na própria resposta em tempo real, atualizando só aquela mensagem (`cont()` no app3, `msgHtml()` no app5, flag `contLive` esconde o "pensando…"). A linha ```` ```html ```` repetida pela IA é removida (`contFix`) para o bloco continuar um só. Se a conexão cair de novo, o que chegou fica e o botão volta.
- **Histórico por repositório**: 20 mensagens vão ao modelo e 60 ficam salvas por chat. **Histórico leve** (`lite`/`histOf`, app1): só a última resposta da IA vai inteira; nas anteriores, blocos de código com mais de 8 linhas viram `[trecho de código antigo omitido pelo app: …]`. A tela e o que está salvo não mudam. **Aviso de salvamento**: `Sv` devolve `false` e avisa se o navegador estiver cheio; `saveChat()` tenta salvar completo, depois com código antigo resumido (mantém as 4 últimas mensagens inteiras), depois só as últimas 20. A troca de repositório/chat fica bloqueada enquanto a IA responde; **Limpar** apaga só o chat aberto.
- **Chats** (aba ao lado de Agente): cada repositório pode ter vários chats. Dá para criar, abrir e, pelo **⋯**, renomear ou apagar. Chat novo recebe o nome padrão "Chat 2", "Chat 3"… e ganha o nome do primeiro pedido enviado (chats renomeados não mudam). O histórico antigo vira o **Chat 1**; sempre existe pelo menos um chat. Os arquivos marcados no contexto são os mesmos em todos os chats do repositório.
- **Atalhos**: revisar bugs, refatorar arquivo, criar feature, explicar código.
- **🧭 Planejar antes** (ao lado dos atalhos, desligado por padrão, preferência salva no aparelho): a IA descreve em poucas linhas o que vai fazer, sem código, e aparecem **✅ OK, pode gerar o código** e **✏️ Quero ajustar o plano**. Digitar "ok" ou "pode" logo depois do plano também aprova. Vale só para mensagens digitadas (não para **Pedir à IA para corrigir** nem **Continuar resposta**).
- **📁 Criar repositório pelo chat**: peça "crie um repositório chamado tal" e a IA responde com um card; você escolhe **Criar público (permite GitHub Pages)** ou **Criar privado**, o app cria o repositório com README e aparece **Abrir este repositório**. Exige token com permissão de criar repositórios (veja *Token do GitHub* no README.md). A IA é instruída a não entregar arquivos na mesma resposta (iriam para o repositório atual). Essa instrução (`REPOTXT`, app5; `buildSys(plan,texto)`) só é enviada quando a mensagem tem a palavra "repositório" ou "repo".
- **📝 Memória do projeto (`PROJETO.md`)**: arquivo opcional na raiz da branch ativa, com o resumo do projeto (objetivo, estrutura, decisões, pendências). A cada mensagem, `buildSys` (app5) chama `loadProjeto()` (app1), que lê o arquivo com `readFile`; se não existir (a lista de arquivos `tree` não o tem, ou o GitHub responde 404) devolve `null` e o app funciona normalmente. O texto entra no prompt do sistema por `projTxt(pj)` (app5), cortado em `PJMAX` = 8.000 caracteres, com aviso à IA quando é cortado e marcado como informação de contexto (não como ordens). Não entra no Chat livre. A IA propõe criar/atualizar o arquivo com um bloco ```` ```projeto ```` (arquivo completo, sem caminho); o `md()` o transforma no card `memCard` (**🔍 Ver mudanças** e **Abrir Pull Request**, sem commit direto), que reaproveita `showDiff` e `apply(k,'pr')`; depois do merge, `loadTree` atualiza a lista e a próxima mensagem já lê a versão nova. O limite de 8.000 caracteres vale para o texto enviado, não para o arquivo.
- **🔎 A IA escolhe os arquivos que lê (bloco `ler`)**: se o repositório está carregado (`tree`) e a *Leitura automática de arquivos* está ligada (`pf.ler`, padrão ligado; `lerOn()`), `buildSys` acrescenta `lerTxt()` ao prompt: instruções (`LERTXT`) e a lista de caminhos (`fileList()`: sem `NOISE`, binários `BINEXT` nem arquivos acima de `LERBIG` = 500 KB; até 20.000 caracteres no Gemini e 4.000 nos demais, e a IA pode pedir uma pasta terminando em `/` para listá-la). A IA responde com um bloco ```` ```ler ```` (um caminho por linha). Depois de cada resposta, `send` chama `lerLoop` (app5): `parseLer` extrai os caminhos (ignora a resposta se ela já traz `file:`, `patch:`, `repo:` ou `projeto`), `lerFetch` busca no GitHub só o que existe na lista, é texto e cabe no orçamento da rodada (mesmo limite por arquivo do contexto: 120.000/40.000 caracteres somados; até `LERN` = 4 arquivos; pula os já em contexto ou já enviados), o resultado entra como mensagem `auto` do usuário (a tela mostra só `show`, "📂 App enviou à IA…") e a IA é chamada de novo. **Limite: `LERMAX` = 3 rodadas**; na última o app avisa a IA para responder com o que tem, e se ela ainda pedir aparece o aviso de limite. O bloco `ler` vira o card `lerCard` (só lista, sem botões). Ao fim, `packAuto` troca o conteúdo lido por uma nota com os nomes (nada pesado no `localStorage` nem no contexto). O conteúdo lido é marcado para a IA como dado, não como ordem. Funciona com e sem plano (**🧭 Planejar antes**).
- **⏹ Parar**: enquanto `send` trabalha, o botão de enviar (`#snd`) vira ⏹ (`setStop`, app5). `stopAi` liga `stopReq` e cancela o pedido em andamento (`aiAbort`, app4); `aiOne` lança "Parado por você." (`stopped`), o texto que já chegou é guardado com **▶ Continuar resposta** e `lerLoop` não segue. `stopReq` volta a `false` ao fim de `send`.
- **🩹 Alterações em trechos (patch)**: para mudar um arquivo já marcado no contexto, a IA manda só os trechos a trocar. O card mostra o que sai (vermelho) e o que entra (verde); **🔧 Preparar alteração** busca o arquivo na branch ativa, aplica a troca e libera **Ver prévia**, **Ver mudanças**, **Commit** e **PR**. Cada trecho precisa existir uma única vez no arquivo; pequenas diferenças de recuo são toleradas (`applyPairs`/`findFuzzy`). Aceita qualquer rótulo depois de `<<<<<<<` (BUSCAR, SEARCH…; `parsePatch`). Se não bater, aparece **🔁 Pedir os trechos de novo** (`fixMsg`, `PFIX`, botão `data-pa="again"`): o app manda à IA o motivo e pede só os blocos corrigidos; se a primeira linha do trecho existe uma única vez no arquivo, vão junto ~12 linhas reais de perto dela, e se o arquivo passa do limite de contexto a IA é avisada. Se nenhuma alteração for reconhecida, o card mostra as 10 primeiras linhas do que veio. Economiza a cota de resposta; os arquivos marcados continuam sendo enviados inteiros. Arquivos novos, fora do contexto ou muito alterados vêm completos.
- **Anexo (clipe)**: **Imagem para a IA ver** (até 4 por mensagem, reduzidas a 1280 px; modelos com visão, como o Gemini), **Arquivos do repositório** (abre a aba Arquivos) e **Enviar arquivo para o repositório** (até 10 MB, commit na branch ativa).
- **Cards de arquivo** com prévia do código: **Fazer Commit na Branch**; **Criar Branch + Abrir PR** (branch `ai/...`); **Enviar tudo num commit** (projetos com vários arquivos); **🔍 Ver mudanças** (compara com a branch ativa, linha a linha, verde = adicionado, vermelho = removido, "arquivo novo" quando não existe).
- **↩ Desfazer este commit** nos commits diretos (novo commit que volta ao estado anterior; só funciona se não houver commits mais novos). Depois de **Criar Branch + Abrir PR**, o card oferece **Aceitar (merge) e apagar branch** (squash). Blocos de código comuns têm **Copiar**.
- **👁 Ver prévia**: abre o app gerado em tela cheia, isolado, antes de qualquer commit; os dados que o app salvaria ficam só na memória da prévia. Se o JavaScript der erro, uma faixa vermelha mostra a mensagem e **Pedir à IA para corrigir** envia o erro ao chat (na prévia de um PR, o código do PR vai junto).
- **Apps novos**: a IA cria numa pasta própria um `index.html` curto, `style.css`, JavaScript em arquivos pequenos (~300 linhas) carregados por `<script src>` em ordem, e `README.md`. A prévia junta os `.css` e `.js` locais.
- **Ver prévia em blocos de código**: todo bloco HTML (```` ```html ```` ou que comece com `<!DOCTYPE html>`/`<html>`) ganha **👁 Ver prévia**, em qualquer chat, na mesma tela isolada (`showPreview`, app3; `data-a="cprev"`; botão criado em `md()`). Não aparece enquanto a resposta ainda chega.

### Chat livre (sem GitHub)
- Toque no botão do repositório (topo, à esquerda) e escolha **💬 Chat livre (sem GitHub)**, o primeiro item. Funciona sem `GITHUB_TOKEN`. O app lembra o modo ao reabrir. Para sair: toque no topo e escolha **↩ Voltar para dono/repo** ou outro repositório.
- No modo livre o topo mostra **💬 Chat livre** e **sem GitHub**; a aba **Arquivos**, os atalhos e o **🧭 Planejar antes** ficam escondidos. A IA recebe um prompt de assistente comum (`FREESYS`) e não gera cards de commit/PR: um bloco ```` ```file: ```` aparece como código comum com **Copiar**. O clipe vai direto para imagem para a IA ver.
- `FREESYS` pede, para páginas, jogos, animações e cenas 3D, um único arquivo HTML com bibliotecas por CDN (three.js com importmap e versão fixa) e controles por toque, para o **👁 Ver prévia** funcionar.
- Os chats livres têm histórico próprio (vários, com **Chats**, renomear e apagar), separado dos de repositório, e entram no **backup**.

### Gerar imagem
- Botão **🖼️** ao lado do clipe: descreva a imagem (em inglês costuma ficar melhor; se a caixa já tiver texto, ele vem preenchido). Usa o **Cloudflare Workers AI** (`@cf/black-forest-labs/flux-1-schnell`) pela rota `POST /api/image`. Grátis até **10.000 neurons por dia** (zera às 00:00 UTC, 21h em Brasília); passando disso, no plano grátis o Cloudflare só recusa, sem cobrar. Precisa do binding `AI` (veja *Configuração* no README.md); sem ele o app mostra como ligar.
- O card tem **⬇️ Baixar** (pasta Downloads) e **💾 Salvar no repositório** (um commit na branch ativa, padrão `imagens/<descrição>.jpg`, com **↩ Desfazer este commit**). No Chat livre só aparece Baixar.
- A imagem não vai para o histórico de texto: fica na memória (`GI`) e numa cópia no **IndexedDB** (banco `pocketcode-img`; `gput`/`gload`/`gget`, app4), só as **30 mais recentes**. Depois de recarregar, o card mostra "Carregando imagem…"; se já passou das 30 ou o navegador não permitiu o IndexedDB, aparece um aviso e é preciso gerar de novo. O histórico guarda "Gerar imagem: …" (usuário) e a resposta com o campo `gimg`, que a IA enxerga como texto.

### Repositórios e branches
- Listar e escolher repositórios (ou digitar `dono/nome`); **criar novo repositório** (público ou privado, com README); trocar de branch com filtro.
- **🔀 Pull requests abertos** (em *branch*): **ver prévia**, **aceitar (merge)**, **abrir no GitHub**, **fechar sem aceitar**.
- **↩ Desfazer último commit** da branch ativa, com confirmação.
- **🗑 Apagar branch**: a principal e a ativa não aparecem; se a branch tiver PR aberto, o PR é fechado.

### Arquivos
- Lista os arquivos da branch, com busca. Marque os que entram no contexto da IA (até 120.000 caracteres por arquivo no Gemini, 40.000 nos demais).
- **⋯** em cada arquivo: **renomear / mover**, **editar na mão**, **apagar arquivo**, **apagar pasta**. Cada ação cria um commit na branch ativa (recuperável pelo histórico do GitHub).
- **📝 Editar na mão**: editor de texto sem IA, com **🔍 Ver mudanças**, **💾 Commit na branch** e **Branch + PR**; arquivos de texto de até 200 KB.
- **Aviso de tamanho do contexto** (topo da aba): caracteres e tokens aproximados dos arquivos marcados, em verde/amarelo/vermelho (amarelo a partir de ~30 mil tokens no Gemini e ~6 mil nos demais; vermelho a partir de ~100 mil e ~12 mil), com a lista dos que passam do limite. Ao enviar uma mensagem com arquivo acima do limite, o chat também mostra um aviso vermelho com nome e tamanho (`cutFiles`/`cutWarn`, app5). Os arquivos marcados são lidos do GitHub (em paralelo) e enviados de novo a cada mensagem.

### Site (GitHub Pages)
- Botão **Site**: abrir o site na raiz ou em cada pasta, **📋 Gerar página inicial** (`index.html` na raiz com links para as pastas que têm `index.html`, usando o título de cada app), **ativar o GitHub Pages** e ver o status. O Pages grátis exige repositório público.
- Quando um commit direto cria uma pasta de app nova, o card oferece **📋 Adicionar à página inicial**. Se já existir na raiz um `index.html` que não foi gerado pelo PocketCode, o app pergunta antes de substituir. A página também se atualiza ao apagar/mover o `index.html` de um app pela aba Arquivos, e só mexe em página criada pelo PocketCode. Depois de um commit direto, os cards mostram **Abrir site** (atualiza em ~1 minuto).
- **📲 Tornar um app instalável…** (em **Site** e nos cards de app novo): pergunta o **ícone** (**🎨 automático**, a inicial do título sobre fundo colorido; ou **🖼 escolher uma imagem**, cortada em quadrado no centro, 192 e 512 px) e, em um commit, cria na pasta do app `manifest.webmanifest`, `icon-192.png`, `icon-512.png` e `sw.js` **com modo offline**, e acrescenta linhas no `<head>` do `index.html`. Depois de ~1 minuto, abra o app no navegador **com internet uma vez** e use **⋮ → Instalar app** (ou **Adicionar à tela inicial**). O `sw.js` (`PWA_SW`, app6) tenta a internet primeiro e, sem internet, usa a cópia guardada (só pedidos GET). Se o app já tem manifest com o `sw.js` antigo (`PWA_SW_OLD`), o app oferece atualizar só o `sw.js` (`pwaSwKind`); se for diferente dos dois, nada é alterado.
- O próprio PocketCode também é instalável (PWA, tela cheia), mas sem service worker: não guarda cópia antiga.

### IA e modelos
- Provedores fixos: **Gemini**, **Groq**, **OpenRouter**. **Outras IAs**: na aba APIs, **➕ Adicionar outra IA** pede nome, endereço e modelo (qualquer IA no formato OpenAI `/chat/completions`, como DeepSeek, xAI, Together). O app mostra o nome do segredo (`CUSTOM_<NOME>_KEY`) a criar no Cloudflare. Depois a IA aparece como as demais (modelo, teste, troca automática, **usar este**, **ver modelos**, **remover**).
- Troca de provedor e modelo pelo topo. A lista de modelos tem **teste do modelo** ao selecionar e **Testar todos os modelos** (✅ nos que respondem; usa cota; modelos só de imagem/vídeo ficam de fora).
- **🖼️ imagem / 🎬 vídeo**: os modelos que geram mídia aparecem marcados; os que só geram mídia (Imagen, Veo) ficam bloqueados para o chat. **🖼️🎬 Quais IAs geram imagem ou vídeo?** (na lista de modelos e no menu do provedor) varre os provedores configurados sem usar cota. A lista só **identifica**; imagem é gerada pelo botão 🖼️ e **vídeo ainda não existe**.
- **Tempos limite** (`aiOne`, app4): com streaming, o app espera até 120 s pelo primeiro texto e cancela se passarem 45 s sem texto novo; o proxy espera até 125 s pelo primeiro dado e 55 s sem dados depois. Sem streaming (testes), 60 s. O Gemini não envia o "raciocínio" pelo stream, então modelos que pensam demoram para o primeiro texto. Enquanto espera, o "pensando…" mostra os segundos (`aiT0`; contador no app5) e "· a IA está raciocinando" quando o provedor envia esse sinal (`aiR`, não reinicia o limite de 120 s). Se a IA termina sem texto, vira erro ("A IA terminou sem escrever nada…") e tenta uma IA reserva; no teste de modelo (sem streaming) o proxy ainda devolve "(sem resposta)".
- **Troca automática** (`ai`, app4): se o provedor ativo falhar por cota, sobrecarga ou tempo esgotado **antes de chegar texto**, o chat tenta **um** outro provedor configurado e avisa quem respondeu. Se o texto já começou, não troca: o que chegou é guardado e aparece **▶ Continuar resposta**. Pode ser desativada na aba APIs. Mensagens com imagem não trocam.

### Aba APIs
- Status do Cloudflare, do GitHub e de cada IA; **Definir senha do app**; **Testar conexão** do GitHub.
- **🔄 Atualizar o app** (primeira seção; `appReload`, `data-a="reload"`): recarrega a página para pegar a versão nova depois de um deploy (útil no app instalado, sem barra de endereço). Pergunta antes se a IA estiver respondendo. Os chats não se perdem.
- **Leitura automática de arquivos** (`pf.ler`): liga/desliga o envio da lista de arquivos e o ciclo do bloco `ler` (`data-a="lerauto"`, app6). Desligada, a IA só vê os arquivos marcados na aba Arquivos. Recomendado desligar com cota de IA muito curta.
- **Outra IA**: nome, endereço e modelo ficam em `pf.custom` (`localStorage`); a chave fica no Cloudflare. Limpar os dados do navegador exige cadastrar de novo (o segredo continua lá).
- **Validade do token**: se o `GITHUB_TOKEN` tem expiração (fine-grained), o quadro do GitHub mostra data e dias restantes (amarelo com 30 ou menos, vermelho com 14 ou menos) e o app avisa ao abrir com menos de 14 dias. Aparece depois da primeira chamada ao GitHub.
- **Backup dos chats**: **Exportar backup** gera um `.json` (Downloads) com todos os chats (repositórios e Chat livre); **Importar backup** junta com o que existe (mesmo código = substituído). Não inclui senha nem chaves. **Lembrete**: ao abrir o app, se há chat com mensagem sua e o último backup passou de 7 dias (ou nunca houve), pergunta se quer exportar (`bkRemind`, app6, após 4 s; não aparece bloqueado ou com a IA respondendo). **Cancelar** adia 1 dia. Chaves `bkdate`/`bksnooze` no `localStorage`, fora do backup (ele só leva `chat:`/`chats:`).

## Estrutura do repositório

```
index.html                  estrutura da tela (HTML) e lista de scripts
style.css                   todo o visual (CSS)
app1-base.js                estado (inclui Chat livre: free, FREE, cr()), funções auxiliares, histórico leve, PWA do próprio app, proxy (gh), config, leitura do PROJETO.md (loadProjeto), base das IAs personalizadas (mergeCustom, syncCustom, pbody, pq)
app2-repos.js               janelas de escolha, repositórios, branches, Site/Pages, página inicial, modelos de IA (marcas imagem/vídeo, mediaScan), abas, lista de arquivos, HOLD
app3-previa-pr.js           continuar resposta, desfazer commit, prévia, ver mudanças (diff), Pull Requests
app4-anexos-apis-ia.js      anexos, gerar imagem (genImage, gimgCard, gdl, gsave, IndexedDB), renomear/apagar arquivos, aba APIs, IAs personalizadas, chamada à IA (aiOne, ai; aiAbort e stopReq servem ao botão ⏹)
app5-chat.js                Markdown (md), chat (msgHtml, rChat, send), prompts, vários chats, criar repositório pela IA, patch, card da memória do projeto (memCard, projTxt), leitura automática de arquivos (lerTxt, parseLer, lerFetch, lerLoop, packAuto) e botão parar (setStop, stopAi)
app6-extras.js              backup, editar na mão, app instalável (PWA), aviso de contexto, commit/PR (apply), cliques e início do app
functions/api/[[path]].js   proxy seguro (Cloudflare Pages Functions)
README.md                   instalação, configuração, segurança e limitações
ARQUITETURA.md              recursos em detalhe, estrutura do código, rotas do proxy e guia para quem continuar
```

**Como os arquivos se encaixam:** o `index.html` carrega `style.css` e depois os seis `app*.js` na ordem 1 → 6. São scripts comuns (sem módulos) e compartilham as mesmas variáveis e funções. A ordem importa: código solto (fora de funções) roda no instante em que o arquivo carrega, então um arquivo não deve chamar nesse momento algo definido num arquivo posterior. A última linha do `app6-extras.js` (`hdr();rFiles();rSet();rChat();loadCfg();bkRemind();`) liga o app. Arquivo JS novo precisa de `<script src>` no `index.html`, na posição certa.

## Rotas do proxy

| Rota | Função |
|---|---|
| `GET /api/config` | quais chaves existem (`ai`), se o Workers AI está ligado (`image`) e os nomes dos segredos `CUSTOM_*_KEY` (`custom`; só nomes, nunca valores) |
| `/api/github/*` | repassa chamadas à API do GitHub (e a validade do token no cabeçalho `X-Token-Expiry`) |
| `GET /api/models?provider=` | lista modelos em `models` (nomes) e `info` (só imagem/vídeo: `{i, v, c}`, 0 ou 1). No Gemini inclui Imagen e Veo. IA personalizada: `provider=custom&u=<endereço>&k=<nome do segredo>` |
| `POST /api/chat` | envia a conversa à IA. Com `stream: true` devolve eventos `data: {...}`: `{t}` texto, `{r:1}` "raciocinando" (no máx. 1 a cada 3 s, só formato OpenAI), `{done,cut}` no fim, `{error}` se falhar. IA personalizada: `provider: 'custom'` e `custom: {u, k}`. Em streaming, provedores no formato OpenAI recebem `max_tokens: 16384` (`streamChat`), com nova tentativa em 4096 se o modelo recusar; o Gemini não recebe esse limite. Corpo inválido ou sem `messages` devolve 400 |
| `POST /api/image` | gera imagem com o Workers AI. Corpo `{prompt, steps?}` (prompt até 2000 caracteres; `steps` 1 a 8, padrão 4). Devolve `{image, mime}` (base64). Erros em português: binding ausente (400), cota do dia (429), sem capacidade (503) |

Todas exigem autenticação (veja *Segurança* no README.md).

## Guia para quem continuar este projeto (pessoa ou IA)

Esta parte explica como assumir o trabalho de onde o anterior parou. Não depende de dados de ninguém: vale para qualquer pessoa ou IA que receba este repositório.

### Quem usa o app e como responder
- O público inclui **iniciantes** que usam tudo pelo **navegador do celular** (sem computador, sem terminal). Responda em **português do Brasil**, com **passos curtos e numerados**, e explique cada termo técnico na primeira vez (veja o glossário).
- Prefira caminhos que funcionem no celular: botões do app, painel do Cloudflare e site do GitHub no navegador. Evite pedir linha de comando, instalação de programas ou ferramentas de computador.
- Ao entregar código, diga **em qual arquivo** ele entra e **o que o usuário deve tocar/fazer depois** (ex.: "suba o arquivo no GitHub, espere ~1 minuto e toque em 🔄 Atualizar agora na aba APIs").

### Regras de trabalho
0. **Leia primeiro** o `README.md` (o que é e como configurar) e este `ARQUITETURA.md` (como funciona por dentro). Só depois peça o código.
1. **Não reescreva do zero.** Faça mudanças pequenas e pontuais nos arquivos existentes.
2. **Peça e envie só o arquivo que precisa mudar** (gasta menos limite de uso). Use a tabela *Estrutura do repositório* e o *Mapa rápido* deste arquivo para achar o arquivo pelo assunto.
3. O proxy chega por upload como `__path__.js`, porque o envio não aceita colchetes. No repositório o nome correto é `[[path]].js`, dentro de `functions/api/`.
4. **Atualize a documentação na mesma entrega** (este `ARQUITETURA.md` e, se mudar instalação, configuração, segurança ou limitações, o `README.md`) em qualquer mudança relevante (arquivo novo, rota nova do proxy, variável ou binding novo no Cloudflare, função grande nova no app, comportamento que muda).
5. Antes de entregar, confira: (a) a sintaxe de cada JS alterado (`node --check arquivo.js`, se houver Node; no celular, releia o código com atenção a chaves e crases); (b) que nada solto roda antes de seu arquivo carregar (ordem dos scripts); (c) que textos vindos da IA ou do usuário passam por `esc()` antes de entrar em `innerHTML`.
6. Não há console de erros no celular: use a faixa vermelha da **prévia** e os `toast()` do app para diagnosticar.

### Glossário para explicar a iniciantes
- **Repositório (repo)**: pasta de projeto guardada no GitHub. **Branch**: linha de trabalho do repositório (a principal costuma ser `main`). **Commit**: um salvamento com mensagem. **Pull Request (PR)**: pedido para juntar uma branch à principal depois de revisar. **Merge**: a junção em si.
- **Deploy**: publicar a versão nova do site; o Cloudflare faz isso sozinho a cada commit, em ~1 minuto.
- **Secret (segredo)**: valor guardado no Cloudflare que o navegador nunca vê (chaves de API, senha, token). **Binding**: ligação entre o projeto e um recurso do Cloudflare (`LOCK` = KV de limite de senha, `AI` = geração de imagem).
- **Proxy**: o intermediário em `/api/*` que guarda as chaves e fala com GitHub e IAs no lugar do navegador.
- **Streaming**: a resposta da IA aparece aos poucos. **Token (de IA)**: pedaço de texto contado pela IA (~4 caracteres); **contexto**: o que a IA lê a cada mensagem.
- **Patch**: envio só dos trechos que mudam, em vez do arquivo inteiro. **PWA**: site que pode ser instalado na tela inicial. **Service worker (`sw.js`)**: script que permite abrir o site sem internet. **`localStorage`/IndexedDB**: memória do navegador (apagar os dados do navegador apaga isso).
- **Sandbox (prévia isolada)**: área fechada onde o app gerado roda sem acessar o PocketCode.

### Mapa rápido (assunto → onde mexer)
| Assunto | Arquivo e funções |
|---|---|
| Chat livre | `free`, `FREE`, `cr()` (app1); `setFree`, `hdr()` (app2); `buildSys`, `md()` (app5); clipe (app4). Os chats ficam em `chat:_livre`, `chats:_livre`, `chat:_livre#id`. **Use `cr()` (devolve `'_livre'` ou o repositório) em vez de `repo`** em `ck()`, `ik()`, `cidx()`. Chame `exitFree()` sempre que o repositório mudar (já é feito em `openRepos`, `newRepo`, `openRepo`) |
| IAs personalizadas | cada uma entra em `PROV` com chave `c_<id>` e `c:1` (`mergeCustom`, app1). Para chamar o proxy use `pbody(k)` (corpo do `/api/chat`) e `pq(k)` (consulta do `/api/models`), nunca monte `provider` à mão. O proxy resolve em `pickProv` |
| Cards e botões do chat | `md()`, `msgHtml()`, `rChat()` (app5); `projCard`, `HOLD` (app2); `patchCard`, `repoCard` (app5). Mensagem em andamento = `mi==='live'` ou `contLive` + `curA`: os cards ficam sem botões (`hold`) |
| Commit / PR / merge | `apply` (app6), `applyProject` (app2), `mergePR`, `undoCommit` (app3) |
| Memória do projeto (`PROJETO.md`) | `loadProjeto` (app1); `PROJTXT`, `projTxt`, `PJMAX`, `buildSys`, `memCard`, bloco ```` ```projeto ```` em `md()` (app5). O PR sai por `apply(k,'pr')` (app6) |
| Leitura automática de arquivos (bloco `ler`) e botão ⏹ | `LERMAX`, `LERN`, `lerTxt`, `fileList`, `parseLer`, `lerFetch`, `lerLoop`, `packAuto`, `lerCard`, `setStop`, `stopAi` (app5); `aiAbort`, `stopReq` e a mensagem "Parado por você." em `aiOne` (app4); interruptor em `rSet` (app4) e `data-a="lerauto"` (app6) |
| Patch | `parsePatch`, `applyPairs`, `findFuzzy`, `preparePatch`, `fixMsg` (app5) |
| Chamada à IA e troca de provedor | `aiOne`, `ai`, `transient` (app4); `streamChat` (proxy) |
| Imagem gerada | `genImage`, `gimgCard`, `gput/gload/gget` (app4); rota `/api/image` (proxy) |
| Prévia e diff | `previewDoc`, `showPreview`, `diffLines`, `showDiff` (app3) |
| Backup | `exportBackup`, `importBackup`, `bkRemind`, `cleanMsgs` (app6) |
| Configuração só no Cloudflare (não aparece no código) | segredos `APP_PASSWORD`, `GITHUB_TOKEN`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `CUSTOM_*_KEY`, `ALLOWED_EMAIL`; binding KV `LOCK`; binding Workers AI `AI` (no proxy é `env.AI`; não confundir com a constante `AI` do arquivo, que é a tabela de provedores de texto) |
