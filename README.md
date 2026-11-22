# PocketCode API

Agente de código **mobile-first** que roda no navegador do celular. Você descreve o que quer, a IA gera os arquivos e o app os envia ao GitHub com commit direto ou Pull Request. Os projetos criados ficam num repositório seu e podem ser publicados com o GitHub Pages.

As chaves de API ficam como segredos no Cloudflare e nunca chegam ao navegador.

## Como funciona

```
Celular (index.html)  ──►  Cloudflare Pages Functions (/api/*)  ──►  GitHub API
                                                                 └─►  APIs de IA
```

- **Cloudflare Pages** hospeda só o PocketCode: a interface (`index.html`, `style.css` e os arquivos `app1…app6`) e o proxy seguro (`functions/api/[[path]].js`).
- **GitHub** guarda os projetos que a IA cria. O **GitHub Pages** publica esses projetos.

## Funcionalidades

### Agente (chat)
- As respostas aparecem **em tempo real** enquanto a IA escreve (streaming). Os botões dos cards só aparecem quando a IA termina. Se a conexão cair no meio, o texto que já chegou é guardado e aparece o botão **▶ Continuar resposta**. Os testes de modelo recebem a resposta inteira de uma vez, sem streaming. O **▶ Continuar resposta** também escreve em tempo real: o texto novo vai sendo colado na própria resposta (`cont()` no app3, com a flag `contLive` que esconde o "pensando…"); se a conexão cair no meio, o que já chegou fica e o botão volta a aparecer.
- Conversa com a IA em português, com **histórico separado por repositório**: ao trocar de repositório, os chats daquele projeto são carregados (últimas 20 mensagens enviadas ao modelo, 60 salvas no aparelho por chat). **Histórico leve:** só a última resposta da IA vai inteira; nas anteriores, blocos de código com mais de 8 linhas viram uma linha `[trecho de código antigo omitido pelo app: …]` (`lite`/`histOf`, no app1), o que economiza o limite da IA. A tela e o que está salvo não mudam. **Aviso de salvamento:** `Sv` (app1) agora devolve `false` e mostra um aviso se o navegador estiver cheio; `saveChat()` tenta salvar completo, depois com código antigo resumido (mantém as 4 últimas mensagens inteiras), depois só as últimas 20 mensagens. A troca fica bloqueada enquanto a IA está respondendo, e **Limpar** apaga só o chat aberto.
- **Chats** (aba ao lado de Agente): cada repositório pode ter vários chats, por exemplo um para cada app. Na aba você pode **criar um chat novo**, **abrir** um existente e, pelo **⋯**, **renomear** ou **apagar**. Um chat novo (com nome padrão "Chat 2", "Chat 3"…) ganha automaticamente o nome do primeiro pedido que você enviar; chats que você renomeou não mudam. O histórico que já existia vira o **Chat 1**. Sempre existe pelo menos um chat. Os arquivos marcados no contexto são os mesmos em todos os chats do repositório.
- Atalhos prontos: revisar bugs, refatorar arquivo, criar feature e explicar código.
- **🧭 Planejar antes** (botão ao lado dos atalhos, desligado por padrão): com ele ligado, a IA descreve em poucas linhas o que vai fazer, sem gerar código, e aparecem os botões **✅ OK, pode gerar o código** e **✏️ Quero ajustar o plano**. Só depois do OK ela gera os arquivos. Digitar "ok" ou "pode" logo depois do plano também vale como aprovação. Vale só para mensagens digitadas por você (não para **Pedir à IA para corrigir** nem **Continuar resposta**). A preferência fica salva no aparelho.
- **📁 Criar repositório pelo chat**: peça "crie um repositório chamado tal" e a IA responde com um card. Você escolhe **Criar público (permite GitHub Pages)** ou **Criar privado**, o app cria o repositório já com README e aparece **Abrir este repositório**, que troca para ele. Exige um token com permissão de criar repositórios (veja *Token do GitHub*). A IA é instruída a não entregar arquivos na mesma resposta, porque eles iriam para o repositório atual.
- **🩹 Alterações em trechos (patch)**: para mudar um arquivo que já está marcado no contexto, a IA manda só os trechos a trocar, em vez do arquivo inteiro. O card mostra o que sai (vermelho) e o que entra (verde); toque em **🔧 Preparar alteração** e o app busca o arquivo na branch ativa, aplica a troca e libera os botões de sempre (**Ver prévia**, **Ver mudanças**, **Commit** e **PR**). Cada trecho precisa existir uma única vez no arquivo; pequenas diferenças de recuo são toleradas. Se não bater, aparece **🔁 Pedir os trechos de novo** (`fixMsg` e `PFIX`, no app5; o botão usa `data-pa="again"`): o app manda à IA o motivo da falha e pede só os blocos patch corrigidos, sem reescrever o arquivo. Se a primeira linha do trecho que falhou existe uma única vez no arquivo, vai junto o texto real de perto dela (cerca de 12 linhas) para a IA copiar; se o arquivo passa do limite de contexto, a mensagem avisa a IA disso. O antigo botão "Pedir o arquivo completo" (`data-a="patchfix"`) não é mais criado; se o app6 ainda tiver tratador para ele, está sem uso. O app aceita qualquer rótulo depois de `<<<<<<<` (BUSCAR, SEARCH…; `parsePatch`, no app5). Se não reconhecer nenhuma alteração no bloco, o card mostra as primeiras 10 linhas do que a IA mandou, para dar para ver o formato que ela usou. Isso economiza a cota de resposta (o que a IA escreve); os arquivos marcados continuam sendo enviados inteiros. Arquivos novos, fora do contexto ou muito alterados continuam vindo completos.
- Botão de anexo (clipe):
  - **Imagem para a IA ver**: até 4 por mensagem, reduzidas automaticamente para 1280 px. Funciona com modelos que aceitam imagem (Gemini).
  - **Arquivos do repositório**: abre a aba Arquivos.
  - **Enviar arquivo para o repositório**: sobe uma foto, ícone ou outro arquivo do celular (até 10 MB) com commit na branch ativa.
