# PocketCode API

Agente de código **feito para o navegador do celular**. Você descreve o que quer, a IA gera os arquivos e o app os envia ao GitHub (commit direto ou Pull Request). Tudo se configura pelo próprio navegador, sem computador. Os projetos criados ficam em um repositório separado e podem ser publicados com o GitHub Pages.

As chaves de API e o token do GitHub ficam como segredos no Cloudflare e nunca chegam ao navegador.

## Como funciona

```
Celular (index.html)  ──►  Cloudflare Pages Functions (/api/*)  ──►  GitHub API
                                                                 └─►  APIs de IA
```

- **Cloudflare Pages** hospeda só o PocketCode: a interface (`index.html`, `style.css`, `app1…app6`) e o proxy seguro (`functions/api/[[path]].js`). Cada commit neste repositório refaz o deploy.
- **GitHub** guarda os projetos que a IA cria; o **GitHub Pages** publica esses projetos.

## Funcionalidades

### Agente (chat)
- **Resposta em tempo real (streaming).** Os botões dos cards (commit, PR, prévia, criar repositório, preparar patch) só aparecem quando a IA termina; antes disso o card mostra "⏳ Recebendo…" (`HOLD` no app2; `md()` recebe `hold`). Commit, PR e preparar patch também ficam bloqueados enquanto a IA responde (exceto o editor manual). Os testes de modelo recebem a resposta inteira de uma vez.
- **▶ Continuar resposta**: se a IA parar no meio (limite de tamanho ou queda de conexão), o texto recebido é guardado e o botão pede que ela continue de onde parou. O texto novo é colado na própria resposta em tempo real, atualizando só aquela mensagem (`cont()` no app3, `msgHtml()` no app5, flag `contLive` esconde o "pensando…"). A linha ```` ```html ```` repetida pela IA é removida (`contFix`) para o bloco continuar um só. Se a conexão cair de novo, o que chegou fica e o botão volta.
- **Histórico por repositório**: 20 mensagens vão ao modelo e 60 ficam salvas por chat. **Histórico leve** (`lite`/`histOf`, app1): só a última resposta da IA vai inteira; nas anteriores, blocos de código com mais de 8 linhas viram `[trecho de código antigo omitido pelo app: …]`. A tela e o que está salvo não mudam. **Aviso de salvamento**: `Sv` devolve `false` e avisa se o navegador estiver cheio; `saveChat()` tenta salvar completo, depois com código antigo resumido (mantém as 4 últimas mensagens inteiras), depois só as últimas 20. A troca de repositório/chat fica bloqueada enquanto a IA responde; **Limpar** apaga só o chat aberto.
- **Chats** (aba ao lado de Agente): cada repositório pode ter vários chats. Dá para criar, abrir e, pelo **⋯**, renomear ou apagar. Chat novo recebe o nome padrão "Chat 2", "Chat 3"… e ganha o nome do primeiro pedido enviado (chats renomeados não mudam). O histórico antigo vira o **Chat 1**; sempre existe pelo menos um chat. Os arquivos marcados no contexto são os mesmos em todos os chats do repositório.
- **Atalhos**: revisar bugs, refatorar arquivo, criar feature, explicar código.
- **🧭 Planejar antes** (ao lado dos atalhos, desligado por padrão, preferência salva no aparelho): a IA descreve em poucas linhas o que vai fazer, sem código, e aparecem **✅ OK, pode gerar o código** e **✏️ Quero ajustar o plano**. Digitar "ok" ou "pode" logo depois do plano também aprova. Vale só para mensagens digitadas (não para **Pedir à IA para corrigir** nem **Continuar resposta**).
- **📁 Criar repositório pelo chat**: peça "crie um repositório chamado tal" e a IA responde com um card; você escolhe **Criar público (permite GitHub Pages)** ou **Criar privado**, o app cria o repositório com README e aparece **Abrir este repositório**. Exige token com permissão de criar repositórios (veja *Token do GitHub*). A IA é instruída a não entregar arquivos na mesma resposta (iriam para o repositório atual). Essa instrução (`REPOTXT`, app5; `buildSys(plan,texto)`) só é enviada quando a mensagem tem a palavra "repositório" ou "repo".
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
- Botão **🖼️** ao lado do clipe: descreva a imagem (em inglês costuma ficar melhor; se a caixa já tiver texto, ele vem preenchido). Usa o **Cloudflare Workers AI** (`@cf/black-forest-labs/flux-1-schnell`) pela rota `POST /api/image`. Grátis até **10.000 neurons por dia** (zera às 00:00 UTC, 21h em Brasília); passando disso, no plano grátis o Cloudflare só recusa, sem cobrar. Precisa do binding `AI` (veja *Configuração*); sem ele o app mostra como ligar.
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
- **Outra IA**: nome, endereço e modelo ficam em `pf.custom` (`localStorage`); a chave fica no Cloudflare. Limpar os dados do navegador exige cadastrar de novo (o segredo continua lá).
- **Validade do token**: se o `GITHUB_TOKEN` tem expiração (fine-grained), o quadro do GitHub mostra data e dias restantes (amarelo com 30 ou menos, vermelho com 14 ou menos) e o app avisa ao abrir com menos de 14 dias. Aparece depois da primeira chamada ao GitHub.
- **Backup dos chats**: **Exportar backup** gera um `.json` (Downloads) com todos os chats (repositórios e Chat livre); **Importar backup** junta com o que existe (mesmo código = substituído). Não inclui senha nem chaves. **Lembrete**: ao abrir o app, se há chat com mensagem sua e o último backup passou de 7 dias (ou nunca houve), pergunta se quer exportar (`bkRemind`, app6, após 4 s; não aparece bloqueado ou com a IA respondendo). **Cancelar** adia 1 dia. Chaves `bkdate`/`bksnooze` no `localStorage`, fora do backup (ele só leva `chat:`/`chats:`).

## Estrutura do repositório

```
index.html                  estrutura da tela (HTML) e lista de scripts
style.css                   todo o visual (CSS)
app1-base.js                estado (inclui Chat livre: free, FREE, cr()), funções auxiliares, histórico leve, PWA do próprio app, proxy (gh), config, base das IAs personalizadas (mergeCustom, syncCustom, pbody, pq)
app2-repos.js               janelas de escolha, repositórios, branches, Site/Pages, página inicial, modelos de IA (marcas imagem/vídeo, mediaScan), abas, lista de arquivos, HOLD
app3-previa-pr.js           continuar resposta, desfazer commit, prévia, ver mudanças (diff), Pull Requests
app4-anexos-apis-ia.js      anexos, gerar imagem (genImage, gimgCard, gdl, gsave, IndexedDB), renomear/apagar arquivos, aba APIs, IAs personalizadas, chamada à IA (aiOne, ai)
app5-chat.js                Markdown (md), chat (msgHtml, rChat, send), prompts, vários chats, criar repositório pela IA, patch
app6-extras.js              backup, editar na mão, app instalável (PWA), aviso de contexto, commit/PR (apply), cliques e início do app
functions/api/[[path]].js   proxy seguro (Cloudflare Pages Functions)
README.md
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

