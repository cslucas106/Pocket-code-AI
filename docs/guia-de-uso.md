# Guia de uso do PocketCode AI

Manual de operação para quem usa o app no celular. Ele explica, passo a passo, cada parte do PocketCode AI, como reconhecer e resolver os problemas mais comuns sem ajuda e, quando for preciso pedir ajuda a uma IA, como descrever o problema para obter uma resposta útil, mesmo de modelos mais simples.

> **Antes de começar:** este guia supõe que o app já está instalado e configurado no Cloudflare. Para a instalação inicial, siga o [GUIA-COMPLETO.md](../GUIA-COMPLETO.md).

## Sumário

1. [Conhecendo a tela](#1-conhecendo-a-tela)
2. [Primeiro acesso](#2-primeiro-acesso)
3. [Modo Código: o agente no seu repositório](#3-modo-código-o-agente-no-seu-repositório)
4. [Chat livre](#4-chat-livre)
5. [Modo Vídeo](#5-modo-vídeo)
6. [Modo Mídia](#6-modo-mídia)
7. [Skills](#7-skills)
8. [Ajustes e manutenção](#8-ajustes-e-manutenção)
9. [Tarefas no Cloudflare e no GitHub](#9-tarefas-no-cloudflare-e-no-github)
10. [Solução de problemas](#10-solução-de-problemas)
11. [Onde encontrar a causa de um erro](#11-onde-encontrar-a-causa-de-um-erro)
12. [Como pedir ajuda a uma IA](#12-como-pedir-ajuda-a-uma-ia)
13. [Glossário rápido](#13-glossário-rápido)

---

## 1. Conhecendo a tela

| Área | Onde fica | Para que serve |
|---|---|---|
| **Botão de modos** | primeiro botão do cabeçalho (ícone 🧑‍💻, 💬, 🎬 ou 🎨) | Troca entre Chat livre, Código, Vídeo, Mídia, Meus Cinematic e Repositórios (nessa ordem na folha e no guia). |
| **Repositório e branch** | botão grande do cabeçalho | No modo Código: toque no nome para trocar de repositório; toque na branch para trocar de branch, ver Pull Requests, desfazer commit ou apagar branches. |
| **IA e modelo** | botão à direita do cabeçalho | Escolhe o provedor (Gemini, Groq, OpenRouter, outras) e o modelo. A bolinha verde indica que há chave configurada. |
| **Menu de baixo** | rodapé | Muda com o modo. Código: Agente, Chats, Arquivos, Ajustes. Vídeo: Criar, Vídeos, Fontes, Ajustes. Mídia: Criar, Galeria, Ajustes. |
| **Fileira de botões** | acima da caixa de mensagem | 📐 Tamanho dos apps, 📚 Skill, 🎯 Missão, 🔁 Até terminar, ⚡ comandos e atalhos (🐛 Revisar bugs, 🧹 Organizar, 🚀 Adicionar função, 📖 Explicar). |
| **＋** | à esquerda da caixa de mensagem | Imagem para a IA ver, arquivos do repositório, enviar arquivo e 🎨 gerar imagem. |

Avisos rápidos aparecem no rodapé e somem sozinhos (toque no **✕** para fechar antes).

## 2. Primeiro acesso

1. Abra o endereço do app (`https://<seu-projeto>.pages.dev`) no navegador do celular.
2. Na janela **Senha do app**, digite a senha que você cadastrou no Cloudflare (`APP_PASSWORD`) e toque em **Entrar**.
3. **Instale o app**: no menu do navegador (⋮), toque em **Instalar app** ou **Adicionar à tela inicial**. Ele passa a abrir em tela cheia, como um aplicativo.
4. Abra **Ajustes** e confira o resumo no topo:
   - **Conexão**: deve mostrar a sessão ativa;
   - **GitHub**: toque em **Testar**; deve aparecer o seu usuário e a validade do token;
   - **IA ativa**: o provedor e o modelo em uso.
5. Faça um **backup** de vez em quando (*Ajustes → Dados e backup → Exportar backup*). O app lembra você a cada 7 dias.

> **Dica:** a versão em uso aparece ao lado do título da aba Ajustes (ex.: `v1.17.1 · a1b2c3d`). Depois de uma atualização, toque em **↻ Atualizar app** para carregar a versão nova.

## 3. Modo Código: o agente no seu repositório

### 3.1 Escolher o repositório e a branch

1. Toque no botão grande do cabeçalho e escolha o repositório (ou digite `dono/nome` e Enter).
2. Escolha a branch. A principal costuma ser `main`.
3. Para criar um repositório novo, use **+ Criar novo repositório** no mesmo menu. Para que os apps tenham site, ele precisa ser **público**.

> Use um repositório separado para os seus apps (ex.: `meus-apps`). Nunca use o repositório do próprio PocketCode como destino: cada commit nele publica o app de novo.

No menu da branch também há **🕘 Histórico de commits**. Ele lista as 40 versões mais recentes; toque em uma para comparar com a atual ou restaurar seu estado completo. A restauração pede confirmação e cria um novo commit, sem apagar o histórico. A comparação exibe arquivos de texto; arquivos binários também entram na restauração.

### 3.2 Fazer um pedido

1. (Opcional) Na aba **Arquivos**, marque os arquivos que a IA deve ler. Sem marcar, ela recebe a lista e pede os que precisa (leitura automática).
2. Escreva o pedido de forma objetiva. Exemplos:
   - "Crie um jogo da memória com 12 cartas na pasta `memoria/`."
   - "No arquivo `jogo.js`, faça o personagem pular mais alto."
3. Toque em **➤**. A resposta aparece aos poucos; o botão vira **⏹** para interromper.

#### Criar um jogo com Phaser

O PocketCode escolhe **Phaser 3.90.0 automaticamente** quando o pedido é criar um jogo e você não indica outro motor. Não é preciso instalar nada.

- **Exemplo de pedido:** "Crie um jogo de plataforma chamado Ilha das Nuvens, para celular, com uma fase curta, botão de pulo por toque, moedas, tela de vitória e reinício. Use Phaser e coloque tudo dentro da pasta ilha-das-nuvens."
- **Para evoluir um jogo existente:** "Leia os arquivos da pasta ilha-das-nuvens. Adicione uma segunda fase com dificuldade maior, mantendo os controles por toque e os testes que já existem."
- **Para testar:** abra **👁 Ver prévia**. A autoverificação pode executar os cenários declarados pela IA (início, controles, movimento, colisões e troca de cena); isso não substitui testar o jogo com as mãos.
- **Para publicar:** o app envia o jogo para `cslucas106/meus-apps` (constante `REPO_JOGOS` em `js/projetos-destino.js`; em um fork, troque pelo seu repositório), numa pasta própria que ele cria. O repositório selecionado é só a origem; o destino é fixo de propósito, para que o jogo nunca vá por acidente para o repositório do próprio PocketCode. Cada jogo fica na sua pasta; não substitua o `index.html` da página inicial. Use **Branch + PR** para revisar as mudanças; depois do merge na branch publicada, confira o site real.
- **Recursos:** no Modo Código, a prévia busca recursos estáticos que já existem na branch ativa, dentro dos limites de tamanho e quantidade. Se ainda não enviou imagens ou sons, a prévia pode mostrar avisos; faça o commit/PR desses arquivos e teste novamente.

Se quiser Canvas 2D ou Three.js, diga o nome explicitamente. Motores ainda não integrados (como Godot ou Unity) não são simulados nem substituídos silenciosamente por Phaser. Mais pedidos prontos: [Exemplos de jogos Phaser](exemplos-phaser.md).

### 3.3 Revisar e enviar o código

Cada arquivo entregue aparece num **card**:

| Botão | O que faz |
|---|---|
| **👁 Ver prévia** | Abre o app num quadro isolado, sem publicar nada. Erros de JavaScript aparecem numa faixa vermelha, com **Pedir à IA para corrigir**. |
| **🔍 Ver mudanças** | Compara com a versão da branch: verde = linha nova, vermelho = linha removida. |
| **Fazer Commit na Branch** | Grava direto na branch ativa. Rápido, mas sem etapa de revisão no GitHub. |
| **🔀 Branch + PR** | Cria uma branch `ai/…` e um Pull Request. O card passa a mostrar **Aceitar (merge)** e **✖ Fechar sem aceitar**. |
| **↩ Desfazer este commit** | Cria um commit que volta ao estado anterior (só se não houver commits mais novos). |

**Recomendação:** para mudanças grandes ou em arquivos importantes, prefira **Branch + PR**, confira a prévia e só então aceite.

> **⚠️ Arquivo sensível**: uma faixa amarela aparece quando a mudança mexe em workflows (`.github/`), `package.json`, `functions/` ou arquivos de segredos. Se você não pediu esse tipo de mudança, não aceite.

### 3.4 Alterações em trechos (patch)

Em arquivos já existentes, a IA costuma mandar só os trechos que mudam. Toque em **🔧 Preparar alteração**; o app aplica a troca e libera prévia, mudanças, commit e PR. Se o trecho não encaixar, o card explica o motivo; toque em **🔁 Pedir os trechos de novo** (até 3 tentativas). Na última, a IA manda o arquivo inteiro.

### 3.5 Recursos de produtividade

- **🎯 Modo Missão**: ligue o chip e envie um objetivo complexo. A IA primeiro apresenta um plano de 2 a 8 etapas, sem alterar arquivos. Leia o objetivo, as premissas e como cada etapa será conferida. Toque em **Aprovar e executar** para iniciar; o app usa uma branch própria e o fluxo autônomo, e no fim apresenta um Pull Request para revisar. Toque em **Cancelar missão** para encerrar sem executar nada.
- **🔁 Até terminar**: ligue o chip e peça uma tarefa maior. A IA trabalha sozinha em rodadas, numa branch própria, e no fim entrega um Pull Request com **Aceitar** e **Fechar**. Os modos 🎯 Missão e 🔁 Até terminar não ficam ligados ao mesmo tempo.
- **Autoverificação**: depois de cada entrega de HTML, CSS ou JavaScript, o app roda o código escondido e pede correção se houver erro (até 2 vezes).
- **Verificação por GitHub Actions**: nos Pull Requests, **▶ Rodar verificação** roda a checagem de sintaxe e os testes no GitHub.
- **Memória do projeto**: um `PROJETO.md` na raiz é lido a cada pedido. No **⋯** de um chat, **📝 Resumir no PROJETO.md** propõe a atualização dele.
- **⚡ Comandos**: crie atalhos de texto (ex.: `/revisar`) em **⚡ Criar comando**.
- **📐 Tamanho dos apps**: define como a IA dimensiona páginas e jogos (Celular, Tela cheia, Retrato, Paisagem ou Livre).
- **Pensamento das IAs**: quanto a IA pensa antes de responder (Automático, Desligado, Low, Medium ou High), no chip acima da caixa de mensagem e em Ajustes. Se ela gastar o limite todo pensando e não responder, o app tenta de novo com menos pensamento e avisa.

### 3.6 Publicar o site

Na aba **Arquivos**, toque em **Site**:
1. **Ativar o GitHub Pages** (uma vez por repositório público);
2. **📋 Gerar página inicial**, que lista os apps das pastas;
3. **📲 Tornar um app instalável…**, que cria ícone e modo offline.

O site atualiza cerca de 1 minuto depois de cada commit.

Para jogos Phaser, o card de envio também confere referências locais conhecidas e avisa quando algum arquivo não foi localizado. Essa checagem é estática: caminhos montados em tempo de execução e recursos externos precisam ser conferidos manualmente. Depois do deploy, abra o link do site e teste início, controles, imagens, áudio e reinício no navegador. A prévia não é prova de que a publicação está funcionando.

## 4. Chat livre

Conversa com a IA sem GitHub: perguntas, textos, ideias e páginas em HTML com **👁 Ver prévia** e **⬇️ Baixar**. Jogos sem motor especificado também usam Phaser 3.90.0, mas o Chat livre entrega um HTML completo e não grava arquivos no GitHub por conta própria. Para publicar, baixe o HTML e leve-o ao repositório de apps pelo Modo Código, ou gere o projeto diretamente nesse modo. Entre pelo **botão de modos → 💬 Chat livre**. Para voltar a um repositório, troque o modo para **🧑‍💻 Código** ou escolha um repositório no topo.

## 5. Modo Vídeo

Entre pelo **botão de modos → 🎬 Vídeo**. O repositório `meus-videos` precisa existir e ser público.

### 5.1 Descrever o vídeo e ajustar a gaveta

1. Escolha o **tipo**: 📊 *Com dados públicos* (números conferidos em fontes oficiais) ou ✍️ *Roteiro livre* (curiosidades e histórias).
2. Descreva o vídeo. Exemplo: "A população das capitais do Nordeste no Censo 2022".
3. Ajuste só o que quiser: **Formato**, **Duração** e **Voz** ficam no **Essencial**; o resto mora no **Acabamento** recolhido (o resumo mostra os padrões atuais — toque em **Ajustar** para abrir). Cada opção é uma seção recolhida com a escolha atual no título; toque para abrir e use **＋ Mais opções** para ver as alternativas. O botão de gerar fica fixo embaixo, sem precisar rolar tudo.

| Seção | Padrão | Observações |
|---|---|---|
| Modelo | ✨ A IA escolhe | Top 5, Antes e depois, Você sabia?, Linha do tempo. |
| Formato / Duração | Vertical 9:16 / ~60 s | A duração final sai do tempo da narração. |
| Voz | Antonio | Vozes neurais grátis do Microsoft Edge. |
| Trilha | Sem trilha | 7 estilos gerados na hora. Com trilha, aparece **Volume da trilha** e **▶ Testar com a voz**. |
| Legenda | Com legenda (Animada) | Estilos: Animada, Simples, Grande, Caixa. |
| Imagens | Sem imagens | 📷 Fotos reais (Wikimedia, Pixabay, NASA) ou 🎨 Geradas (FLUX). |
| Tema visual | 🤖 IA decide | Ou Escuro, Neon, Jornal, Natureza, Pop. |
| Efeitos sonoros | Sem efeitos | Com efeitos: IA decide, Completo, Suave, Só transições, Arcade. |
| Sons de ambiente | Sem sons | 🤖 IA escolhe: até 3 sons do Freesound, com volume próprio. |
| Direção | 🎬 Padrão | Ou uma skill da pasta `videos/` (ex.: documentário, TikTok). |
| Datas (roteiro livre) | Sem datas exatas | 📖 Conferir na Wikipédia: só entram anos presentes nos artigos. |
| Final do vídeo | fontes · post | Mostrar e falar as fontes, aviso de IA, post e hashtags. |
| Antes do vídeo | Sem storyboard | Com storyboard, você confere uma foto de cada cena antes do render. |

4. Toque em **🔎 Buscar dados e escrever roteiro** (ou **✍️ Escrever o roteiro**).

### 5.2 Revisar o roteiro

- **📊 Dados**: cada número tem fonte, link, data e um selo: ✓ *conferido na fonte*, *calculado dos outros dados* ou ⚠ *sem fonte — confira ou remova*.
- **🎞️ Roteiro**: cada cena mostra a narração e os números dela marcados *na tabela* ou *fora da tabela*.
- **Fotos**: **🔎 Trocar foto** abre a busca dentro da cena. Corrija o termo (em inglês costuma achar mais), escolha a fonte e toque numa foto.
- **Sons**: **▶** ouve, **🔎 Trocar som** busca outro, **✖ Sem som** remove.
- **Ganchos**: três aberturas alternativas para a primeira cena.
- **✏️ Pedir uma mudança à IA**: qualquer ajuste em linguagem natural.
- **➕ Adicionar um dado meu**: informe um número com fonte e data; ele entra marcado como *informado por você*.

Se a conferência encontrar problemas, o **Aprovar** fica travado e aparece **🔧 Corrigir com a IA**.

### 5.3 Gerar e acompanhar

1. Toque em **✅ Aprovar e gerar o vídeo** (ou **…e ver o storyboard**).
2. O app grava o pedido no `meus-videos` e acompanha o GitHub Actions: conferência, narração, cenas e junção (3 a 6 minutos).
3. Se fechar o app no meio, ao voltar toque em **Continuar acompanhando**; o vídeo continua sendo feito no GitHub.
4. Com storyboard: confira as fotos, use **▶ Ouvir esta cena** e escolha **✅ Ficou bom: gerar o vídeo** ou **✏️ Mudar o roteiro**.

### 5.4 Vídeo pronto

A tela mostra o player, a narração separada (com **⬇️ Baixar narração**), os arquivos do Release e o **Kit para postar** (capa, texto e hashtags). **🔁 Gerar de novo com outra voz** reaproveita o roteiro. A aba **Vídeos** lista tudo o que já foi feito, com **🗑** para excluir.

## 6. Modo Mídia

- **Criar → Imagem**: descreva e gere (Cloudflare FLUX por padrão; Gemini se configurado com faturamento).
- **Criar → Voz**: até 3.000 letras viram `narracao.mp3` e `legendas.srt` pelo GitHub Actions.
- **Galeria**: filtro **Tudo/Imagens/Narrações** com contagem; imagens do aparelho (⬇️ Baixar, ☁️ Salvar no GitHub, 🗑 Excluir) e narrações já geradas. **Selecionar vários** apaga vários itens de uma vez (também na lista de Vídeos e no Cinematic), com uma confirmação só.

## 7. Skills

Skills são manuais em Markdown que ensinam a IA a trabalhar do seu jeito. Ficam no repositório `minhas-skills`, uma pasta por área.

- **Usar**: toque em **📚 Skill**, escolha a área e a skill para **fixar** no chat (até 4). Sem fixar, a IA vê a lista e pede para ler quando o assunto combina; o app mostra uma janela para você escolher quais enviar.
- **Criar**: no mesmo menu, **➕ Adicionar skill** (escolha a pasta, o nome e quem escreve), **📁 Criar pasta** ou, dentro de uma pasta, **➕ Adicionar skill aqui**.
- **No Vídeo**: as skills da pasta `videos/` aparecem em **Direção**.

## 8. Ajustes e manutenção

| Grupo | O que há |
|---|---|
| **IAs e modelos** | Um card por provedor (**Modelos**, **Usar**), IAs personalizadas (**➕ Adicionar outra IA**), troca automática e **✅ Testar modelos**. |
| **Como o agente trabalha** | Leitura automática, autoverificação, resumo automático, envio de skills sem perguntar, tamanho dos apps, skills e gerador de imagens. |
| **Dados e backup** | Quantidade de chats, proteção do armazenamento, **Exportar backup** e **Importar backup**. |
| **Central de APIs** | Gerenciar aprovações de conectores por projeto: ver, aprovar e revogar. Exige o binding `CONNECTORS` no Cloudflare. |
| **Avançado** | GitHub Actions, **📊 Teste das IAs**, **Últimos erros**, aparelhos conectados e **Sair deste aparelho**. |

### Central de APIs

1. Entre no PocketCode e abra **Ajustes → Central de APIs → Gerenciar aprovações**.
2. Escolha **Aprovar conector**, informe um ID estável para o projeto (letras minúsculas, números e hífens; 3 a 50 caracteres) e selecione o conector e as operações necessárias.
3. Escolha acesso privado ou público. Para acesso público, informe a origem HTTPS exata do site publicado, sem caminho ou barra final.
4. Leia o resumo e confirme. A IA não aprova nem conecta serviços por conta própria.
5. Use **Ver aprovações** para conferir e **Revogar conector** para retirar a autorização.

O catálogo executável atual oferece **Open-Meteo → previsão**, sem chave e somente leitura, **Wikipédia → resumo**, sem chave e somente leitura, e **Freesound → buscar**, somente privado e com chave no servidor. A integração publicada usa o gateway do PocketCode; não coloque chaves no código do jogo. A configuração do KV `CONNECTORS` é feita no painel do Cloudflare e deve ser separada do KV `LOCK`. Se a Central mostrar indisponibilidade (503), confira esse binding. Os contratos e exemplos completos estão em [Central inteligente de APIs](apis-conectores.md).

**Escolher um bom modelo:** abra o menu de modelos e toque em **✅ Testar todos** (o progresso fica na folha; pode fechar, o teste continua). Modelos com ✅ responderam; *sem cota no último teste* indica que a cota grátis acabou ou não existe para aquele modelo. O **🧾 Último teste** na lista mostra quantos responderam e o erro de quem falhou.

## 9. Tarefas no Cloudflare e no GitHub

### 9.1 Adicionar ou trocar um segredo

1. No painel do Cloudflare: **Workers & Pages → (seu projeto) → Settings → Variables and Secrets → Add**.
2. Tipo **Secret**; nome exatamente como o app indica (ex.: `PIXABAY_API_KEY`); cole o valor; **Save**.
3. Publique de novo: **Deployments → última publicação → ⋯ → Retry deployment**.
4. No app: **Ajustes → ↻ Atualizar app**.

> Um segredo novo **só vale depois de uma publicação nova** (passo 3). Esse é o motivo mais comum de "configurei e não funcionou".

### 9.2 Renovar o token do GitHub

O app avisa quando faltam 14 dias para o token vencer.
1. No GitHub: **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Dê acesso aos repositórios que o app usa (ou **All repositories**, se for criar repositórios pelo app) e as permissões: **Contents, Pull requests, Pages, Actions e Workflows** (leitura e escrita). Para criar repositórios, também **Repository creation** (leitura e escrita). Para apagar repositórios pelo modo **🗂️ Repositórios**, também **Administration** (leitura e escrita). Nesse modo você cria um repositório inteiro a partir de um ZIP do celular e apaga os que não usa mais (com o nome completo digitado para confirmar); os repositórios que já existiam são protegidos e não podem ser excluídos pelo app, só pelo site do GitHub — apagar arquivos e pastas dentro deles continua normal.
3. Copie o token e troque o segredo `GITHUB_TOKEN` no Cloudflare (seção 9.1).

### 9.3 Ver o que aconteceu no GitHub Actions

No GitHub, abra o repositório → aba **Actions** → toque na execução. O passo com ❌ mostra a mensagem de erro. Esse é o lugar certo para entender falhas de vídeo, de narração e da verificação de código.

## 10. Solução de problemas

Cada item traz o **sintoma** (o que você vê), a **causa provável** e a **solução**.

### 10.1 Acesso e conexão

| Sintoma | Causa provável | Solução |
|---|---|---|
| "Senha incorreta." | Senha diferente de `APP_PASSWORD`. | Confira maiúsculas e espaços. Se esqueceu, troque o segredo no Cloudflare e faça Retry deployment. |
| "Muitas senhas erradas seguidas…" (429) | Limite de tentativas do KV `LOCK`. | Espere (15 min na 1ª vez, mais se insistir). Não adianta tentar de novo antes. |
| "App bloqueado: toque em Entrar…" | A sessão acabou (30 dias) ou foi encerrada. | Ajustes → linha Conexão → **Entrar**. |
| "Defina o segredo APP_PASSWORD no Cloudflare…" | O segredo não existe ou a publicação é anterior a ele. | Crie o segredo e faça Retry deployment. |
| "Proxy /api não respondeu (código …)" | Publicação quebrada, sem a pasta `functions/` ou Cloudflare instável. | Veja *Deployments* no Cloudflare; refaça a última publicação que funcionava (⋯ → Rollback). |
| O app parece antigo depois de uma atualização | Cópia guardada pelo navegador. | Ajustes → **↻ Atualizar app**. Persistindo: limpe os dados do site (faça backup antes). |

### 10.2 Inteligência artificial

| Sintoma | Causa provável | Solução |
|---|---|---|
| Erro com "quota", "429", "rate limit" ou "RESOURCE_EXHAUSTED" | Cota grátis do modelo acabou (por minuto ou por dia). | Espere alguns minutos, troque de modelo (menu de modelos → um com ✅) ou de provedor. A troca automática tenta outro provedor sozinha. |
| *sem cota no último teste* em vários modelos | A conta não tem plano grátis para eles. | Use os que têm ✅. A OpenAI não tem plano grátis: precisa de crédito pago. |
| "A IA terminou sem escrever nada…" | Bloqueio de conteúdo, limite ou modelo sobrecarregado. | Reformule o pedido ou troque de modelo. O motivo dado pelo provedor aparece na mensagem. |
| Resposta parou no meio (✂️ incompleto) | Limite de tamanho da resposta ou queda de conexão. | Toque em **▶ Continuar resposta**. Para arquivos grandes, peça em partes. |
| Demora muito para começar | Modelo que "raciocina" antes de responder. | Normal: o app espera o tempo que for preciso. Para pedidos simples, use um modelo mais rápido (⚡ no menu). |
| "Domínio … não liberado" (IA personalizada) | Endereço errado (do site, não da API) ou domínio fora da lista. | Use o endereço da API (ex.: `https://api.openai.com/v1`). Se o domínio for mesmo outro, crie `CUSTOM_HOSTS` com ele. |
| "Falta o segredo CUSTOM_…_KEY" | A chave da IA personalizada não foi cadastrada. | Crie o segredo com o nome exato mostrado no card e faça Retry deployment. |

### 10.3 GitHub

| Sintoma | Causa provável | Solução |
|---|---|---|
| "GitHub: Bad credentials" | Token errado, apagado ou vencido. | Gere outro (seção 9.2) e troque `GITHUB_TOKEN`. |
| "GitHub: Resource not accessible…" | O token não tem a permissão ou não enxerga o repositório. | Edite o token no GitHub: inclua o repositório e as permissões listadas na seção 9.2. |
| "GitHub: Not Found" ao abrir um repositório | Nome errado ou repositório fora do alcance do token. | Confira `dono/nome`; libere o repositório no token. |
| "o token do GitHub não tem permissão para Actions" | Faltam **Actions** e **Workflows**. | Acrescente as duas permissões ao token. |
| "…limite de pedidos do GitHub…" | Muitas chamadas em pouco tempo. | Espere alguns minutos. |
| Desfazer commit recusado | Já existem commits mais novos na branch. | Desfaça pelo GitHub (revert) ou corrija com um novo pedido à IA. |

### 10.4 Código, prévia e verificação

| Sintoma | Causa provável | Solução |
|---|---|---|
| Faixa vermelha na prévia | Erro de JavaScript no app gerado. | **Pedir à IA para corrigir** envia o erro ao chat. |
| Jogo Phaser sem imagens ou sons na prévia | O arquivo pode não estar na branch ativa, exceder os limites da prévia ou ser carregado por um caminho dinâmico que não foi reconhecido. | Confira o caminho relativo ao `index.html` do jogo, envie os recursos para a branch e abra a prévia novamente. Se o caminho for dinâmico, teste também no site publicado. |
| Prévia em branco, sem erro | Arquivo CSS/JS não carregado ou caminho errado no HTML. | Confira os `<script src>` e `<link>` do `index.html`; peça à IA para revisar os caminhos. |
| "Não encontrei esse trecho" (patch) | A IA citou um texto que não existe no arquivo. | **🔁 Pedir os trechos de novo**; depois da 3ª tentativa, use **⋯ → 📝 Editar na mão** na aba Arquivos. |
| Autoverificação repetindo o mesmo erro | A IA não conseguiu corrigir em 2 tentativas. | Leia o erro, descreva o problema com mais contexto (seção 12) ou corrija na mão. |
| "▶ Rodar verificação" diz que falta o workflow | O repositório não tem `.github/workflows/pocketcode.yml`. | Ajustes → Avançado → **📄 Criar workflow modelo**, aceite o PR e use branches criadas depois disso. |
| Verificação ❌ | Erro de sintaxe ou teste falhando. | Leia o trecho do log no chat; **🔧 Pedir à IA para corrigir**. |

### 10.5 Vídeo

| Sintoma | Causa provável | Solução |
|---|---|---|
| Aviso "O repositório … não existe" | `meus-videos` ausente ou fora do token. | Crie o repositório público com o modelo e libere-o no token. |
| Números marcados *fora da tabela* | A IA falou um número sem fonte. | **🔧 Corrigir com a IA**; ou ajuste o texto com **✏️ Pedir uma mudança**. |
| "Não achei nas fontes" | O dado não existe nas fontes liberadas. | *Seguir sem isso*, *Procurar em outra fonte* ou **✍️ Eu tenho esse dado**. |
| Tema sem números | O assunto não tem estatísticas. | Use **✍️ Fazer como roteiro livre**. |
| "Perdi a conexão com o GitHub…" | Celular sem internet ou app minimizado. | **Continuar acompanhando**: o vídeo segue sendo feito no GitHub. |
| "Não deu certo" ao gerar | Falha no Actions (narração, render). | Veja o passo ❌ na aba Actions do `meus-videos` (seção 9.3). Falhas de rede costumam passar ao tentar de novo. |
| Cena sem foto | Nenhuma foto com licença livre para o termo. | **🔎 Procurar foto** com outro termo, em inglês, ou outra fonte. |
| Aba Pixabay não aparece | Falta `PIXABAY_API_KEY` ou a publicação nova. | Crie o segredo e faça Retry deployment. |
| Sons de ambiente com erro de segredo | Falta `FREESOUND_API_KEY`. | Mesmo procedimento. |
| Trilha alta ou baixa demais | Volume da trilha. | Ajuste em **Volume da trilha** e use **▶ Testar com a voz**. |
| Storyboard sumiu | Storyboards não aprovados são apagados após 3 dias. | Gere de novo a partir do roteiro. |

### 10.6 Dados no aparelho

| Sintoma | Causa provável | Solução |
|---|---|---|
| Chats sumiram | Dados do site apagados ou outro navegador. | **Importar backup** (Ajustes → Dados e backup). |
| Aviso de armazenamento cheio | Espaço do navegador esgotado. | Apague chats antigos, faça backup; em *Dados e backup*, toque em **Pedir proteção**. |
| Imagem gerada não aparece mais | Só as 30 mais recentes ficam no aparelho. | Gere de novo ou salve no GitHub (☁️) as que quiser manter. |
| Imagem: "cota do dia acabou" | Limite grátis do Cloudflare (10.000 neurons). | Volta às 00:00 UTC (21h em Brasília). |

## 11. Onde encontrar a causa de um erro

1. **A própria mensagem** no chat ou no aviso: quase sempre diz o que faltou.
2. **Ajustes → Avançado → Últimos erros**: os 20 erros mais recentes que não apareceram na tela, com data e local.
3. **Ajustes → Avançado → 📊 Teste das IAs**: taxa de sucesso, tempos e tipos de erro por modelo.
4. **GitHub → Actions**: falhas de vídeo, narração, verificação e da publicação do app.
5. **Cloudflare → Deployments**: se a publicação mais recente falhou ou se o segredo foi salvo depois dela.

## 12. Como pedir ajuda a uma IA

Modelos gratuitos e menores respondem bem quando o pedido é **curto, concreto e completo**. Eles não conhecem este app, não veem a sua tela e têm pouca memória de contexto. O objetivo é entregar a eles exatamente o que precisam, nada a mais.

### 12.1 O que reunir antes de perguntar

1. **O que você tentou fazer**, numa frase.
2. **O que aconteceu**: a mensagem de erro **copiada exatamente** (toque longo para copiar, ou 📋 Copiar na mensagem).
3. **Onde aconteceu**: tela e botão (ex.: "modo Vídeo, depois de tocar em Aprovar").
4. **O trecho envolvido**: só o arquivo ou a função relacionada, não o projeto inteiro.
5. **O que já tentou**, para a IA não repetir a mesma sugestão.

> **Nunca cole** senhas, tokens, chaves de API ou o conteúdo dos segredos do Cloudflare. Se o texto tiver algo assim, apague antes de enviar.

### 12.2 Modelo de pedido

```
Contexto: app web em JavaScript (sem build), arquivo js/jogo.js.
Objetivo: o personagem deve pular quando toco na tela.
Problema: ao tocar, nada acontece. Erro no console:
"TypeError: Cannot read properties of null (reading 'addEventListener') em jogo.js:12"
Já tentei: conferir o id do canvas no index.html.
Pedido: explique a causa em 2 frases e me mande SÓ o trecho que muda,
com 3 linhas antes e 3 depois para eu achar onde colar.
```

### 12.3 Boas práticas com modelos mais simples

- **Um problema por vez.** Se houver três erros, resolva o primeiro e só então pergunte do segundo.
- **Peça só o que muda.** "Mande apenas o trecho alterado" evita respostas cortadas e cópias erradas.
- **Defina o formato da resposta.** "Responda em até 5 passos numerados" ou "só o código, sem explicação".
- **Divida tarefas grandes.** Primeiro a estrutura (HTML), depois o estilo (CSS), depois o comportamento (JS).
- **Dê exemplos de entrada e saída** quando o problema for de lógica ("com 3 cartas iguais, deveria somar 10 pontos e soma 0").
- **Peça para a IA confirmar o entendimento** antes de escrever código longo: "Antes de responder, resuma o problema em uma frase."
- **Valide a resposta:** aplique numa branch com **Branch + PR**, veja a **prévia** e o **diff** antes de aceitar.
- **Se a resposta vier errada**, não repita o mesmo pedido: diga o que deu errado com a sugestão e cole o novo erro.

### 12.4 Pedidos prontos para situações comuns

- **Erro na prévia:** "Este app mostra o erro abaixo ao abrir. Arquivo: `<nome>`. Erro: `<cole>`. Corrija e mande só as linhas que mudam."
- **Patch que não encaixa:** "Seu trecho não existe no arquivo. Este é o trecho real (linhas 40 a 60): `<cole>`. Refaça a alteração com base nele."
- **Workflow do GitHub falhou:** "O GitHub Actions falhou no passo `<nome do passo>`. Log: `<cole as últimas 30 linhas>`. Qual é a causa e o que devo mudar?"
- **Erro de configuração:** "No Cloudflare Pages, o app diz `<mensagem>`. Já criei o segredo `<nome>`. O que falta?" (Resposta mais comum: fazer **Retry deployment**.)

## 13. Glossário rápido

| Termo | Significado |
|---|---|
| **Repositório** | Pasta de projeto no GitHub. |
| **Branch** | Linha de trabalho do repositório; a principal costuma ser `main`. |
| **Commit** | Um salvamento com mensagem. |
| **Pull Request (PR)** | Pedido para juntar uma branch à principal, depois de revisar. |
| **Merge** | A junção de um PR. |
| **Deploy / publicação** | Colocar a versão nova do app no ar. |
| **Segredo** | Valor guardado no Cloudflare que o navegador nunca vê. |
| **Workflow / Actions** | Tarefas automáticas que o GitHub roda na nuvem. |
| **Release** | Página do GitHub com arquivos para baixar (os vídeos prontos). |
| **Cota** | Quantidade de uso grátis de um serviço por minuto ou por dia. |
| **Token (GitHub)** | Chave de acesso que permite ao app agir na sua conta, com permissões limitadas. |
| **Token (IA)** | Pedaço de texto contado pela IA (cerca de 4 caracteres). |

---

[← README](../README.md) · [Documentação técnica](README.md)
