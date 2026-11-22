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

## O que o app faz
- **Chat com a IA** em tempo real, com histórico por repositório e vários chats por projeto.
- **Entrega de código por cards**: commit direto, Pull Request, vários arquivos num commit, ver mudanças (diff), prévia do app antes de enviar, desfazer commit e aceitar (merge) o PR.
- **Memória do projeto (`PROJETO.md`)**: se existir um `PROJETO.md` na raiz do repositório ativo, o app o lê a cada pedido e o entrega à IA. A IA pode propor criar ou atualizar o arquivo; você revisa e aprova por Pull Request.
- **A IA escolhe o que ler**: o app envia à IA a lista de arquivos do repositório e ela pede os que precisa; o app busca e continua sozinho, em até 3 rodadas por mensagem, com botão **⏹ Parar**. Dá para desligar na aba **APIs** (*Leitura automática de arquivos*).
- **Autoverificação**: depois que a IA entrega HTML, CSS ou JavaScript, o app roda o app numa prévia escondida, captura os erros de JavaScript e pede a correção à IA, em até 2 correções, mostrando o progresso no chat, com botão **⏹ Parar**. Dá para desligar na aba **APIs**.
- **Plano em tarefas** (botão **📋 Plano em tarefas**, ao lado dos atalhos): toque nele, descreva o que quer e a IA propõe uma lista de até 5 passos curtos. Você aprova (**✅ Aprovar e executar**) e o app faz um passo por vez: pede o código à IA e abre um **Pull Request pequeno** para aquele passo (nunca commit direto). Depois de cada PR o plano espera você conferir e tocar em **Aceitar (merge) e continuar**; só então segue. **⏹ Parar** interrompe a qualquer momento.
- **Verificação por GitHub Actions**: o app dispara um *workflow* (roteiro de tarefas que o GitHub roda na nuvem) no repositório, acompanha e mostra o resultado no chat: testes, lint e build se o app tem `package.json`, ou a conferência de sintaxe dos arquivos `.js` se não tem. Se falhar, **🔧 Pedir à IA para corrigir** manda o erro à IA. O botão **▶ Rodar verificação** aparece nos Pull Requests. Veja *Configuração → 4*.
- **Fila de modelos por tarefa** (aba **APIs**, desligada por padrão): três perfis, cada um com provedor e modelo: **⚡ Leitura rápida** (leitura automática de arquivos), **🧠 Gerar código** (respostas do chat, continuar e correções da autoverificação) e **🛟 Reserva** (tentado se o perfil da tarefa falhar por cota ou sobrecarga). Perfil não definido usa o modelo ativo.
- **Alterações em trechos (patch)**: a IA manda só o que muda, em vez do arquivo inteiro. Se o trecho não bate, o app mostra o motivo (qual alteração, quantas vezes aparece ou qual linha difere) e, ao tocar em **🔁 Pedir os trechos de novo**, manda à IA o texto real de mais linhas ao redor, em até 3 tentativas (±12 linhas, ±40 linhas e, por último, o arquivo inteiro).
- **Chat livre** sem GitHub, com prévia de páginas, jogos e cenas 3D em HTML.
- **Gerar imagem** (Cloudflare Workers AI), com download ou salvamento no repositório.
- **Repositórios, branches, PRs e arquivos** (renomear, editar na mão, apagar) direto pelo app.
- **Site (GitHub Pages)**: página inicial com os apps e **app instalável** na tela inicial (PWA, com modo offline).
- **Várias IAs**: Gemini, Groq, OpenRouter e outras que você cadastra em **➕ Adicionar outra IA**, nos formatos **OpenAI** (DeepSeek, xAI, Mistral, Together, Ollama, Azure…), **Anthropic (Claude)**, **Google Gemini** e **Cohere**, com escolha de como a chave é enviada e troca automática se uma falhar.
- **📊 Painel de teste das IAs** (aba **APIs**): cada resposta do chat é registrada só no seu aparelho (modelo, tempo até o primeiro texto, tempo total, tipo de erro, se foi cortada, se o patch bateu e o resultado da autoverificação) e a aba mostra um resumo por modelo, com **Exportar** e **Limpar**. Serve para comparar as IAs gratuitas.
- **Backup dos chats** com lembrete.