Todas exigem autenticação (veja *Segurança*).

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
| `CUSTOM_<NOME>_KEY` | opcional | chave de uma IA cadastrada em **➕ Adicionar outra IA** (o app mostra o nome exato; formato `CUSTOM_LETRAS_E_NUMEROS_KEY`, tudo maiúsculo) |
| `ALLOWED_EMAIL` | opcional | e-mail liberado via Cloudflare Access |

\* Obrigatória, a menos que use `ALLOWED_EMAIL` com Cloudflare Access.

4. **(Recomendado) Limite de tentativas de senha**: crie um KV (*Storage & Databases → KV → Create a namespace*, ex.: `pocketcode-lock`) e ligue ao projeto em *Settings → Bindings → Add → KV namespace*, com **Variable name** exatamente `LOCK`. Sem ele o app funciona, só sem limite de tentativas. Existe no plano grátis.
5. **(Para gerar imagem)** *Settings → Bindings → Add → Workers AI*, com **Variable name** exatamente `AI`. Cota grátis diária de 10.000 neurons.
6. Faça um **novo deploy** depois de salvar variáveis e bindings.

### 2. Token do GitHub
Permissões de leitura e escrita em **Contents**, **Pull requests** e **Pages**. Para **criar repositórios** (botão ou IA), acrescente **Repository creation** (escrita); se o formulário não oferecer, use **Administration** (escrita), que também permite apagar repositórios e mudar configurações (use só se precisar). **Ativar GitHub Pages** pelo app também pode exigir **Administration**; se der erro, ative em *Settings → Pages* do repositório. Para criar repositórios o acesso do token precisa ser **All repositories** (um token limitado a repositórios escolhidos não enxerga os criados depois). Se só trabalha em repositórios existentes, é mais seguro limitar o token a eles.

### 3. Primeiro uso
1. Na aba **APIs**, toque em **Definir senha do app**.
2. Toque em **Testar conexão** no GitHub.
3. Crie um repositório **público** separado (ex.: `meus-apps`) para os projetos gerados. Não use este repositório como destino: cada commit aqui refaz o deploy do próprio PocketCode.
4. Peça um app no chat e envie pelo card.