- Quando a IA entrega arquivos, o app mostra **cards** com prévia do código e botões de ação:
  - **Fazer Commit na Branch**: grava o arquivo direto na branch ativa.
  - **Criar Branch + Abrir PR**: cria uma branch `ai/...` e abre um Pull Request para revisão.
  - **Enviar tudo num commit**: para projetos com vários arquivos, envia tudo em um único commit.
  - **🔍 Ver mudanças**: antes de enviar, compara o que a IA entregou com o que já está na branch ativa e mostra, linha a linha, o que foi adicionado (verde) e removido (vermelho), com algumas linhas ao redor. Arquivos que ainda não existem aparecem como "arquivo novo". Fecha com **Fechar prévia**.
- **▶ Continuar resposta**: se a IA parar no meio (limite de tamanho), aparece o botão que pede que ela continue de onde parou e junta o texto na mesma resposta, fechando o arquivo.
- **↩ Desfazer este commit**: nos commits diretos, o card tem o botão que volta ao estado anterior com um novo commit (o histórico é mantido). Só funciona se não houver commits mais novos na branch.
- **👁 Ver prévia**: abre o app gerado dentro do PocketCode, em tela cheia e isolado, antes de qualquer commit. Os dados que o app salvaria ficam só na memória da prévia. Se o JavaScript do app der erro, uma faixa vermelha mostra a mensagem e o botão **Pedir à IA para corrigir** envia o erro ao chat (na prévia de um PR, o código do PR vai junto).
- Depois de **Criar Branch + Abrir PR**, o card mostra **Aceitar (merge) e apagar branch**, que faz o merge (squash) e apaga a branch sem sair do app.
- Blocos de código comuns têm botão **Copiar**.
- A IA tem permissão para criar apps novos em uma pasta própria (com um `index.html` curto, `style.css`, JavaScript dividido em arquivos pequenos de uns 300 linhas carregados por `<script src>` em ordem, e `README.md`; a prévia junta os `.css` e `.js` locais). A instrução do repositório novo (bloco `repo:` e a frase "Não entregue arquivos na mesma resposta") só é enviada à IA quando a sua mensagem tem a palavra "repositório" ou "repo" (`REPOTXT`, no app5; `buildSys(plan,texto)`) ou reescrever arquivos existentes.