Cada recurso em detalhe, a estrutura do código, as rotas do proxy e o guia para quem for continuar o projeto estão no [ARQUITETURA.md](ARQUITETURA.md).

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
| `CUSTOM_<NOME>_KEY` | opcional | chave de uma IA cadastrada em **➕ Adicionar outra IA**, em qualquer formato (o app mostra o nome exato; formato `CUSTOM_LETRAS_E_NUMEROS_KEY`, tudo maiúsculo) |
| `ALLOWED_EMAIL` | opcional | e-mail liberado via Cloudflare Access |

\* Obrigatória, a menos que use `ALLOWED_EMAIL` com Cloudflare Access.

4. **(Recomendado) Limite de tentativas de senha**: crie um KV (*Storage & Databases → KV → Create a namespace*, ex.: `pocketcode-lock`) e ligue ao projeto em *Settings → Bindings → Add → KV namespace*, com **Variable name** exatamente `LOCK`. Sem ele o app funciona, só sem limite de tentativas. Existe no plano grátis.
5. **(Para gerar imagem)** *Settings → Bindings → Add → Workers AI*, com **Variable name** exatamente `AI`. Cota grátis diária de 10.000 neurons.
6. Faça um **novo deploy** depois de salvar variáveis e bindings.

### 2. Token do GitHub
Permissões de leitura e escrita em **Contents**, **Pull requests** e **Pages**. Para a **verificação por GitHub Actions**, acrescente **Actions** (leitura e escrita, para disparar e ler as execuções) e **Workflows** (escrita, para criar o arquivo do workflow). Para **criar repositórios** (botão ou IA), acrescente **Repository creation** (escrita); se o formulário não oferecer, use **Administration** (escrita), que também permite apagar repositórios e mudar configurações (use só se precisar). **Ativar GitHub Pages** pelo app também pode exigir **Administration**; se der erro, ative em *Settings → Pages* do repositório. Para criar repositórios o acesso do token precisa ser **All repositories** (um token limitado a repositórios escolhidos não enxerga os criados depois). Se só trabalha em repositórios existentes, é mais seguro limitar o token a eles.

### 3. Primeiro uso
1. Na aba **APIs**, toque em **Definir senha do app**.
2. Toque em **Testar conexão** no GitHub.
3. Crie um repositório **público** separado (ex.: `meus-apps`) para os projetos gerados. Não use este repositório como destino: cada commit aqui refaz o deploy do próprio PocketCode.
4. Peça um app no chat e envie pelo card.

### 4. Verificação por GitHub Actions (opcional)
1. Confira o token (passo 2): **Actions** e **Workflows** com leitura e escrita. Sem isso o app mostra "o token não tem permissão para Actions".
2. Na aba **APIs**, em *Verificação por GitHub Actions*, toque em **📄 Criar workflow modelo (por Pull Request)**. No chat aparece o card do arquivo `.github/workflows/pocketcode.yml`; toque em **Criar Branch + Abrir PR** e depois **Aceitar (merge)**. (Alternativa: crie esse arquivo pelo site do GitHub, com o texto do card.) O workflow precisa estar na **branch principal** para o GitHub aceitar o disparo.
3. Abra um Pull Request do app (ou crie um) e toque em **▶ Rodar verificação (Actions)**, no card do PR ou em *branch → Pull requests abertos → PR → ▶ Rodar verificação*. Use branches criadas **depois** do passo 2 (branches antigas não têm o workflow).
4. O resultado aparece no chat (✅ ou ❌, com os passos e o trecho do erro). Em caso de erro, **🔧 Pedir à IA para corrigir** manda o resultado à IA e troca a branch ativa para a do PR, para o commit da correção entrar nele.
5. Em repositório **público** o GitHub não cobra minutos; no **privado** há uma cota mensal grátis (confira em *Settings → Billing* da sua conta). O workflow só roda quando você manda.