## Segurança
- O app fica bloqueado até existir `APP_PASSWORD` ou `ALLOWED_EMAIL`.
- A senha vai no cabeçalho `X-App-Password` e é comparada no servidor.
- **Limite de tentativas**: com o KV `LOCK`, o proxy conta senhas erradas por IP (`fail:<ip>`). Na 5ª seguida o IP é bloqueado por 15 minutos (erro `429`, mesmo com a senha certa); acertar antes zera a contagem. Quem entra por `ALLOWED_EMAIL` não é contado. Sem KV, não há limite. O Cloudflare Access não é usado porque exige cartão de crédito no cadastro; a proteção é senha longa + este limite.
- As chaves de API e o token do GitHub ficam só no Cloudflare.
- **IAs personalizadas**: o app envia ao proxy o endereço e o *nome* do segredo. O proxy só aceita `https://` com domínio (sem IP) e nomes no formato `CUSTOM_..._KEY`, para que ninguém use o proxy para ler `GITHUB_TOKEN`, `APP_PASSWORD` etc. Cadastre só endereços de IAs em que confia: a chave é enviada a esse endereço.
- O navegador guarda localmente: senha do app, repositório e branch ativos, modo Chat livre (`free`), arquivos selecionados, preferências de modelo e o histórico dos chats.

## Limitações conhecidas
- Imagens anexadas valem só para a mensagem em que foram enviadas; o histórico guarda apenas o texto. Modelos sem suporte a imagem retornam erro.
- Só arquivos de texto são lidos e enviados à IA. Acima do limite de contexto (120.000 caracteres no Gemini, 40.000 nos demais) o arquivo é cortado e a IA é avisada.
- A lista de arquivos mostra até 400 itens por vez (use a busca). A contagem de tokens é estimativa (~4 caracteres por token).
- Os apps instalados abrem sem internet só depois de abertos online ao menos uma vez e mostram só o que foi guardado (APIs e CDN ainda não carregadas não funcionam offline). O ícone só é escolhido ao tornar o app instalável; para trocar depois, envie um PNG para a pasta do app e ajuste o `manifest.webmanifest`.
- A identificação de imagem/vídeo usa o que o provedor informa (OpenRouter e Gemini informam bem) e, na falta, o nome do modelo (`media`, no proxy). Provedores que não informam (ex.: Groq) só são marcados pelo nome, então pode haver modelo sem marca ou com marca errada. Nada é confirmado por geração real.
- A prévia roda numa área isolada (iframe `sandbox` sem `allow-same-origin`): bibliotecas por CDN (https) carregam, mas o código não acessa o app nem o `localStorage` real. Só código em um único HTML (o botão de bloco comum não junta arquivos separados).
- Imagens geradas: só as 30 mais recentes ficam no IndexedDB do aparelho e não entram no backup; limpar os dados do navegador as apaga. O histórico de texto guarda só a descrição. O Flux entende melhor pedidos em inglês. Quando a cota grátis do dia acaba, o app avisa e só volta às 00:00 UTC.
- Patch: aplicado em um arquivo por vez (não há "enviar tudo num commit" para patches). Se duas respostas alteram o mesmo arquivo, envie a primeira antes de preparar a segunda.
- A página inicial não se atualiza quando você muda algo direto no GitHub, aceita um PR ou desfaz um commit; use **Site → Gerar página inicial**.
- O limite de tentativas usa KV, que não é atômico: muitas tentativas simultâneas podem passar antes da contagem subir. Se o KV falhar (ou estourar 1.000 gravações grátis por dia), o proxy deixa passar sem limitar. A senha longa continua sendo a proteção principal. Ao bloquear (429), o app mostra a mensagem de `offMsg` (app1), que usa `SRV.err` (código HTTP guardado em `loadCfg`).

---

# Guia para quem continuar este projeto (pessoa ou IA)

Esta parte explica como assumir o trabalho de onde o anterior parou. Não depende de dados de ninguém: vale para qualquer pessoa ou IA que receba este repositório.

## Quem usa o app e como responder
- O público inclui **iniciantes** que usam tudo pelo **navegador do celular** (sem computador, sem terminal). Responda em **português do Brasil**, com **passos curtos e numerados**, e explique cada termo técnico na primeira vez (veja o glossário).
- Prefira caminhos que funcionem no celular: botões do app, painel do Cloudflare e site do GitHub no navegador. Evite pedir linha de comando, instalação de programas ou ferramentas de computador.
- Ao entregar código, diga **em qual arquivo** ele entra e **o que o usuário deve tocar/fazer depois** (ex.: "suba o arquivo no GitHub, espere ~1 minuto e toque em 🔄 Atualizar agora na aba APIs").