### Chat livre (sem GitHub)
- Para conversar com a IA fora de qualquer repositório: toque no botão do repositório (topo, à esquerda) e escolha **💬 Chat livre (sem GitHub)**, o primeiro item do menu. Funciona mesmo sem `GITHUB_TOKEN`.
- No modo livre o topo mostra **💬 Chat livre** e **sem GitHub**. A aba **Arquivos**, os atalhos (revisar bugs etc.) e o **🧭 Planejar antes** ficam escondidos. A IA recebe um prompt de assistente comum e não gera cards de commit/PR: se ela mandar um bloco ```` ```file: ````, ele aparece como código comum com **Copiar**.
- O clipe de anexo vai direto para **imagem para a IA ver** (sem enviar arquivo ao repositório).
- **▶ Continuar resposta**: se a IA reabrir o bloco de código (```` ```html ````) ao continuar uma resposta cortada dentro de um bloco, o app tira essa linha (`cont()`, no app3), para o bloco continuar um só e o **👁 Ver prévia** abrir o código completo.
- **Ver prévia em blocos de código**: todo bloco de código HTML (```` ```html ````, ou um que comece com `<!DOCTYPE html>`/`<html>`) ganha o botão **👁 Ver prévia**, em qualquer chat (inclusive no Chat livre). Abre o HTML na mesma tela de prévia isolada dos apps (`showPreview`, no app3; o clique é tratado por `data-a="cprev"` no app3 e o botão é criado em `md()`, no app5), com a faixa de erro e **Pedir à IA para corrigir**. Serve para three.js, jogos e animações: o prompt do Chat livre (`FREESYS`) pede à IA um único arquivo HTML com bibliotecas por CDN (three.js com importmap e versão fixa) e controles por toque, sem depender de teclado. O botão não aparece enquanto a resposta ainda está chegando.
- Os chats livres têm histórico próprio (e podem ser vários, com **Chats**, renomear e apagar), separado dos chats de cada repositório. Entram no **backup**.
- Para sair: toque no topo de novo e escolha **↩ Voltar para dono/repo** ou outro repositório. O app lembra o modo ao reabrir.

### Gerar imagem
- Botão **🖼️** ao lado do clipe, na caixa de mensagem. Toque, descreva a imagem (em inglês costuma ficar melhor) e a imagem aparece no chat. Se a caixa de mensagem já tiver texto, ele vem preenchido.
- Usa o **Cloudflare Workers AI** (modelo `@cf/black-forest-labs/flux-1-schnell`), pela rota `POST /api/image` do proxy. Grátis até **10.000 neurons por dia** (zera às 00:00 UTC, 21h em Brasília); passando disso, no plano grátis o Cloudflare só recusa, sem cobrar. Precisa do binding **Workers AI** com o nome `AI` (veja *Configuração*). Sem ele, o app mostra como ligar.
- O card da imagem tem **⬇️ Baixar** (vai para Downloads) e **💾 Salvar no repositório** (um commit na branch ativa, por padrão em `imagens/<descrição>.jpg`, com **↩ Desfazer este commit**). No **Chat livre** só aparece Baixar.
- A imagem **não vai para o histórico de texto** (pesaria demais no `localStorage`). Ela fica na memória do app (`GI`) e uma cópia é guardada no **IndexedDB** do navegador (banco `pocketcode-img`, funções `gput`/`gload`/`gget` no app4), só as **30 mais recentes**. Depois de recarregar, o card mostra "Carregando imagem…" e a imagem volta sozinha. Se ela já passou das 30 mais novas (ou o navegador não permitiu o IndexedDB), aparece um aviso e é preciso gerar de novo. As imagens **não entram no backup** dos chats; baixe ou salve no repositório o que quiser guardar de vez.
- No histórico, o pedido vira uma mensagem do usuário ("Gerar imagem: …") e a resposta uma mensagem do assistente com o campo `gimg` (código da imagem), que a IA do chat também enxerga como texto.

### Repositórios e branches
- Listar e escolher repositórios (ou digitar `dono/nome`).
- **Criar novo repositório** (público ou privado) já com README.
- Trocar de branch e filtrar a lista.
- **🔀 Pull requests abertos** (em *branch*): lista os PRs com **ver prévia**, **aceitar (merge)**, **abrir no GitHub** e **fechar sem aceitar**.
- **↩ Desfazer último commit** (em *branch*): desfaz o commit mais recente da branch ativa, com confirmação.
- **Apagar branch**: em *branch → 🗑 Apagar uma branch…*, com confirmação. A branch principal e a branch ativa não aparecem na lista. Se a branch tiver um PR aberto, o PR é fechado.

### Arquivos
- Lista os arquivos da branch, com busca.
- Marque os arquivos que devem entrar no contexto da IA (até 120.000 caracteres por arquivo no Gemini e 40.000 nos demais provedores).
- Botão **⋯** em cada arquivo: **renomear / mover**, **editar na mão**, **apagar arquivo** e **apagar pasta**. Cada ação cria um commit na branch ativa e pode ser desfeita pelo histórico do GitHub.
- **📝 Editar na mão**: abre o arquivo num editor de texto, sem usar a IA, para ajustes pequenos (um texto, uma cor). Tem **🔍 Ver mudanças**, **💾 Commit na branch** e **Branch + PR**. Funciona com arquivos de texto de até 200 KB.
- **Aviso de tamanho do contexto**: no topo da aba, mostra quantos caracteres (e tokens, de forma aproximada) os arquivos marcados somam, em verde, amarelo ou vermelho, e avisa quais passam do limite e serão cortados. Ao enviar uma mensagem com um arquivo marcado acima do limite, o chat também mostra um aviso vermelho com o nome e o tamanho do arquivo (`cutFiles` e `cutWarn`, no app5; `buildSys` preenche a lista). Os arquivos marcados são enviados de novo a cada mensagem. O amarelo começa em cerca de 30 mil tokens no Gemini e 6 mil nos demais provedores; o vermelho, em cerca de 100 mil e 12 mil (valores aproximados).

### Site (GitHub Pages)
- Botão **Site**: abrir o site na raiz ou em cada pasta, **📋 Gerar página inicial** (um `index.html` na raiz que lista como links as pastas que têm `index.html`, usando o título de cada app), **ativar o GitHub Pages** e ver o status.
- Quando um commit direto cria uma pasta de app nova (com `index.html`), o card oferece **📋 Adicionar à página inicial**, que refaz a lista com todos os apps da branch ativa. Se já existir um `index.html` na raiz que não foi gerado pelo PocketCode, o app pergunta antes de substituir. A página também se atualiza sozinha quando você apaga ou move o `index.html` de um app (ou apaga a pasta dele) pela aba Arquivos; nesse caso o app só mexe numa página inicial criada pelo PocketCode e nunca troca um `index.html` de outra origem.
- Depois de um commit direto, os cards mostram o link **Abrir site** (a atualização leva cerca de 1 minuto).
- **📲 Tornar um app instalável…** (em **Site** e nos cards de app novo): primeiro pergunta o **ícone**: **🎨 automático** (a inicial do título sobre um fundo colorido, gerada no celular) ou **🖼 escolher uma imagem** do celular (vira quadrado cortando o centro, em 192 e 512 px). Depois cria na pasta do app o `manifest.webmanifest`, `icon-192.png`, `icon-512.png` e um `sw.js` **com modo offline**, e acrescenta as linhas no `<head>` do `index.html`, tudo em um commit na branch ativa. Depois de cerca de 1 minuto, abra o app no navegador **com internet uma vez** e use **⋮ → Instalar app** (ou **Adicionar à tela inicial**); depois disso ele abre também sem internet. O `sw.js` (constante `PWA_SW`, no app6) tenta a internet primeiro (o app sempre atualiza) e, sem internet, usa a cópia guardada; só guarda pedidos GET. Se o app **já tem manifest** e o `sw.js` dele é a versão antiga (`PWA_SW_OLD`, sem offline), o app oferece **atualizar só o `sw.js`** (`pwaSwKind`); se o `sw.js` for diferente dos dois, nada é alterado.
- O GitHub Pages grátis exige repositório público.

### IA e modelos
- Provedores fixos: **Gemini**, **Groq** e **OpenRouter**. (Mistral e Cerebras foram removidos porque deixaram de ser gratuitos.)
- **Outras IAs (personalizadas)**: na aba APIs, **➕ Adicionar outra IA** pede o nome, o endereço da API e o modelo. Serve para qualquer IA compatível com o formato OpenAI (`/chat/completions`), como DeepSeek, xAI ou Together. O app mostra o nome do segredo que ela precisa no Cloudflare (`CUSTOM_<NOME>_KEY`). Depois de cadastrar, a IA aparece como qualquer outro provedor (modelo, teste, troca automática, **usar este**, **ver modelos**) e tem o link **remover**.
- Troca de provedor e de modelo pelo topo do app.
- Lista de modelos disponíveis em cada provedor, com **teste do modelo** ao selecionar.
- **Testar todos os modelos** marca com ✅ os que respondem (usa cota da API). Modelos que só geram imagem ou vídeo ficam de fora desse teste.
- **🖼️ imagem / 🎬 vídeo**: na lista de modelos, os que geram imagem ou vídeo aparecem marcados. Os que só geram mídia (como Imagen e Veo do Gemini) ficam bloqueados, porque não servem para o chat. O item **🖼️🎬 Quais IAs geram imagem ou vídeo?** (na lista de modelos e no menu do provedor, no topo) varre todos os provedores configurados e mostra tudo numa lista só. Não usa cota. Essa lista só **identifica** quem tem o recurso. A geração de imagem é feita pelo botão **🖼️ Gerar imagem** (veja a seção *Gerar imagem*) e não usa esses provedores; vídeo o PocketCode ainda não gera.
- Tempo limite (`aiOne`, no app4): com a resposta em tempo real, o app espera até 120 s pelo primeiro texto (modelos que "pensam" demoram) e cancela se passarem 45 s sem texto novo depois que a resposta começou. Sem streaming (testes de modelo), o limite é 60 s. Enquanto espera, o "pensando…" mostra os segundos da tentativa atual (`aiT0` no app4; o contador é o `setInterval` do app5) e, se o provedor estiver mandando "raciocínio" (`aiR`), acrescenta "· a IA está raciocinando". Esse sinal não reinicia o limite de 120 s. Se a IA terminar sem escrever nenhum texto, isso vira erro ("A IA terminou sem escrever nada…") e conta como falha temporária, então tenta uma IA reserva; o app não mostra mais "(sem resposta)" no chat.
- **Troca automática de provedor** (`ai`, no app4): se o provedor ativo falhar por cota, sobrecarga ou tempo esgotado **antes de chegar qualquer texto**, o chat tenta **um** outro provedor configurado e avisa quem respondeu. Se o texto já tinha começado a chegar, não troca: o que chegou é guardado e aparece o botão **▶ Continuar resposta** (com o provedor ativo), para não misturar duas IAs nem repetir código. Pode ser desativada na aba APIs. Mensagens com imagem não trocam de provedor.

### Aba APIs
- Status do Cloudflare, do GitHub e de cada provedor de IA.
- **Definir senha do app** e **Testar conexão** do GitHub.
- **🔄 Atualizar o app** (primeira seção da aba): recarrega a página (`appReload`, no app4; o clique é tratado por `data-a="reload"`) para carregar a versão nova depois de um deploy. Serve para o PocketCode instalado pelo Brave, que não tem barra de endereço. Se a IA estiver respondendo, pergunta antes, porque recarregar corta a resposta. Os chats não se perdem (são salvos a cada mensagem). O próprio PocketCode não tem service worker, então não há cópia antiga guardada: o recarregar basta.
- **Outra IA**: cadastro e remoção de IAs personalizadas (veja *IA e modelos*). O nome, o endereço e o modelo ficam salvos no navegador (`pf.custom` no `localStorage`); a chave fica no Cloudflare. Se limpar os dados do Brave, é preciso cadastrar de novo (o segredo no Cloudflare continua lá).
- **Validade do token**: se o `GITHUB_TOKEN` tem data de expiração (tokens fine-grained), o quadro do GitHub mostra a data e quantos dias faltam (amarelo com 30 dias ou menos, vermelho com 14 ou menos) e o app avisa ao abrir quando faltam menos de 14 dias. Aparece depois da primeira chamada ao GitHub (por exemplo, **Testar conexão**). Tokens sem validade não mostram nada.

- **Backup dos chats**: **Exportar backup** gera um arquivo `.json` (pasta Downloads) com todos os chats (de repositórios e do Chat livre) deste aparelho; **Importar backup** lê esse arquivo e junta com o que já existe (chats com o mesmo código são substituídos). O backup não inclui senha nem chaves. Faça um de vez em quando: se você limpar os dados do Brave, os chats somem.
- **Lembrete de backup**: ao abrir o app, se existe algum chat com mensagem sua e o último backup foi há mais de 7 dias (ou nunca foi feito), aparece uma pergunta para exportar agora (`bkRemind`, no app6, depois de 4 s; não aparece se o app está bloqueado ou a IA está respondendo). Responder **Cancelar** adia a pergunta por 1 dia. A data do último backup fica em `localStorage` na chave `bkdate` (gravada por `exportBackup`) e o adiamento em `bksnooze`; nenhuma das duas entra no backup (ele só leva chaves `chat:`/`chats:`).

### PWA
- Pode ser instalado na tela inicial do celular, em modo tela cheia.

## Estrutura do repositório

```
index.html                  só a estrutura da tela (HTML) e a lista de scripts
style.css                   todo o visual (CSS)
app1-base.js                estado (inclui o Chat livre: `free`, `FREE`, `cr()`), funções auxiliares, PWA do próprio app, proxy (gh), config e base das IAs personalizadas (mergeCustom, syncCustom, pbody, pq)
app2-repos.js               janelas de escolha, repositórios, branches, Site/Pages, modelos de IA (inclui marcas de imagem/vídeo e `mediaScan`), abas, lista de arquivos
app3-previa-pr.js           continuar resposta, desfazer commit, prévia, ver mudanças (diff), Pull Requests
app4-anexos-apis-ia.js      anexos, gerar imagem (`genImage`, `gimgCard`, `gdl`, `gsave`, e o armazenamento em IndexedDB: `gput`, `gload`, `gget`), renomear/apagar arquivos, aba APIs (inclui adicionar/remover IA personalizada), chamada à IA
app5-chat.js                Markdown, chat (`rChat` mostra o card de imagem das mensagens com `gimg`; inclui o prompt do Chat livre), vários chats, criar repositório pela IA, alterações em trechos (patch)
app6-extras.js              backup, editar na mão, app instalável (`pwaAsk`, `pwaApp`, `PWA_SW`), aviso de contexto, commit/PR, cliques e início do app
functions/api/[[path]].js   proxy seguro (Cloudflare Pages Functions)
README.md
```

**Como os arquivos se encaixam:** o `index.html` carrega `style.css` e depois os seis `app*.js` na ordem 1 → 6. São scripts comuns (sem módulos), então compartilham as mesmas variáveis e funções. A ordem importa: código solto (fora de funções) roda no instante em que o arquivo carrega, então um arquivo não deve chamar, nesse momento, algo definido num arquivo posterior. A última linha de `app6-extras.js` (`hdr();rFiles();rSet();rChat();loadCfg();`) é o que liga o app. Para mexer numa função, procure o arquivo pelo tema da lista acima. Se criar um arquivo JS novo, acrescente o `<script src>` dele no `index.html`, na posição certa.

## Rotas do proxy

| Rota | Função |
|---|---|
| `GET /api/config` | informa quais chaves estão configuradas (`ai`), se o Workers AI está ligado (`image`) e a lista dos nomes de segredos `CUSTOM_*_KEY` que existem (`custom`; só os nomes, nunca os valores) |
| `/api/github/*` | repassa chamadas à API do GitHub (e a validade do token, no cabeçalho `X-Token-Expiry`) |
| `GET /api/models?provider=` | lista modelos do provedor, em `models` (nomes) e `info` (só os modelos de imagem/vídeo: `{i:imagem, v:vídeo, c:serve para chat}`, 0 ou 1). No Gemini a lista inclui Imagen e Veo. Para IA personalizada: `provider=custom&u=<endereço>&k=<nome do segredo>` |
| `POST /api/chat` | envia a conversa ao provedor de IA; com `stream: true` devolve a resposta em tempo real (eventos `data: {...}`: `{t}` texto, `{r:1}` sinal de que a IA está raciocinando, no máximo 1 a cada 3 s e só em provedores no formato OpenAI, `{done,cut}` no fim, `{error}` se falhar). Para IA personalizada: `provider: 'custom'` e `custom: {u, k}` (endereço e nome do segredo). Em streaming, os provedores no formato OpenAI recebem `max_tokens: 16384` (função `streamChat`; sem isso, alguns como a NVIDIA usam um limite pequeno e cortam a resposta, principalmente modelos que raciocinam). Se o modelo recusar o valor (erro 400 falando de max_tokens), o proxy tenta de novo com 4096. O Gemini não recebe esse limite. |
| `POST /api/image` | gera uma imagem com o Workers AI. Corpo: `{prompt, steps?}` (prompt até 2000 caracteres; `steps` de 1 a 8, padrão 4). Devolve `{image, mime}` (imagem em base64). Erros em português: binding ausente (400), cota do dia (429), sem capacidade (503) |

Todas as rotas exigem autenticação (veja abaixo). Com o KV `LOCK` ligado, depois de 5 senhas erradas seguidas o IP recebe erro `429` por 15 minutos (veja *Segurança*).

## Configuração

### 1. Cloudflare Pages
1. Conecte este repositório em **Workers e Pages**.
2. Framework: nenhum. Build command: vazio. Output directory: `/`.
3. Em **Configurações → Variáveis e segredos**, adicione como **Secret**:

| Variável | Obrigatória | Descrição |
|---|---|---|
| `APP_PASSWORD` | sim* | senha do app |
| `GITHUB_TOKEN` | sim | token do GitHub |
| `GEMINI_API_KEY` | pelo menos uma IA | chave do Google AI Studio |
| `GROQ_API_KEY` | opcional | chave do Groq |
| `OPENROUTER_API_KEY` | opcional | chave do OpenRouter |
| `CUSTOM_<NOME>_KEY` | opcional | chave de uma IA cadastrada em **➕ Adicionar outra IA** (o app diz o nome exato; só vale o formato `CUSTOM_LETRAS_E_NUMEROS_KEY`, tudo maiúsculo) |
| `ALLOWED_EMAIL` | opcional | e-mail liberado via Cloudflare Access |

\* Obrigatória, a menos que você use `ALLOWED_EMAIL` com Cloudflare Access.

4. **(Recomendado) Limite de tentativas de senha.** Crie um KV em *Storage & Databases → KV → Create a namespace* (por exemplo `pocketcode-lock`) e ligue-o ao projeto em *Workers & Pages → seu projeto → Settings → Bindings → Add → KV namespace*, com **Variable name** exatamente `LOCK`. Sem esse KV o app funciona normalmente, só que sem limite de tentativas. O KV existe no plano grátis do Cloudflare.
5. **(Para gerar imagem)** Ligue o Workers AI em *Workers & Pages → seu projeto → Settings → Bindings → Add → Workers AI*, com **Variable name** exatamente `AI`. Sem isso, o botão 🖼️ avisa que a geração não está ligada. O Workers AI tem cota grátis diária (10.000 neurons).
6. Faça um **novo deploy** depois de salvar as variáveis e os bindings.

### 2. Token do GitHub
Permissões de leitura e escrita em: **Contents**, **Pull requests** e **Pages**.

Para **criar repositórios** (pelo botão ou pedindo à IA), acrescente **Repository creation** (escrita). Se o formulário do GitHub não oferecer essa opção, use **Administration** (escrita), que também permite apagar repositórios e mudar configurações; use só se precisar. A opção **Ativar GitHub Pages** do app também pode exigir **Administration**; se der erro, ative em *Settings → Pages* do próprio repositório.

Para criar repositórios, o acesso do token precisa ser **All repositories**: um token limitado a repositórios escolhidos não enxerga os que forem criados depois dele. Se você só trabalha em repositórios que já existem, é mais seguro limitar o token a eles.

### 3. Primeiro uso
1. Abra o app e, na aba **APIs**, toque em **Definir senha do app**.
2. Toque em **Testar conexão** no GitHub.
3. Crie um repositório **público** separado (por exemplo `meus-apps`) para os projetos gerados. Não use este repositório como destino, pois cada commit aqui refaz o deploy do próprio PocketCode.
4. Peça um app no chat e envie pelo card.

## Segurança
- O app fica bloqueado até existir `APP_PASSWORD` ou `ALLOWED_EMAIL`.
- A senha é enviada no cabeçalho `X-App-Password` e comparada no servidor.
- **Limite de tentativas**: com o binding KV `LOCK` ligado, o proxy conta as senhas erradas por IP (chave `fail:<ip>`). Na 5ª senha errada seguida o IP é bloqueado por 15 minutos: qualquer chamada recebe `429`, mesmo com a senha certa. Acertar a senha antes disso zera a contagem. Quem entra por `ALLOWED_EMAIL` (Cloudflare Access) não é contado. Sem o KV, não há limite. O Cloudflare Access não foi usado porque exigia cartão de crédito, por isso a proteção é senha longa + este limite.
- As chaves de API e o token do GitHub ficam só no Cloudflare.
- **IAs personalizadas**: o app envia ao proxy o endereço e o *nome* do segredo. O proxy só aceita endereço `https://` com domínio (nada de IP) e só aceita nomes no formato `CUSTOM_..._KEY`, para que ninguém use o proxy para ler `GITHUB_TOKEN`, `APP_PASSWORD` etc. Mesmo assim, só cadastre endereços de IAs em que você confia, porque a chave é enviada a esse endereço.
- O navegador guarda localmente: a senha do app, o repositório e a branch ativos, se o Chat livre está ligado (`free`), os arquivos selecionados, as preferências de modelo e o histórico dos chats de cada repositório.

## Limitações conhecidas
- Imagens são enviadas só na mensagem em que foram anexadas; o histórico guarda apenas o texto das anteriores. Modelos sem suporte a imagem retornam erro.
- Só arquivos de texto são lidos e enviados à IA.
- Arquivos acima do limite de contexto (120.000 caracteres no Gemini, 40.000 nos demais) são cortados, e a IA é avisada.
- A lista de arquivos mostra até 400 itens por vez (use a busca).
- Os apps instalados abrem sem internet só depois de terem sido abertos online ao menos uma vez (é aí que a cópia é guardada) e só mostram o que já foi guardado: o que depende de internet (APIs, CDN que ainda não foi carregada) não funciona offline. A escolha do ícone vale só na hora de tornar o app instalável; para trocar depois, envie um PNG para a pasta do app e ajuste o `manifest.webmanifest`.
- A identificação de imagem/vídeo usa o que o provedor informa (OpenRouter e Gemini informam bem) e, na falta disso, o nome do modelo (função `media` no proxy). Provedores que não informam nada, como o Groq, só são marcados pelo nome, então pode haver modelo sem marca ou marca errada. Nada disso é confirmado por um teste real de geração.
- A prévia roda numa área isolada (iframe `sandbox` sem `allow-same-origin`): bibliotecas por CDN (https) carregam normalmente, mas o código não acessa o app nem o `localStorage` real. Só código em um único HTML (o botão de bloco comum não junta arquivos separados).
- Imagens geradas: o app guarda só as 30 mais recentes no IndexedDB deste aparelho, e elas não entram no backup; se limpar os dados do Brave, somem. O histórico de texto guarda apenas a descrição. O Flux entende melhor pedidos em inglês. Quando a cota grátis do dia acaba, o app avisa e só volta no dia seguinte (00:00 UTC). Vídeo ainda não existe (não há opção grátis confiável).
- A contagem de tokens do aviso de contexto é uma estimativa (cerca de 4 caracteres por token).
- Cada alteração em trechos é aplicada em um arquivo por vez (não há "enviar tudo num commit" para patches). Se duas respostas alteram o mesmo arquivo, aplique e envie a primeira antes de preparar a segunda.
- A página inicial não se atualiza quando você muda algo direto no GitHub, aceita um PR ou desfaz um commit. Nesses casos, toque em **Site → Gerar página inicial**.
- O limite de tentativas usa KV, que não é atômico: muitas tentativas disparadas exatamente ao mesmo tempo podem passar antes da contagem subir. Se o KV falhar (ou estourar a cota grátis de 1.000 gravações por dia), o proxy deixa passar sem limitar. A senha longa continua sendo a proteção principal.
- Quando o limite bloqueia (erro 429), o app mostra "Muitas senhas erradas seguidas: este aparelho foi bloqueado por 15 minutos…". A mensagem vem de `offMsg` no `app1-base.js`, que usa `SRV.err` (código HTTP guardado em `loadCfg`).

## Para quem continuar este projeto (outra pessoa ou outra IA)

- **Contexto do dono**: é iniciante e usa tudo pelo celular (Android, navegador Brave). Responda em português do Brasil, com passos curtos e simples, explicando os termos técnicos.
- **Não reescreva do zero.** Faça mudanças pequenas e pontuais nos arquivos existentes.
- **Arquivos do projeto**: veja *Estrutura do repositório*. Peça e envie só o arquivo que precisa mudar, para gastar menos limite de uso. Ao enviar o proxy por upload no chat, o arquivo chega como `__path__.js` porque o envio não aceita colchetes; no repositório o nome correto é `[[path]].js`, dentro de `functions/api/`.
- **Regra de manutenção**: em qualquer mudança significativa na estrutura (novo arquivo, nova rota do proxy, nova variável ou binding no Cloudflare, nova função grande no app), atualize este README na mesma entrega.
- **Configurações que ficam só no Cloudflare** (não estão no código): segredos `APP_PASSWORD`, `GITHUB_TOKEN`, as chaves das IAs (`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY` e os `CUSTOM_*_KEY`); binding KV `LOCK`; binding Workers AI `AI` (geração de imagem; no proxy é `env.AI`, não confundir com a constante `AI` do arquivo, que é a tabela de provedores de texto).
- **Chat livre no código**: `free` (salvo em `localStorage` como `free`) liga o modo. Os chats ficam no espaço `_livre` (`chat:_livre`, `chats:_livre`, `chat:_livre#id`). **Quem mexer em chats deve usar `cr()` (devolve `'_livre'` ou o repositório) em vez de `repo`** em `ck()`, `ik()` e `cidx()`. `setFree(on)` (app2) liga/desliga; `exitFree()` deve ser chamado sempre que o repositório mudar (já é, em `openRepos`, `newRepo` e `openRepo`). O que muda no modo livre fica em `hdr()` (app2: textos do topo, aba Arquivos, atalhos, placeholder), `buildSys()` e `md()` (app5: prompt e sem cards) e no clipe (app4).
- **Como as IAs personalizadas se encaixam no código**: cada uma entra em `PROV` com a chave `c_<id>` e `c:1` (em `mergeCustom`), então o resto do app a trata como qualquer provedor. Quem chama o proxy deve usar `pbody(k)` (corpo do `/api/chat`) e `pq(k)` (consulta do `/api/models`) em vez de montar `provider` à mão. O proxy resolve o provedor em `pickProv`.