## Segurança
- O app fica bloqueado até existir `APP_PASSWORD` ou `ALLOWED_EMAIL`.
- A senha vai no cabeçalho `X-App-Password` e é comparada no servidor.
- **Limite de tentativas**: com o KV `LOCK`, o proxy conta senhas erradas por IP (`fail:<ip>`). Na 5ª seguida o IP é bloqueado por 15 minutos (erro `429`, mesmo com a senha certa); acertar antes zera a contagem. Quem entra por `ALLOWED_EMAIL` não é contado. Sem KV, não há limite. O Cloudflare Access não é usado porque exige cartão de crédito no cadastro; a proteção é senha longa + este limite.
- As chaves de API e o token do GitHub ficam só no Cloudflare.
- **IAs personalizadas**: o app envia ao proxy o endereço, o *nome* do segredo, o *formato* e o *tipo de autenticação*. O proxy só aceita `https://` com domínio (sem IP) e nomes no formato `CUSTOM_..._KEY`, para que ninguém use o proxy para ler `GITHUB_TOKEN`, `APP_PASSWORD` etc. Formato e autenticação vêm de **listas fechadas** (`openai`, `anthropic`, `gemini`, `cohere`; `bearer`, `x-api-key`, `x-goog-api-key`, `api-key`): nome de cabeçalho livre é recusado. Cadastre só endereços de IAs em que confia: a chave é enviada a esse endereço, no cabeçalho escolhido.
- **Verificação por GitHub Actions**: o workflow só roda por disparo manual (`workflow_dispatch`), com permissão só de leitura (`contents: read`) e limite de 10 minutos; o app só aceita nomes de pasta simples (sem `..`) e trata o log da execução como dado, não como ordem para a IA. O token passa a precisar de **Actions** e **Workflows**: dê a permissão só nos repositórios em que for usar. Nada é enviado ao GitHub sem você aprovar.
- O navegador guarda localmente: senha do app, repositório e branch ativos, modo Chat livre (`free`), arquivos selecionados, preferências de modelo, o histórico dos chats e os registros do painel de teste das IAs (`tel`). Esses registros não levam texto do chat, código nem chaves, e nada deles é enviado para fora do aparelho.