## Regras de trabalho
1. **Não reescreva do zero.** Faça mudanças pequenas e pontuais nos arquivos existentes.
2. **Peça e envie só o arquivo que precisa mudar** (gasta menos limite de uso). Use a tabela *Estrutura* e o *Mapa rápido* abaixo para achar o arquivo pelo assunto.
3. O proxy chega por upload como `__path__.js`, porque o envio não aceita colchetes. No repositório o nome correto é `[[path]].js`, dentro de `functions/api/`.
4. **Atualize este README na mesma entrega** em qualquer mudança relevante (arquivo novo, rota nova do proxy, variável ou binding novo no Cloudflare, função grande nova no app, comportamento que muda).
5. Antes de entregar, confira: (a) a sintaxe de cada JS alterado (`node --check arquivo.js`, se houver Node; no celular, releia o código com atenção a chaves e crases); (b) que nada solto roda antes de seu arquivo carregar (ordem dos scripts); (c) que textos vindos da IA ou do usuário passam por `esc()` antes de entrar em `innerHTML`.
6. Não há console de erros no celular: use a faixa vermelha da **prévia** e os `toast()` do app para diagnosticar.

## Glossário para explicar a iniciantes
- **Repositório (repo)**: pasta de projeto guardada no GitHub. **Branch**: linha de trabalho do repositório (a principal costuma ser `main`). **Commit**: um salvamento com mensagem. **Pull Request (PR)**: pedido para juntar uma branch à principal depois de revisar. **Merge**: a junção em si.
- **Deploy**: publicar a versão nova do site; o Cloudflare faz isso sozinho a cada commit, em ~1 minuto.
- **Secret (segredo)**: valor guardado no Cloudflare que o navegador nunca vê (chaves de API, senha, token). **Binding**: ligação entre o projeto e um recurso do Cloudflare (`LOCK` = KV de limite de senha, `AI` = geração de imagem).
- **Proxy**: o intermediário em `/api/*` que guarda as chaves e fala com GitHub e IAs no lugar do navegador.
- **Streaming**: a resposta da IA aparece aos poucos. **Token (de IA)**: pedaço de texto contado pela IA (~4 caracteres); **contexto**: o que a IA lê a cada mensagem.
- **Patch**: envio só dos trechos que mudam, em vez do arquivo inteiro. **PWA**: site que pode ser instalado na tela inicial. **Service worker (`sw.js`)**: script que permite abrir o site sem internet. **`localStorage`/IndexedDB**: memória do navegador (apagar os dados do navegador apaga isso).
- **Sandbox (prévia isolada)**: área fechada onde o app gerado roda sem acessar o PocketCode.

## Mapa rápido (assunto → onde mexer)
| Assunto | Arquivo e funções |
|---|---|
| Chat livre | `free`, `FREE`, `cr()` (app1); `setFree`, `hdr()` (app2); `buildSys`, `md()` (app5); clipe (app4). Os chats ficam em `chat:_livre`, `chats:_livre`, `chat:_livre#id`. **Use `cr()` (devolve `'_livre'` ou o repositório) em vez de `repo`** em `ck()`, `ik()`, `cidx()`. Chame `exitFree()` sempre que o repositório mudar (já é feito em `openRepos`, `newRepo`, `openRepo`) |
| IAs personalizadas | cada uma entra em `PROV` com chave `c_<id>` e `c:1` (`mergeCustom`, app1). Para chamar o proxy use `pbody(k)` (corpo do `/api/chat`) e `pq(k)` (consulta do `/api/models`), nunca monte `provider` à mão. O proxy resolve em `pickProv` |
| Cards e botões do chat | `md()`, `msgHtml()`, `rChat()` (app5); `projCard`, `HOLD` (app2); `patchCard`, `repoCard` (app5). Mensagem em andamento = `mi==='live'` ou `contLive` + `curA`: os cards ficam sem botões (`hold`) |
| Commit / PR / merge | `apply` (app6), `applyProject` (app2), `mergePR`, `undoCommit` (app3) |
| Patch | `parsePatch`, `applyPairs`, `findFuzzy`, `preparePatch`, `fixMsg` (app5) |
| Chamada à IA e troca de provedor | `aiOne`, `ai`, `transient` (app4); `streamChat` (proxy) |
| Imagem gerada | `genImage`, `gimgCard`, `gput/gload/gget` (app4); rota `/api/image` (proxy) |
| Prévia e diff | `previewDoc`, `showPreview`, `diffLines`, `showDiff` (app3) |
| Backup | `exportBackup`, `importBackup`, `bkRemind`, `cleanMsgs` (app6) |
| Configuração só no Cloudflare (não aparece no código) | segredos `APP_PASSWORD`, `GITHUB_TOKEN`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `CUSTOM_*_KEY`, `ALLOWED_EMAIL`; binding KV `LOCK`; binding Workers AI `AI` (no proxy é `env.AI`; não confundir com a constante `AI` do arquivo, que é a tabela de provedores de texto) |