## Limitações conhecidas
- Imagens anexadas valem só para a mensagem em que foram enviadas; o histórico guarda apenas o texto. Modelos sem suporte a imagem retornam erro.
- Só arquivos de texto são lidos e enviados à IA. Acima do limite de contexto (120.000 caracteres no Gemini, 40.000 nos demais) o arquivo é cortado e a IA é avisada.
- O `PROJETO.md` é enviado à IA até 8.000 caracteres (o resto é cortado e a IA é avisada); mantenha-o curto. Ele é lido da branch ativa e não é usado no Chat livre.
- **Leitura automática**: cada rodada de leitura é uma resposta a mais da IA, então gasta cota (até 4 respostas por mensagem). A IA recebe a lista de caminhos (até ~20.000 caracteres no Gemini e ~4.000 nos demais; pastas como `node_modules`, imagens e arquivos binários ficam de fora) e pode pedir até 4 arquivos por rodada, com o mesmo limite de contexto de um arquivo (120.000 caracteres no Gemini, 40.000 nos demais, somados na rodada). O conteúdo lido não fica no histórico do chat, só os nomes; se a IA precisar de novo, pede de novo. Mensagens com imagem anexada também podem ler arquivos, mas não trocam de provedor se a IA falhar.
- **Autoverificação**: só encontra erros de JavaScript que acontecem ao abrir o app e nos ~3 segundos seguintes (não toca em botões nem testa jogos jogando); erros que só aparecem depois de um clique passam despercebidos, e um app sem erro de JavaScript ainda pode estar visualmente errado. Roda na mesma área isolada da prévia (`sandbox`, sem acesso ao PocketCode), mas executa o código da IA sem você pedir; desligue na aba **APIs** se preferir. Cada correção é uma resposta a mais da IA (até 2 por entrega) e pede arquivos COMPLETOS, não trechos. Precisa de um `index.html` que use os arquivos alterados; sem ele, o app avisa que não rodou. A correção sai só como novo card: nada vai ao GitHub sem você aprovar.
- **Plano em tarefas**: aprovar a lista autoriza o app a criar a branch e abrir o PR de cada passo sem perguntar a mensagem do commit (o título é o texto do passo); o merge sempre pede confirmação e a branch ativa nunca recebe commit direto. O plano fica só na memória do app: recarregar a página o cancela (os PRs já abertos continuam no GitHub). O app só abre o PR sozinho quando o passo entrega **exatamente um card** (arquivo, patch ou projeto de vários arquivos); com nenhum ou mais de um card, resposta cortada, erro da IA, patch que não bate ou autoverificação ainda com erro depois das correções, ele pausa e mostra **▶ Próximo passo**, **🔁 Refazer passo** e **⏹ Parar plano**. O máximo é 5 passos, cada um gasta pelo menos uma resposta da cota (mais as de leitura e de correção), e o plano só vale na branch que estava ativa ao aprovar (se mudar de repositório ou branch, ele é cancelado). O 📋 vale só para a próxima mensagem e não funciona no Chat livre.
- **Verificação por GitHub Actions**: o app acompanha a execução por até 5 minutos (⏹ para antes; a execução continua no GitHub). O modelo só confere sintaxe de `.js` (sem `package.json`) ou roda os scripts `lint`, `test` e `build` (com `package.json`); não testa se o app funciona ao clicar. Só vê o resultado do passo que falhou: os últimos ~6.000 caracteres do log, que é o que vai à IA. Cada pedido de correção gasta uma resposta da cota (até 2 por branch enquanto o app está aberto; recarregar zera a contagem), e a correção automática vem desligada. A correção chega como card: você aprova o commit. A execução precisa achar a branch com o workflow; se o GitHub atrasar mais de 1 minuto para iniciá-la, o app avisa e ela continua lá.
- **Formatos de IA personalizada**: cobre OpenAI, Anthropic, Gemini e Cohere (v2). Outra IA que não copie nenhum desses formatos não funciona. O formato não é detectado sozinho: escolha o que a documentação da IA indica (na dúvida, OpenAI, que a maioria copia) e, para trocar depois, remova a IA e cadastre de novo. O app só confere o endereço, o formato e a autenticação ao usar a IA (use **ver modelos** ou o teste do modelo). Os quatro formatos foram testados só por simulação, sem chave real de cada serviço. No formato Anthropic o proxy envia a versão `2023-06-01` da API e começa a conversa pela sua mensagem (a Anthropic exige isso). No Cohere não há limite de tamanho de resposta enviado. Imagens anexadas valem nos quatro formatos, mas dependem de o modelo aceitar imagem. O limite de contexto de arquivos (120.000/40.000 caracteres) só é maior quando o provedor ativo é o Gemini **embutido**; IAs personalizadas usam 40.000.
- **Painel de teste das IAs**: guarda só os últimos 300 registros (os de teste de modelo saem primeiro quando passa disso) e **não entra no Backup dos chats**: use **Exportar registros** para guardar uma cópia (arquivo `.json` em Downloads). Limpar os dados do navegador apaga os registros. *Sucesso* = respondeu sem erro e sem ser cortada; respostas paradas por você (⏹) e testes de modelo não entram nas contas. Os tempos são medianas (o valor do meio), para um travamento isolado não distorcer. O tempo até o primeiro texto só existe em respostas com streaming. *Patch bateu* só é marcado quando você toca em **Preparar alteração**, e a autoverificação só é marcada quando ela roda. A conta de uma resposta que você pediu para **▶ Continuar** fica separada (a resposta original continua marcada como cortada). Em caso de erro com troca automática, as duas tentativas são registradas (a que falhou e a que respondeu). Não há aviso na tela se o navegador estiver sem espaço para gravar: o registro é só descartado.
- A lista de arquivos mostra até 400 itens por vez (use a busca). A contagem de tokens é estimativa (~4 caracteres por token).
- Os apps instalados abrem sem internet só depois de abertos online ao menos uma vez e mostram só o que foi guardado (APIs e CDN ainda não carregadas não funcionam offline). O ícone só é escolhido ao tornar o app instalável; para trocar depois, envie um PNG para a pasta do app e ajuste o `manifest.webmanifest`.
- A identificação de imagem/vídeo usa o que o provedor informa (OpenRouter e Gemini informam bem) e, na falta, o nome do modelo (`media`, no proxy). Provedores que não informam (ex.: Groq) só são marcados pelo nome, então pode haver modelo sem marca ou com marca errada. Nada é confirmado por geração real.
- A prévia roda numa área isolada (iframe `sandbox` sem `allow-same-origin`): bibliotecas por CDN (https) carregam, mas o código não acessa o app nem o `localStorage` real. Só código em um único HTML (o botão de bloco comum não junta arquivos separados).
- Imagens geradas: só as 30 mais recentes ficam no IndexedDB do aparelho e não entram no backup; limpar os dados do navegador as apaga. O histórico de texto guarda só a descrição. O Flux entende melhor pedidos em inglês. Quando a cota grátis do dia acaba, o app avisa e só volta às 00:00 UTC.
- **Fila de modelos**: os perfis ficam só no aparelho (`localStorage`, `pf.perfis`) e só valem para IAs com chave no Cloudflare (sem chave, a tarefa usa o modelo ativo). Mensagens com imagem anexada e os testes de modelo sempre usam o modelo ativo. A reserva só entra antes de chegar texto (depois disso aparece **▶ Continuar resposta**, como sempre) e só se a **Troca automática** estiver ativada; sem reserva, vale a troca automática de antes. O limite de contexto de arquivos só é o do Gemini (120.000) se o modelo ativo e todos os perfis definidos forem Gemini; com a fila ligada e um perfil de outro provedor, vale o menor (40.000). Cada perfil gasta cota do provedor dele; o 📊 Painel de teste das IAs mostra o provedor e o modelo de cada resposta.
- Patch que não bate: o diagnóstico compara só o texto (não entende o código) e as tentativas contam por arquivo enquanto o app está aberto (recarregar zera). O texto de apoio enviado à IA fica limitado a 1/4 do limite de contexto por tentativa (5.000 e 14.000 caracteres no máximo), então em arquivos enormes a janela pode ser menor que ±12/±40 linhas. A 3ª tentativa (arquivo inteiro) só existe se o arquivo cabe no limite de contexto; senão use **⋯ → 📝 Editar na mão**. Cada tentativa gasta uma resposta da cota da IA.
- Patch: aplicado em um arquivo por vez (não há "enviar tudo num commit" para patches). Se duas respostas alteram o mesmo arquivo, envie a primeira antes de preparar a segunda.
- A página inicial não se atualiza quando você muda algo direto no GitHub, aceita um PR ou desfaz um commit; use **Site → Gerar página inicial**.
- O limite de tentativas usa KV, que não é atômico: muitas tentativas simultâneas podem passar antes da contagem subir. Se o KV falhar (ou estourar 1.000 gravações grátis por dia), o proxy deixa passar sem limitar. A senha longa continua sendo a proteção principal. Ao bloquear (429), o app mostra a mensagem de `offMsg` (app1), que usa `SRV.err` (código HTTP guardado em `loadCfg`).

## Para continuar o projeto
Quem for dar continuidade (pessoa ou IA) deve ler o [ARQUITETURA.md](ARQUITETURA.md), principalmente a seção *Guia para quem continuar este projeto*.
