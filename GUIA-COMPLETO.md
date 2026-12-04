# PocketCode AI: guia completo

> Guia detalhado de instalação, configuração, segurança e limitações. Para uma visão geral, veja o [README](README.md); para o uso do dia a dia e a solução de problemas, o [Guia de uso](docs/guia-de-uso.md).

Agente de código **feito para o navegador do celular**. Você descreve o que quer, a IA gera os arquivos e o app os envia ao GitHub (commit direto ou Pull Request). Tudo se configura pelo próprio navegador, sem computador. Os projetos criados ficam em um repositório separado e podem ser publicados com o GitHub Pages.

As chaves de API e o token do GitHub ficam como segredos no Cloudflare e nunca chegam ao navegador.

## Como funciona

```
Celular (index.html)  ──►  Cloudflare Pages Functions (/api/*)  ──►  GitHub API
                                                                 └─►  APIs de IA
```

- **Cloudflare Pages** hospeda só o PocketCode: a interface (`index.html`, `css/style.css`, os arquivos da pasta `js/`) e o proxy seguro (`functions/api/[[path]].js`, que usa as partes de `functions/_proxy/`). Cada commit neste repositório refaz o deploy.
- **GitHub** guarda os projetos que a IA cria; o **GitHub Pages** publica esses projetos.

## O que o app faz
- **Chat com a IA** em tempo real, com histórico por repositório e vários chats por projeto, **🔍 busca nas mensagens** e **📊 gasto por chat** (tokens aproximados) na aba Chats.
- **🎤 Ditado por voz** e **compartilhar para o PocketCode** (texto ou erro de outro app cai na caixa de mensagem, com o app instalado).
- **📚 Skills**: manuais em `.pocketcode/skills/` do repositório que ensinam a IA a fazer algo do seu jeito (ex.: "como faço vídeos", "padrão dos meus jogos"). Ela recebe só a lista e lê o manual quando o pedido tem a ver. Peça "crie uma skill que…" ou veja em Ajustes → Como o agente trabalha → 📚 Skills.
- **🧾 Console na prévia**: o que o app gerado escreve no console aparece no botão 🧾 da prévia.
- **💭 Pensando e ✍️ Escrevendo**: enquanto a IA responde, o código não aparece cru no chat: vira uma linha **✍️ Escrevendo arquivo… N linhas**; toque para acompanhar o código chegando. Modelos que raciocinam antes de responder (DeepSeek R1, Qwen e outros do Groq/OpenRouter) mostram **💭 Pensando…**; no fim vira **💭 Raciocínio**, fechado, e dá para tocar e ler o que a IA pensou. O raciocínio fica salvo no chat, mas não é reenviado à IA. O Gemini não manda o raciocínio, então nele só aparece o ✍️.
- **Entrega de código por cards**: commit direto, Pull Request, vários arquivos num commit, ver mudanças (diff), prévia do app antes de enviar, desfazer commit e aceitar (merge) o PR.
- **Memória do projeto (`PROJETO.md`)**: se existir um `PROJETO.md` na raiz do repositório ativo, o app o lê a cada pedido e o entrega à IA. A IA pode propor criar ou atualizar o arquivo; você revisa e aprova por Pull Request.
- **Resumo do chat no `PROJETO.md`**: no **⋯** de cada chat, **📝 Resumir no PROJETO.md** pede à IA que proponha a atualização da memória do projeto com o que foi decidido na conversa; você revisa em **🔍 Ver mudanças** e aprova por Pull Request. Só quando você pedir.
- **A IA escolhe o que ler**: o app envia à IA a lista de arquivos do repositório e ela pede os que precisa; o app busca e continua sozinho, em até 3 rodadas por mensagem, com botão **⏹ Parar**.
- **🔁 Até terminar**: ligue o chip **🔁 Até terminar** acima da caixa de texto e peça a tarefa. A IA trabalha sozinha em rodadas: entrega os arquivos, o app faz o commit numa branch própria (`ai/tarefa-…`), roda a autoverificação e devolve o resultado para ela corrigir ou continuar, até ela dizer que terminou (no máximo 8 rodadas, com até 3 arquivos por resposta para não ser cortada). Depois de cada entrega vem sempre uma **rodada de revisão**: a IA relê o pedido e o código procurando problemas, porque a autoverificação só confere se a página abre sem erro de JavaScript (não testa controles, toque nem aparência). Ela só pode concluir numa resposta sem arquivos. Se uma resposta é cortada no meio de um arquivo, o app envia os que chegaram inteiros, diz à IA qual faltou e lista o que já está na branch; depois de 3 cortes seguidos, para. No fim aparece um **Pull Request** com botões para aceitar ou fechar; nada entra na sua branch sem você aceitar. Arquivos sensíveis (`.github/`, `package.json`, `functions/`…) nunca são enviados nesse modo. Se a IA só responder (sem arquivos), fica uma resposta normal. O ⏹ para no meio e abre o PR do que já foi feito.
- **📋 Lista de tarefas ao vivo**: no modo Até terminar, cada resposta começa com a lista de etapas (✅ feita, ⏳ fazendo, ⬜ a fazer), que aparece enquanto a IA ainda escreve.
- **⚡ Comandos seus**: toque em **⚡ Criar comando** (acima da caixa de texto), dê um nome (ex.: `deploy`) e o texto que vai para a IA. Depois, o chip vira **⚡ Comandos**: ele abre a lista de todos os seus comandos, em **ordem alfabética**. Toque num comando para **Usar** (põe o texto na caixa), **⭐ Favoritar**, **Editar** ou **Apagar**. Os favoritos ficam **na frente** da lista, também em ordem alfabética. O comando também funciona digitado: `/deploy` ou `/deploy na pasta jogo` (o resto vai junto); no chat aparece o que você digitou. Ficam só neste aparelho (até 20); valem também no Chat livre.
- **🧠 Resumo automático de conversa longa**: a IA só recebe as últimas 20 mensagens. Quando a conversa passa disso, antes de enviar o app pede à IA um resumo curto do começo (objetivo, decisões, arquivos, pendências) e manda junto, então o começo não se perde. Gasta uma resposta a mais mais ou menos a cada 3 mensagens suas nessa fase. Dá para desligar em **Ajustes** → *Como o agente trabalha*.
- **🗑 Apagar várias branches de uma vez**: no seletor de branch do topo → **🗑 Apagar branches…**. Toque para marcar (☑) uma ou várias, ou use o filtro (ex.: `ai/`) e **Marcar todas**. A lista mostra quais são da IA e quais têm PR aberto (o PR é fechado sem aceitar). A branch principal e a ativa não aparecem.
- **Proteção da raiz (Até terminar)**: num repositório de vários apps (página inicial do PocketCode na raiz, ou apps em pastas), o modo recusa arquivos de app na raiz e nunca substitui o `index.html`/`README.md` da página inicial. A IA recebe o aviso e refaz o app numa pasta própria. Num repositório de um app só, a raiz continua valendo. O card final do modo tem **👁 Ver prévia** da branch, ao lado de Aceitar e Fechar.
- **Arquivos que ficaram só no chat**: se a IA criou um app e você ainda não enviou ao GitHub, ela continua enxergando esses arquivos. Eles aparecem numa lista à parte, e o `ler` devolve a versão do chat. No modo 🔁 Até terminar, o resto desse app vai junto para a branch de trabalho, e o PR sai com o app inteiro. Um `.js` novo que nenhum HTML carrega conta como problema: a IA precisa incluir o `<script>`.
- **Respostas da IA mais robustas**: o app lê os blocos de código linha a linha. Bloco que a IA esqueceu de fechar, README com exemplos de código dentro e crases no meio do código não bagunçam mais a resposta. Resposta cortada mostra o arquivo incompleto como código, marcado ✂️ incompleto, sem botão de commit. Raciocínio que alguns modelos mandam sem o `<think>` de abertura vai para o 💭, e o resumo do raciocínio do Gemini também. Quando a IA termina sem escrever nada, o aviso diz o motivo que o provedor deu (bloqueio, limite, etc.).
- **🔍 Busca no código**: em vez de adivinhar qual arquivo abrir, a IA pode pedir uma busca ("onde está a função de pulo?"). O app procura o texto nos arquivos da branch e devolve as linhas encontradas, com o arquivo e o número da linha; depois ela lê só os arquivos certos. A busca e a leitura dividem as mesmas 3 rodadas. Dá para desligar na aba **Ajustes** → *Como o agente trabalha*.
- **Autoverificação**: depois que a IA entrega HTML, CSS ou JavaScript, o app roda o app numa prévia escondida, captura os erros de JavaScript e pede a correção à IA, em até 2 correções, mostrando o progresso no chat, com botão **⏹ Parar**. Dá para desligar na aba **Ajustes** → *Como o agente trabalha*.
- **Verificação por GitHub Actions**: o app dispara um *workflow* (roteiro de tarefas que o GitHub roda na nuvem) no repositório, acompanha e mostra o resultado no chat: testes, lint e build se o app tem `package.json`, ou a conferência de sintaxe dos arquivos `.js` se não tem. Se falhar, **🔧 Pedir à IA para corrigir** manda o erro à IA. O botão **▶ Rodar verificação** aparece nos Pull Requests. Veja *Configuração → 4*.
- **Alterações em trechos (patch)**: a IA manda só o que muda, em vez do arquivo inteiro. Se o trecho não bate, o app mostra o motivo (qual alteração, quantas vezes aparece ou qual linha difere) e, ao tocar em **🔁 Pedir os trechos de novo**, manda à IA o texto real de mais linhas ao redor, em até 3 tentativas (±12 linhas, ±40 linhas e, por último, o arquivo inteiro).
- **Modos** (primeiro botão do cabeçalho): 🧑‍💻 Código, 💬 Chat livre (sem GitHub, com prévia de páginas, jogos e cenas 3D em HTML), 🎬 Vídeo (vídeos com dados públicos, fotos do Wikimedia, Pixabay e NASA, sons do Freesound, trilhas, legendas e efeitos, renderizados no GitHub Actions) e 🎨 Mídia (imagens e narrações).
- **📐 Tamanho dos apps** (botão na fileira acima da caixa de mensagem, também no Chat livre): escolha uma vez como a IA deve dimensionar páginas e jogos — **Celular** (padrão: cabe na largura da tela, sem rolar para o lado), **Tela cheia**, **Retrato 9:16**, **Paisagem 16:9** ou **Livre** (a IA decide). Fica salvo no aparelho e vale para os próximos pedidos; se a mensagem pedir outro tamanho, vale a mensagem.
- **Avisos rápidos** no rodapé somem sozinhos e têm **✕** para fechar na hora.
- **⛶ Tela cheia na prévia**: o botão ao lado de *Fechar prévia* esconde a barra da prévia e as barras do celular, deixando só o app; para sair, toque no **✕** do canto ou use o gesto de voltar. Não aparece onde o navegador não permite (ex.: iPhone).
- **Gerar imagem** pelo Cloudflare Workers AI (grátis por dia, o padrão) ou pelo Gemini ("Nano Banana", só com faturamento ligado no Google; se ele recusar, a imagem sai pelo Cloudflare), com download ou salvamento no repositório. Escolha em Ajustes → Como o agente trabalha → Gerador de imagens.
- **Repositórios, branches, PRs e arquivos** (renomear, editar na mão, apagar) direto pelo app.
- **Site (GitHub Pages)**: página inicial com os apps e **app instalável** na tela inicial (PWA, com modo offline).
- **Várias IAs**: Gemini, Groq, OpenRouter e outras que você cadastra em **➕ Adicionar outra IA**, nos formatos **OpenAI** (DeepSeek, xAI, Mistral, Together, Ollama, Azure…), **Anthropic (Claude)**, **Google Gemini** e **Cohere**, com escolha de como a chave é enviada e uma central inteligente que ordena reservas pelo histórico local de sucesso, velocidade, testes aprovados e janela de contexto; você mantém a escolha manual do provedor principal.
- **Menu de modelos**: toque no topo (provedor/modelo) → **Trocar o modelo**, ou em **Modelos** no card da IA (aba Ajustes). Os que servem para conversar aparecem primeiro, com etiquetas: **em uso**, **✅ testado**, **livre**, **pago** (OpenRouter), **livre com limite** (Groq), **sem cota no último teste** e **não respondeu: …** (falhou no último teste por outro motivo, como servidor sobrecarregado ou tempo esgotado; costuma ser passageiro, teste de novo mais tarde). Sem etiqueta = ainda não testado. Voz, imagem, vídeo e embeddings ficam em **Mostrar todos**. **✅ Testar todos** testa a lista (no OpenRouter, só os livres) e marca quem respondeu e quem está sem cota; cada teste gasta uma resposta da cota. Tocar num modelo escolhe e testa; também dá para digitar o nome e Enter.
- **📊 Painel de teste das IAs** (aba **Ajustes** → *Avançado*): cada resposta do chat é registrada só no seu aparelho (modelo, tempo até o primeiro texto, tempo total, tipo de erro, se foi cortada, se o patch bateu e o resultado da autoverificação) e a aba mostra um resumo por modelo, com **Exportar** e **Limpar**. Serve para comparar as IAs gratuitas.
- **Backup dos chats** com lembrete.

Cada recurso em detalhe, a estrutura do código, as rotas do proxy e o guia para quem for continuar o projeto estão na pasta [docs/](docs/README.md) (o [ARQUITETURA.md](ARQUITETURA.md) é o índice).

## Como usar o PocketCode: passo a passo para iniciantes

Esta seção ensina a usar os recursos pela tela do celular. Não é necessário saber programação para conversar com a IA, revisar uma prévia ou criar um vídeo. Alguns recursos avançados dependem de integrações configuradas no GitHub e no Cloudflare; quando houver essa exigência, ela será indicada.

### 1. Primeiro acesso e preparação

1. Abra o endereço do PocketCode no navegador. Se aparecer a tela **Senha do app**, digite a senha configurada em `APP_PASSWORD` no Cloudflare e toque em **Entrar**.
2. No menu do navegador, use **Instalar app** ou **Adicionar à tela inicial**. Isso cria um atalho que abre o PocketCode como aplicativo. A instalação não é obrigatória.
3. Abra a aba **Ajustes**:
   - Em **Conexão**, confirme que a sessão está ativa.
   - Em **GitHub**, toque em **Testar** e confira se aparece sua conta.
   - Em **IAs e modelos**, confira qual provedor e modelo estão selecionados.
4. No modo Código, use um repositório separado para os projetos que vai criar, como `meus-apps`. Não escolha o repositório do próprio PocketCode.
5. Faça um primeiro backup em **Ajustes → Dados e backup → Exportar backup**. Repita de tempos em tempos.

**Dica:** se o app acabou de receber uma atualização e ainda mostrar a versão anterior, abra **Ajustes** e toque em **↻ Atualizar app**.

### 2. Conhecendo a tela

| Área | Onde fica | Para que serve |
|---|---|---|
| **Botão de modos** | Primeiro botão do cabeçalho | Alterna entre Código, Chat livre, Vídeo e Mídia. |
| **Repositório e branch** | Botão grande do cabeçalho no modo Código | Escolhe o projeto do GitHub e a linha de trabalho. |
| **IA e modelo** | Lado direito do cabeçalho | Escolhe o provedor e o modelo que responderá. |
| **Abas inferiores** | Rodapé | Abre as áreas do modo atual. |
| **Atalhos** | Fileira acima da caixa de mensagem | Tamanho dos apps, Skills, Missão, Até terminar e Comandos. |
| **＋** | À esquerda da caixa de mensagem | Anexa imagem/arquivo ou abre ferramentas disponíveis naquele modo. |
| **Caixa de mensagem** | Parte inferior | Escreve o pedido. A seta envia; ⏹ interrompe uma resposta em andamento. |

No modo Código, as abas são **Agente**, **Chats**, **Arquivos** e **Ajustes**. No Vídeo, são **Criar**, **Vídeos**, **Fontes** e **Ajustes**. Na Mídia, são **Criar**, **Galeria** e **Ajustes**.

### 3. Modo Código: criar e modificar projetos

O modo Código é o espaço para trabalhar em arquivos guardados no GitHub. Você explica o que deseja em português; a IA lê os arquivos necessários e apresenta as mudanças para revisão.

#### 3.1 Escolher projeto e branch

1. Toque no botão grande do cabeçalho.
2. Escolha um repositório da lista ou digite `dono/nome`.
3. Escolha a branch em que quer trabalhar. A branch principal costuma se chamar `main`.
4. Para criar um projeto novo, use **+ Criar novo repositório**, se essa opção estiver disponível e o token tiver permissão.

**O que significam esses nomes?** Repositório é a pasta do projeto no GitHub. Branch é uma linha de trabalho separada. Assim, você pode experimentar mudanças sem mexer imediatamente na versão principal.

#### 3.2 Fazer um pedido claro

1. Abra a aba **Agente**.
2. Se a IA precisar consultar arquivos específicos, abra **Arquivos** e marque os itens. Se não marcar nada, a leitura automática pode buscar os arquivos de que ela precisar.
3. Escreva o que quer fazer. Diga o objetivo, a tela ou arquivo envolvido e o comportamento esperado.
4. Toque em **➤ Enviar**. A resposta aparece aos poucos; enquanto ela trabalha, o botão vira **⏹**.

Exemplo de pedido:

> Crie um jogo da memória com 12 cartas na pasta `memoria/`. Precisa funcionar no celular, mostrar a quantidade de tentativas e ter um botão para recomeçar.

Você também pode anexar uma imagem pelo **＋** para mostrar uma referência visual ou pedir que a IA explique o que aparece nela.

#### 3.3 Entender os cards de arquivo

Quando a IA cria ou altera um arquivo, ele aparece em um card. Os botões mais importantes são:

| Botão | O que acontece |
|---|---|
| **👁 Ver prévia** | Abre uma versão de teste em uma área isolada. Não publica nem salva no GitHub. |
| **🔍 Ver mudanças** | Mostra a diferença entre o arquivo atual e o novo. |
| **Fazer Commit na Branch** | Salva a mudança diretamente na branch escolhida. |
| **🔀 Branch + PR** | Cria uma branch separada e um Pull Request para revisão. |
| **↩ Desfazer este commit** | Cria uma nova alteração que reverte o commit, quando não há commits mais novos que impeçam a operação. |

Para iniciantes, a opção mais cuidadosa é **🔀 Branch + PR**. Assim, a mudança fica separada e pode ser revisada antes de entrar na branch principal.

#### 3.4 Revisar a prévia e o diff

- Na **prévia**, teste os botões e navegue pela página como faria normalmente. Ela roda isolada e não tem acesso aos dados do PocketCode.
- Se aparecer uma faixa vermelha com erro, toque em **Pedir à IA para corrigir** e confira a nova versão.
- Em **🔍 Ver mudanças**, verde indica conteúdo adicionado e vermelho indica conteúdo removido.
- Se a prévia tiver o botão **🧾 Console**, abra-o para ver mensagens e erros escritos pelo app que está sendo testado.
- O **🔍 Inspetor** permite tocar em um elemento da prévia, experimentar cores, tamanho, espaçamento e largura, e enviar os valores à IA com **Pedir alteração à IA**. Os estilos experimentais não são salvos sozinhos: a IA precisa alterar os arquivos de origem.

A prévia é uma ajuda, não uma garantia de que tudo está perfeito. Teste também os principais controles do projeto.

#### 3.5 Commit, Pull Request e merge

- **Commit** é um salvamento com uma mensagem.
- **Pull Request (PR)** é uma proposta para juntar uma branch à outra.
- **Merge** é a ação de aceitar essa proposta e juntar as mudanças.

Fluxo recomendado:

1. Gere os arquivos e abra a prévia.
2. Leia o diff e os avisos.
3. Toque em **🔀 Branch + PR**.
4. Abra o PR e confira os arquivos alterados.
5. Se houver **▶ Rodar verificação**, use-o para executar os testes disponíveis no GitHub Actions.
6. Só depois de revisar tudo toque em **Aceitar (merge)**. Se não quiser a mudança, use **Fechar sem aceitar**.

**Atenção aos arquivos sensíveis:** mudanças em workflows, configurações de publicação, `functions/`, dependências e arquivos de segredo podem alterar o funcionamento ou a segurança do projeto. Se aparecer o aviso **⚠️ Arquivo sensível** e você não pediu aquela alteração, não aceite o commit ou PR.

#### 3.6 Alterar só um trecho de um arquivo

Em arquivos existentes, a IA pode sugerir uma alteração pequena em vez de enviar o arquivo inteiro. Toque em **🔧 Preparar alteração** para aplicar o trecho. Se o texto não encaixar, leia o diagnóstico e use **🔁 Pedir os trechos de novo**. Depois de preparar, revise a prévia e o diff como faria com um arquivo normal.

#### 3.7 Usar Missão, Equipe híbrida e Até terminar

Esses recursos ajudam em tarefas maiores, mas deixam a IA trabalhar com mais autonomia. Leia o plano e revise o resultado antes de aceitar qualquer PR.

- **🎯 Modo Missão:** ligue o chip **Missão** e descreva um objetivo grande. Primeiro a IA apresenta um plano com etapas e critérios de conferência. Leia o plano e toque em **Aprovar e executar** para começar. Se não concordar, toque em **Cancelar missão**; a execução não começa.
- **🤝 Equipe híbrida:** peça uma tarefa que se beneficie de diferentes especialidades. A IA sugere papéis, como arquitetura, desenvolvimento, revisão, testes e segurança. Ajuste a equipe proposta e confirme para que os especialistas analisem seus pontos separadamente. A resposta principal reúne as conclusões; isso não substitui os testes do projeto.
- **🔁 Até terminar:** ligue o chip e descreva a tarefa e o resultado final esperado. A IA trabalha em várias rodadas numa branch própria, revisa o que produziu e apresenta um Pull Request quando terminar. O limite de rodadas existe para evitar trabalho infinito. Você ainda precisa revisar e aceitar o PR.

Missão e Até terminar são formas diferentes de organizar a autonomia. Não deixe de revisar arquivos, prévia, avisos e verificações só porque a IA concluiu as rodadas.

#### 3.8 Arquivos, histórico e site

- **Arquivos:** navegue pelas pastas, use a busca para encontrar um nome, marque arquivos para a IA ler e use o menu de cada arquivo para as ações disponíveis, como editar manualmente, renomear ou apagar.
- **Histórico de commits:** no menu da branch, abra **🕘 Histórico de commits** para comparar versões ou restaurar uma versão anterior. Restaurar cria um novo commit; não apaga o histórico.
- **Branches:** no seletor, alterne linhas de trabalho e consulte PRs abertos. A opção de apagar branches permite selecionar branches de trabalho, mas não mostra a branch principal nem a ativa.
- **Site (GitHub Pages):** na aba **Arquivos**, abra **Site**. Ative o GitHub Pages, gere a página inicial que lista os apps e, se quiser, torne um app instalável. O repositório precisa estar público para um site público.

### 4. Chat livre: conversar e criar sem GitHub

Use **botão de modos → 💬 Chat livre** quando quiser conversar, planejar, pedir explicações ou criar uma página, jogo ou experiência HTML sem escolher um repositório.

1. Abra o Chat livre.
2. Escreva sua pergunta ou descreva o que deseja criar.
3. Para criar uma página, peça explicitamente a estrutura, o visual e o comportamento.
4. Quando houver um bloco de código compatível, use **👁 Ver prévia** para experimentar e **⬇️ Baixar** para guardar o arquivo no aparelho.
5. Se quiser continuar um projeto no GitHub, mude para Código e escolha o repositório de destino.

O Chat livre não envia commits para o GitHub. As conversas e preferências continuam guardadas localmente no navegador.

### 5. Modo Vídeo: do tema ao vídeo pronto

O modo Vídeo monta um roteiro, confere dados quando você escolhe essa opção, gera narração e cenas e usa o GitHub Actions para renderizar o arquivo final. Ele exige que o repositório de vídeos esteja configurado; veja **Configuração → 4. Modo Vídeo**.

#### 5.1 Começar um vídeo

1. Troque para **🎬 Vídeo** e abra **Criar**.
2. Escolha o tipo:
   - **📊 Com dados públicos:** para estatísticas e números que precisam ser conferidos em fontes disponíveis.
   - **✍️ Roteiro livre:** para histórias, curiosidades, dicas e temas sem necessidade de pesquisa estatística. Informe os números que quiser usar; a opção de conferir datas na Wikipédia pode ser ligada quando disponível.
3. Descreva o assunto e o público. Exemplo: “Faça um vídeo vertical de aproximadamente um minuto explicando como funciona a energia solar para quem nunca estudou o assunto”.
4. Abra as seções da gaveta para ajustar duração, formato, voz, trilha, volume, legendas, imagens, tema, efeitos e opções do final.
5. Toque em **🔎 Buscar dados e escrever roteiro** ou **✍️ Escrever o roteiro**, conforme o tipo escolhido.

#### 5.2 Conferir os dados e o roteiro

Na revisão, não pule a tabela:

- Cada dado apresenta valor, fonte, link, data e indicação se foi conferido.
- Números da narração aparecem marcados como presentes ou ausentes da tabela.
- Se um número estiver fora da tabela, não aprove sem entender o motivo.
- Se o app não encontrar um dado, use **Seguir sem isso**, **Procurar em outra fonte** ou informe o dado com **✍️ Eu tenho esse dado** / **➕ Adicionar um dado meu**. Ao informar um dado, preencha fonte e data; ele ficará identificado como fornecido por você, não como confirmado automaticamente pela fonte.
- Use **✏️ Pedir uma mudança à IA** para ajustar a linguagem, a ordem ou as cenas.
- Para fotos, use **🔎 Trocar foto** ou **Procurar outra coisa**; para sons de ambiente, use **▶**, **🔎 Trocar som** ou **✖ Sem som**.
- Confira as aberturas sugeridas e o texto para postar, quando aparecerem.

Se a conferência encontrar inconsistências, o botão de aprovação pode ficar bloqueado. Use **🔧 Corrigir com a IA** e confira a nova revisão.

#### 5.3 Storyboard e renderização

1. Se a opção de storyboard estiver disponível e ativada, aprove para gerar primeiro o storyboard.
2. Veja a imagem de cada cena e use **▶ Ouvir esta cena** para escutar o trecho correspondente da narração.
3. Se estiver bom, toque em **✅ Ficou bom: gerar o vídeo**. Se precisar mudar, escolha **✏️ Mudar o roteiro**.
4. Se gerar diretamente, toque em **Aprovar e gerar o vídeo**.
5. Acompanhe os passos. O GitHub continua trabalhando mesmo se você fechar o app; ao voltar, use **Continuar acompanhando**.

A renderização pode levar alguns minutos. Não envie o mesmo pedido repetidamente enquanto uma execução ainda estiver em andamento.

#### 5.4 Usar e guardar o resultado

Quando terminar, a tela mostra o vídeo, a narração separada e os arquivos disponíveis no Release. Você pode baixar a narração, consultar as legendas, copiar o texto para postar e gerar outra versão com voz diferente. A aba **Vídeos** lista os resultados anteriores.

O botão **🗑** exclui o item correspondente do repositório de vídeos. Antes de confirmar, confira se escolheu a versão certa: a exclusão remove os arquivos associados àquela versão.

### 6. Modo Mídia: imagens, narração e galeria

#### 6.1 Gerar uma imagem

1. Troque para **🎨 Mídia** e abra **Criar → Imagem**.
2. Descreva o que quer ver: assunto, ambiente, estilo, enquadramento e detalhes importantes.
3. Toque em gerar e aguarde.
4. Quando a imagem aparecer, use as opções disponíveis para baixar ou guardar.

O gerador padrão é o Cloudflare FLUX, se estiver configurado. O Gemini também pode estar disponível conforme a configuração da conta e do faturamento.

#### 6.2 Transformar texto em voz

1. Em **Criar → Voz**, escreva ou cole o texto.
2. Confira a pontuação e a grafia de nomes próprios.
3. Toque em gerar narração.
4. Aguarde o GitHub Actions terminar. O resultado inclui um MP3 e, quando disponível, um arquivo de legendas SRT.

A tela de Voz também permite consultar e excluir narrações já geradas. Há um limite de tamanho de texto indicado pelo app.

#### 6.3 Organizar a Galeria

Na aba **Galeria**, toque numa imagem para abrir as ações:

- **⬇️ Baixar:** salva uma cópia no aparelho.
- **☁️ Salvar no GitHub:** guarda a imagem no repositório de vídeos, na pasta de imagens.
- **🗑 Excluir:** remove a imagem do aparelho e, se estiver salva no GitHub, permite excluir a cópia correspondente.

A lista **Só no GitHub** mostra imagens que foram salvas no repositório, mas não estão mais no aparelho. Imagens geradas localmente ficam limitadas às mais recentes; salve no GitHub ou baixe as que deseja preservar.

### 7. Skills: ensinar a IA a seguir seu padrão

Uma *skill* é um pequeno manual de instruções reutilizável. Por exemplo, você pode ter uma skill com seu padrão de cores para sites, outra com regras de controles por toque para jogos e outra com seu estilo de roteiro.

1. Toque em **📚 Skill** na fileira acima da caixa de mensagem.
2. Escolha a área e depois a skill.
3. Toque para fixar no chat. A skill aparece como uma etiqueta; toque no **✕** para desafixar.
4. Você pode fixar até quatro skills no mesmo chat.
5. Para criar uma, abra o menu de Skills e escolha **➕ Adicionar skill**. Você pode escrever as instruções ou pedir à IA que as redija.
6. Use **📁 Criar pasta** para organizar uma nova área. Uma pasta precisa conter uma skill para aparecer no repositório.

Sem fixar uma skill, a IA ainda pode consultar a lista e escolher uma instrução relevante quando o assunto combinar. No modo Vídeo, skills da área `videos/` podem aparecer como estilos de direção.

### 8. Chats, comandos e anexos

- **Chats:** abra a aba **Chats** para criar ou alternar conversas do repositório. Use o menu **⋯** de um chat para as ações disponíveis, como renomear, apagar ou resumir decisões no `PROJETO.md`.
- **Busca nas mensagens:** use o campo de busca da aba Chats para localizar uma palavra ou frase nas conversas.
- **Gasto por chat:** a lista mostra uma estimativa de tokens usados. É uma aproximação, não uma cobrança financeira.
- **Ditado por voz:** toque no microfone quando o navegador oferecer esse recurso; fale e confira o texto antes de enviar.
- **Compartilhar para o PocketCode:** com o app instalado, use o menu Compartilhar de outro aplicativo e escolha PocketCode para trazer texto ou link para a caixa de mensagem.
- **Anexos:** pelo botão **＋**, envie uma imagem para a IA analisar ou escolha arquivos que o modo permitir. Uma imagem anexada vale para aquela mensagem; o histórico não guarda o arquivo original.
- **Comandos pessoais:** toque em **⚡ Criar comando**, dê um nome curto e escreva o texto que deseja reutilizar. Depois, use o chip **⚡ Comandos** ou digite `/nome` na caixa de mensagem. Favoritos aparecem primeiro.
- **📐 Tamanho dos apps:** escolha Celular, Tela cheia, Retrato 9:16, Paisagem 16:9 ou Livre. A preferência orienta os próximos pedidos, mas uma instrução específica na mensagem pode pedir outro formato.

### 9. Ajustes, modelos e manutenção

Abra **Ajustes** e procure o grupo relacionado ao que deseja configurar:

| Grupo | Para que serve |
|---|---|
| **Conexão** | Entrar ou sair deste aparelho e conferir o estado da sessão. |
| **GitHub** | Testar a conexão e conferir o token e os repositórios acessíveis. |
| **IAs e modelos** | Escolher provedor, trocar modelo, testar modelos e cadastrar outra IA quando necessário. |
| **Como o agente trabalha** | Ajustar leitura automática, autoverificação, resumo de conversas, skills e gerador de imagens. |
| **Dados e backup** | Conferir armazenamento e exportar ou importar o backup dos chats. |
| **Avançado** | Verificação por GitHub Actions, painel de teste das IAs, últimos erros e aparelhos conectados, quando configurados. |

**Trocar modelo:** toque no nome do provedor/modelo no cabeçalho ou abra o card da IA em Ajustes. Use **Trocar o modelo** e, se quiser comparar opções, **✅ Testar todos**. Os testes consomem chamadas da cota do provedor. Uma etiqueta de modelo testado significa apenas que ele respondeu no último teste; não garante que nunca falhará.

**Adicionar outra IA:** em **IAs e modelos**, toque em **➕ Adicionar outra IA** e preencha os dados exigidos pelo serviço. O app mostrará o nome exato do segredo que precisa ser criado no Cloudflare. Não cole a chave na conversa nem em um arquivo público.

### 10. Backup, armazenamento e privacidade

- **Exportar backup:** em **Ajustes → Dados e backup**, toque em **Exportar backup** e guarde o arquivo JSON num local seguro.
- **Importar backup:** use **Importar backup** para juntar as conversas do arquivo com as que já existem. Revise o arquivo escolhido antes de confirmar.
- O backup contém chats, não a senha, as chaves de API nem as imagens da Galeria.
- Chats e preferências ficam no armazenamento do navegador. Limpar os dados do site pode apagar conversas, preferências e sessão.
- Imagens geradas são guardadas separadamente; baixe ou salve no GitHub as que quiser preservar.
- Em **Ajustes → Avançado**, se a opção estiver disponível, consulte **Aparelhos conectados** para encerrar uma sessão que não reconhece.

**Regra de ouro:** não compartilhe senhas, tokens, chaves de API, códigos de recuperação ou arquivos de segredo com a IA. Para pedir ajuda, copie apenas a mensagem de erro e remova qualquer informação privada.

## Configuração

### 1. Cloudflare Pages
1. Conecte este repositório em **Workers e Pages**.
2. Framework: nenhum. Build command: vazio. Output directory: `/`.
3. Em **Configurações → Variáveis e segredos**, adicione como **Secret**:

| Variável | Obrigatória | Descrição |
|---|---|---|
| `APP_PASSWORD` | sim* | senha do app (use uma frase longa, 16 caracteres ou mais) |
| `SESSION_SECRET` | recomendada | texto aleatório com **32 ou mais caracteres**, usado só para assinar o cookie de sessão (veja *Segurança*). Sem ele tudo funciona, mas o cookie é assinado só com a senha. Gere um com `openssl rand -hex 32` ou use o gerador de senhas do seu gerenciador |
| `GITHUB_TOKEN` | sim | token do GitHub |
| `GEMINI_API_KEY` | pelo menos uma IA | chave do Google AI Studio |
| `GROQ_API_KEY` | opcional | chave do Groq |
| `OPENROUTER_API_KEY` | opcional | chave do OpenRouter |
| `CUSTOM_<NOME>_KEY` | opcional | chave de uma IA cadastrada em **➕ Adicionar outra IA**, em qualquer formato (o app mostra o nome exato; formato `CUSTOM_LETRAS_E_NUMEROS_KEY`, tudo maiúsculo) |
| `CUSTOM_HOSTS` | só se precisar | domínios extras para IAs personalizadas (veja *Segurança*). Pode ser **Texto** (não precisa ser segredo). Ex.: `api.exemplo.com, *.minhaia.com` |
| `FREESOUND_API_KEY` | opcional | chave do **Freesound** (freesound.org/apiv2/apply, grátis; use a coluna *Client secret/Api key*): libera os **sons de ambiente** do modo Vídeo. Use **Secret** |
| `PIXABAY_API_KEY` | opcional | chave do **Pixabay** (pixabay.com/api/docs, grátis): libera a aba Pixabay na busca de fotos das cenas do modo Vídeo. Use **Secret** (Criptografar) |
| `DADOS_HOSTS` | só se precisar | domínios extras de **fontes de dados** para o modo Vídeo (aba Fontes → ➕ Adicionar fonte). Separados por vírgula; `*.exemplo.gov.br` vale para os subdomínios. Pode ser **Texto**. Só fontes públicas, sem chave |
| `VIDEOS_REPO` | só se precisar | `dono/nome` do repositório dos vídeos, quando ele **não** se chama `meus-videos` (o 🗑 só apaga Releases e tags nesse repositório). Pode ser **Texto** |

\* Obrigatória: é a única forma de entrar no app. (A antiga variável `ALLOWED_EMAIL`, do Cloudflare Access, foi removida; se ela ainda existir no Cloudflare, pode apagar, pois é ignorada.)

4. **(Recomendado) Limite de tentativas de senha e aparelhos conectados**: crie um KV (*Storage & Databases → KV → Create a namespace*, ex.: `pocketcode-lock`) e ligue ao projeto em *Settings → Bindings → Add → KV namespace*, com **Variable name** exatamente `LOCK`. Sem ele o app funciona, só sem limite de tentativas e sem a lista de **aparelhos conectados** (Ajustes → Avançado), que mostra cada aparelho que entrou e permite encerrar um ou todos os outros à distância. Existe no plano grátis (cada pedido do app faz uma leitura no KV; o uso pessoal fica muito abaixo do limite grátis).
5. **(Para gerar imagem)** *Settings → Bindings → Add → Workers AI*, com **Variable name** exatamente `AI`. Cota grátis diária de 10.000 neurons.
6. Faça um **novo deploy** depois de salvar variáveis e bindings.
7. **(Recomendado) Deploy só com os testes verdes**: assim um commit que quebra os testes não chega ao app.
   1. No Cloudflare, crie um token em *Meu perfil → API Tokens → Create Token → Custom token*, com a permissão **Account → Cloudflare Pages → Edit**. Anote também o **Account ID** (aparece na página inicial da conta, no menu ⋯ ao lado do nome, ou na URL do painel).
   2. No GitHub, neste repositório: *Settings → Secrets and variables → Actions → New repository secret*. Crie `CLOUDFLARE_API_TOKEN` (o token) e `CLOUDFLARE_ACCOUNT_ID`. Se o projeto no Cloudflare não se chama `pocket-code-ai`, crie na aba **Variables** a variável `CF_PAGES_PROJECT` com o nome dele.
   3. Faça um commit qualquer na `main` e confira na aba **Actions** que o passo **deploy** ficou verde.
   4. Só depois disso, no Cloudflare: projeto → *Settings → Builds & deployments → Branch control* (*Configure Production deployments*), desmarque **Enable automatic production branch deployments** e salve. As prévias de outras branches continuam automáticas.

   Sem esses segredos o passo *deploy* do workflow é pulado com um aviso, e o Cloudflare publica sozinho como antes. Para publicar de novo a versão atual: aba **Actions → Testes e deploy → Run workflow** na `main`.

### 2. Token do GitHub
Permissões de leitura e escrita em **Contents**, **Pull requests** e **Pages**. Para a **verificação por GitHub Actions**, acrescente **Actions** (leitura e escrita, para disparar e ler as execuções) e **Workflows** (escrita, para criar o arquivo do workflow). Para **criar repositórios** (botão, IA ou o `minhas-skills`), acrescente **Repository creation** (leitura e escrita; no token fine-grained ela aparece em *Add permissions → Repositories*). Se der erro ao **ativar o GitHub Pages** pelo app, ative em *Settings → Pages* do repositório. Essas são todas as permissões necessárias: não dê mais nada ao token. Para criar repositórios o acesso do token precisa ser **All repositories** (um token limitado a repositórios escolhidos não enxerga os criados depois); isso vale só para os repositórios da sua própria conta. Se só trabalha em repositórios existentes, é mais seguro limitar o token a eles. Prefira o token *fine-grained* com validade (por exemplo 90 dias): o app avisa quando estiver perto de vencer.

### 3. Primeiro uso
1. Ao abrir o app aparece a janela **Senha do app** (ou, na aba **Ajustes**, toque em **Entrar** na linha *Conexão*). Digite a mesma senha do segredo `APP_PASSWORD`. O campo esconde o que você digita e tem a opção **Mostrar a senha**.
2. Toque em **Testar conexão** no GitHub.
3. Crie um repositório **público** separado (ex.: `meus-apps`) para os projetos gerados. Não use este repositório como destino: cada commit aqui refaz o deploy do próprio PocketCode.
4. Peça um app no chat e envie pelo card.

### 4. Modo Vídeo (opcional)
1. Crie no GitHub um repositório **público** chamado `meus-videos` e copie para ele os arquivos do modelo (o projeto `meus-videos`: a pasta `motor/` com o Remotion, a narração e a mistura de áudio, a pasta `videos/exemplo/` e os workflows de `.github/workflows/`: `video.yml`, `voz.yml` e `testes.yml`).
2. O token do GitHub precisa enxergar esse repositório, com **Contents** e **Actions** (leitura e escrita).
3. No app, troque para o modo **🎬 Vídeo** pelo botão quadrado do cabeçalho. Se o repositório tiver outro nome, ajuste em **Ajustes** do Vídeo **e** crie no Cloudflare a variável `VIDEOS_REPO` com `dono/nome` (tipo Texto): sem ela o botão 🗑 só apaga em repositórios chamados `meus-videos`.
4. Cada vídeo, narração e imagem salva fica numa pasta própria do repositório (`videos/<nome>/`, `audios/<nome>/`, `imagens/<nome>/`), com um `LEIAME.md`. Os arquivos grandes ficam nos Releases. O **🗑** da aba Vídeos e da Galeria apaga o Release, a tag e a pasta.

Nada de chave vai para esse repositório: a IA, as fontes de dados, as fotos (Pixabay, NASA, Wikimedia) e os sons (Freesound) são buscados pelo proxy do Cloudflare; o app grava no repositório só o pedido aprovado e os arquivos já baixados.

5. **(Opcional) Fotos do Pixabay e sons de ambiente**: crie os segredos `PIXABAY_API_KEY` (pixabay.com/api/docs) e `FREESOUND_API_KEY` (freesound.org/apiv2/apply, coluna *Client secret/Api key*) e faça **Retry deployment**. Sem eles, a busca de fotos usa só o Wikimedia e a NASA, e os sons de ambiente ficam indisponíveis.

### 5. Verificação por GitHub Actions (opcional)
1. Confira o token (passo 2): **Actions** e **Workflows** com leitura e escrita. Sem isso o app mostra "o token não tem permissão para Actions".
2. Na aba **Ajustes** → *Avançado*, com *Verificação por GitHub Actions* ligada, toque em **📄 Criar workflow modelo**. No chat aparece o card do arquivo `.github/workflows/pocketcode.yml`; toque em **🔀 Branch + PR** e depois **Aceitar (merge)**. (Alternativa: crie esse arquivo pelo site do GitHub, com o texto do card.) O workflow precisa estar na **branch principal** para o GitHub aceitar o disparo.
3. Abra um Pull Request do app (ou crie um) e toque em **▶ Rodar verificação (Actions)**, no card do PR ou em *branch → Pull requests abertos → PR → ▶ Rodar verificação*. Use branches criadas **depois** do passo 2 (branches antigas não têm o workflow).
4. O resultado aparece no chat (✅ ou ❌, com os passos e o trecho do erro). Em caso de erro, **🔧 Pedir à IA para corrigir** manda o resultado à IA e troca a branch ativa para a do PR, para o commit da correção entrar nele.
5. Em repositório **público** o GitHub não cobra minutos; no **privado** há uma cota mensal grátis (confira em *Settings → Billing* da sua conta). O workflow só roda quando você manda.
6. **Testes (`*.test.js`)**: o workflow tem um passo **Rodar testes** que roda os arquivos `*.test.js` da pasta. Se você criou o workflow antes dessa versão, toque de novo em **📄 Criar workflow modelo (por Pull Request)**, abra o PR e aceite (ele atualiza o arquivo) e use branches criadas **depois** disso: a versão do workflow que roda é a da própria branch. Se o passo não aparecer no resultado, com o interruptor ligado, o app avisa e mostra **📄 Atualizar workflow (para rodar testes)**.

## Segurança
- O app fica bloqueado até existir `APP_PASSWORD`. A única forma de entrar é a sessão por cookie criada pelo login com essa senha.
- **Login por sessão**: a senha é enviada **uma vez** (`POST /api/login`) e comparada no servidor; em troca o servidor entrega um cookie de sessão `HttpOnly` (o JavaScript do app não consegue ler), `Secure`, `SameSite=Strict`, válido por 30 dias. **A senha não fica guardada no aparelho.** Quem já tinha a senha salva de versões antigas é migrado sozinho: o app a usa uma vez para entrar e a apaga. Para encerrar a sessão neste aparelho, use **Sair deste aparelho** na aba **Ajustes** → *Avançado*; para encerrar em todos os aparelhos, troque `APP_PASSWORD` **ou** `SESSION_SECRET` no Cloudflare (e faça novo deploy). O cabeçalho antigo `X-App-Password` não é mais aceito pelo servidor (a migração para o cookie já terminou). **`SESSION_SECRET`:** o cookie é assinado (HMAC-SHA256) com `SESSION_SECRET` + `APP_PASSWORD`. Assim, quem copiar um cookie não consegue descobrir a senha testando palpites offline (falta o segredo, que nunca sai do Cloudflare). Sem `SESSION_SECRET` (ou com menos de 32 caracteres, caso em que é ignorado) a assinatura usa só a senha, como nas versões antigas: uma senha curta poderia ser adivinhada a partir de um cookie copiado. A linha *Conexão* da aba **Ajustes** avisa quando o segredo está ausente ou curto.
- **Pedidos que mudam algo** (POST, PUT, PATCH, DELETE) feitos por cookie exigem o cabeçalho `X-Requested-With: PocketCode`, que só o app envia (proteção contra outros sites usarem seu cookie).
- **Limite de tentativas**: com o KV `LOCK`, o proxy conta senhas erradas por IP (`fail:<ip>`). Na 5ª seguida o endereço é bloqueado (erro `429`, mesmo com a senha certa): 15 minutos na 1ª vez e, se ele insistir, 1 hora, 4 horas, 16 horas e 24 horas (a conta de bloqueios dura 24 h). IPv6 conta pelo bloco `/64` inteiro, para não dar para escapar trocando de endereço dentro dele. Acertar a senha zera as contas. O painel **Ajustes → Conexão** avisa se a `APP_PASSWORD` tiver menos de 16 caracteres. Sem KV, não há limite. O Cloudflare Access não é usado porque exige cartão de crédito no cadastro; a proteção é senha longa + este limite. O suporte antigo a `ALLOWED_EMAIL` foi removido porque confiava só no cabeçalho `Cf-Access-Authenticated-User-Email`, que qualquer pessoa pode mandar quando o Access não está de fato na frente do app.
- As chaves de API e o token do GitHub ficam só no Cloudflare.
- **Aviso de arquivos sensíveis**: algumas mudanças parecem pequenas no diff e mesmo assim fazem código rodar sozinho. Quando a mudança mexe em `.github/` (workflows e outras configurações do GitHub), `package.json` e arquivos de dependências, `Dockerfile`/`Makefile`, configuração de publicação (`_headers`, `wrangler.toml`, `vercel.json`, `CNAME`…), `functions/`, scripts (`.sh`, `.bat`, `.ps1`) ou arquivos de segredos (`.env`, `.pem`, `.key`), o app mostra uma faixa amarela **⚠️ Arquivo sensível** nos cards de arquivo, patch e projeto e na tela **🔍 Ver mudanças**. Também pergunta antes de um **commit direto** e, o mais importante, **na confirmação do merge** o app lê a lista de arquivos do PR e repete o aviso (se não conseguir ler a lista, avisa isso). É só aviso: nada é bloqueado, porque às vezes você pediu mesmo (por exemplo o workflow modelo do app). A regra é: se você não pediu mudança nesse tipo de arquivo, não aceite.
- **Lista de rotas do GitHub**: o proxy usa o seu token, então só repassa o que o app realmente faz (ler repositórios, branches, arquivos, PRs, Pages e Actions; criar commits, branches, PRs, repositórios e blobs; aceitar/fechar PR; apagar **Release e tag de vídeo/narração** (`video-*`/`voz-*`) só no repositório dos vídeos; apagar **branch** que não seja a principal do repositório: o proxy pergunta ao GitHub qual é a principal (seja qual for o nome) antes de apagar, e se não conseguir saber não apaga nada; `main` e `master` também nunca são apagadas; disparar o workflow). Qualquer outra chamada (apagar ou alterar repositório, colaboradores, segredos, chaves, webhooks, apagar arquivo direto, atualizar branch com `force`) recebe **403**. O pedido de atualizar branch é lido como JSON, do mesmo jeito que o GitHub lê, então `force` disfarçado (ex.: `\u0066orce`) também é recusado. O token continua sendo a última linha de defesa: dê a ele só as permissões necessárias (veja *Token do GitHub*) e só aos repositórios que o app usa.
- **IAs personalizadas**: o app envia ao proxy o endereço, o *nome* do segredo, o *formato* e o *tipo de autenticação*. O proxy só aceita `https://` com domínio (sem IP) e nomes no formato `CUSTOM_..._KEY`, para que ninguém use o proxy para ler `GITHUB_TOKEN`, `APP_PASSWORD` etc. Formato e autenticação vêm de **listas fechadas** (`openai`, `anthropic`, `gemini`, `cohere`; `bearer`, `x-api-key`, `x-goog-api-key`, `api-key`): nome de cabeçalho livre é recusado. Cadastre só endereços de IAs em que confia: a chave é enviada a esse endereço, no cabeçalho escolhido. **Domínios liberados**: o proxy só envia a chave para domínios de uma lista (`HOSTS_PADRAO` no proxy: OpenAI, Anthropic, Google, DeepSeek, xAI, Mistral, Together, Perplexity, Cohere, Groq, OpenRouter, NVIDIA, Cerebras, Fireworks, SambaNova, DeepInfra, Moonshot, Hyperbolic, Hugging Face e Azure) mais os que você puser na variável `CUSTOM_HOSTS`. Assim, mesmo que a senha do app vazasse, ninguém conseguiria mandar suas chaves para um servidor próprio. Se o app avisar "domínio não liberado": no Cloudflare, *Workers e Pages → seu projeto → Configurações → Variáveis e segredos → Adicionar*, tipo **Texto**, nome `CUSTOM_HOSTS`, valor o domínio (vários separados por vírgula; `*.exemplo.com` vale para todos os subdomínios) e faça novo deploy. As chamadas às IAs também não seguem redirecionamentos.
- **Verificação por GitHub Actions**: o workflow só roda por disparo manual (`workflow_dispatch`), com permissão só de leitura (`contents: read`) e limite de 10 minutos; o app só aceita nomes de pasta simples (sem `..`) e trata o log da execução como dado, não como ordem para a IA. Os testes são código escrito pela IA e rodam na máquina do GitHub (não no seu celular), sem acesso às suas chaves de API (elas ficam no Cloudflare; o workflow só tem o token de leitura do próprio Actions) e com limite de 10 minutos; o teste só roda quando você toca em Rodar verificação. O token passa a precisar de **Actions** e **Workflows**: dê a permissão só nos repositórios em que for usar. Nada é enviado ao GitHub sem você aprovar.
- O navegador guarda localmente: repositório e branch ativos, modo Chat livre (`free`), arquivos selecionados, preferências de modelo, o histórico dos chats e os registros do painel de teste das IAs (`tel`). Esses registros não levam texto do chat, código nem chaves, e nada deles é enviado para fora do aparelho.
- **Content-Security-Policy (CSP)**: a página principal só executa scripts do próprio site, só conversa com `/api/*` e não pode ser colocada dentro de outra página (arquivo `_headers`). Isso reduz o estrago se algum texto malicioso escapar da proteção que já existe (`esc()`). A prévia dos apps gerados roda num quadro separado (`previa-quadro.html`), com sandbox e sem essa política, para que bibliotecas por CDN (como three.js) continuem funcionando.

## Limitações conhecidas
- Imagens anexadas valem só para a mensagem em que foram enviadas; o histórico guarda apenas o texto. Modelos sem suporte a imagem retornam erro.
- Só arquivos de texto são lidos e enviados à IA. Acima do limite de contexto o arquivo é cortado e a IA é avisada. O limite depende do **modelo**: cerca de 35% da janela que o provedor informa (convertida em caracteres), entre 12.000 e 240.000 caracteres por arquivo; o Groq embutido fica em até 40.000, porque a conta grátis limita os tokens por minuto. Enquanto a janela do modelo não é conhecida (o app busca a lista de modelos em segundo plano, uma vez por dia), vale 120.000 no Gemini embutido e 40.000 nos demais. A aba **Arquivos** mostra o limite em uso e a janela do modelo; o menu de modelos mostra a janela de cada um.
- O `PROJETO.md` é enviado à IA até 8.000 caracteres (o resto é cortado e a IA é avisada); mantenha-o curto. Ele é lido da branch ativa e não é usado no Chat livre.
- **Resumo do chat**: a IA só vê as últimas 20 mensagens do chat (e os blocos de código antigos chegam resumidos), então um chat longo é resumido só a partir delas. Cada resumo gasta uma resposta da cota. Se o `PROJETO.md` passa de 8.000 caracteres (o que vai à IA), o app não pede o resumo e manda encurtar o arquivo à mão antes. A IA pode errar ou omitir algo: confira em **🔍 Ver mudanças** antes de aprovar. Não funciona no Chat livre.
- **Leitura automática**: cada rodada de leitura é uma resposta a mais da IA, então gasta cota (até 4 respostas por mensagem). A IA recebe a lista de caminhos (de ~4.000 a ~40.000 caracteres, conforme o limite do modelo; pastas como `node_modules`, imagens e arquivos binários ficam de fora) e pode pedir até 4 arquivos por rodada, com o mesmo limite de contexto de um arquivo (o limite do modelo, somado na rodada). O conteúdo lido não fica no histórico do chat, só os nomes; se a IA precisar de novo, pede de novo. **Até terminar**: cada rodada é pelo menos uma resposta a mais da IA (mais as de leitura e busca), então uma tarefa pode gastar de 2 a 8 respostas ou mais. Cada rodada com arquivos vira um commit na branch de trabalho. Durante o modo, a branch ativa passa a ser a de trabalho e no fim volta para a sua. **Busca no código**: cada busca baixa os arquivos de texto da branch (até 400 arquivos e ~3 MB, cada um até 200 KB; pastas como `node_modules` e binários ficam de fora). Isso não gasta cota da IA, só chamadas ao GitHub, e o app guarda o que já leu para as próximas buscas enquanto ele estiver aberto. Em repositórios maiores que isso, a IA pode buscar só numa pasta. A busca vê só a branch: código entregue no chat e ainda não enviado não aparece. Mensagens com imagem anexada também podem ler arquivos, mas não trocam de provedor se a IA falhar.
- **Autoverificação**: só encontra erros de JavaScript que acontecem ao abrir o app e nos ~3 segundos seguintes (não toca em botões nem testa jogos jogando); erros que só aparecem depois de um clique passam despercebidos, e um app sem erro de JavaScript ainda pode estar visualmente errado. Roda na mesma área isolada da prévia (`sandbox`, sem acesso ao PocketCode), mas executa o código da IA sem você pedir; desligue na aba **Ajustes** se preferir. Cada correção é uma resposta a mais da IA (até 2 por entrega) e pede arquivos COMPLETOS, não trechos. Precisa de um `index.html` que use os arquivos alterados; sem ele, o app avisa que não rodou. A correção sai só como novo card: nada vai ao GitHub sem você aprovar.
- **Verificação por GitHub Actions**: o app acompanha a execução por até 5 minutos (⏹ para antes; a execução continua no GitHub). O modelo confere sintaxe de `.js` (sem `package.json`) ou roda os scripts `lint`, `test` e `build` (com `package.json`), e roda os arquivos `*.test.js` que existirem; não testa se o app funciona ao clicar. Só vê o resultado do passo que falhou: os últimos ~6.000 caracteres do log, que é o que vai à IA. Cada pedido de correção gasta uma resposta da cota (até 2 por branch enquanto o app está aberto; recarregar zera a contagem), e a correção automática vem desligada. A correção chega como card: você aprova o commit. A execução precisa achar a branch com o workflow; se o GitHub atrasar mais de 1 minuto para iniciá-la, o app avisa e ela continua lá.
- **Formatos de IA personalizada**: cobre OpenAI, Anthropic, Gemini e Cohere (v2). Outra IA que não copie nenhum desses formatos não funciona. O formato não é detectado sozinho: escolha o que a documentação da IA indica (na dúvida, OpenAI, que a maioria copia) e, para trocar depois, remova a IA e cadastre de novo. O app só confere o endereço, o formato e a autenticação ao usar a IA (use **ver modelos** ou o teste do modelo). Os quatro formatos foram testados só por simulação, sem chave real de cada serviço. No formato Anthropic o proxy envia a versão `2023-06-01` da API e começa a conversa pela sua mensagem (a Anthropic exige isso). No Cohere não há limite de tamanho de resposta enviado. Imagens anexadas valem nos quatro formatos, mas dependem de o modelo aceitar imagem. O limite de contexto de arquivos vale também para IAs personalizadas: segue a janela que a IA informa na lista de modelos e, se ela não informa, fica em 40.000 caracteres.
- **Painel de teste das IAs**: guarda só os últimos 300 registros (os de teste de modelo saem primeiro quando passa disso) e **não entra no Backup dos chats**: use **Exportar registros** para guardar uma cópia (arquivo `.json` em Downloads). Limpar os dados do navegador apaga os registros. *Sucesso* = respondeu sem erro e sem ser cortada; respostas paradas por você (⏹) e testes de modelo não entram nas contas. Os tempos são medianas (o valor do meio), para um travamento isolado não distorcer. O tempo até o primeiro texto só existe em respostas com streaming. *Patch bateu* só é marcado quando você toca em **Preparar alteração**, e a autoverificação só é marcada quando ela roda. A conta de uma resposta que você pediu para **▶ Continuar** fica separada (a resposta original continua marcada como cortada). Em caso de erro com troca automática, as duas tentativas são registradas (a que falhou e a que respondeu). Não há aviso na tela se o navegador estiver sem espaço para gravar: o registro é só descartado.
- A lista de arquivos mostra até 400 itens por vez (use a busca). A contagem de tokens é estimativa (~4 caracteres por token).
- Os apps instalados abrem sem internet só depois de abertos online ao menos uma vez e mostram só o que foi guardado (APIs e CDN ainda não carregadas não funcionam offline). O ícone só é escolhido ao tornar o app instalável; para trocar depois, envie um PNG para a pasta do app e ajuste o `manifest.webmanifest`.
- A prévia roda numa área isolada (iframe `sandbox` sem `allow-same-origin`): bibliotecas por CDN (https) carregam, mas o código não acessa o app nem o `localStorage` real. Só código em um único HTML (o botão de bloco comum não junta arquivos separados). Nos cards de arquivo e de projeto (inclusive os que trazem só `.css`/`.js`, sem HTML: aí a prévia e a autoverificação usam o `index.html` da pasta, do chat ou da branch, desde que ele use esses arquivos), se a página usa um `.css`/`.js` que não veio naquela resposta (ex.: a IA corrigiu só o HTML e o CSS), a prévia busca a versão mais recente entregue no chat aberto (com as alterações em trechos seguintes) e, se não achar, a da branch; um aviso diz de onde veio cada arquivo. Ela não junta arquivos de outros chats, e alteração em trecho que não encaixa é pulada.
- Imagens geradas: só as 30 mais recentes ficam no IndexedDB do aparelho e não entram no backup; limpar os dados do navegador as apaga. O histórico de texto guarda só a descrição. O Flux entende melhor pedidos em inglês. Quando a cota grátis do dia acaba, o app avisa e só volta às 00:00 UTC.
- Patch que não bate: o diagnóstico compara só o texto (não entende o código) e as tentativas contam por arquivo enquanto o app está aberto (recarregar zera). O texto de apoio enviado à IA fica limitado a 1/4 do limite de contexto por tentativa (5.000 e 14.000 caracteres no máximo), então em arquivos enormes a janela pode ser menor que ±12/±40 linhas. A 3ª tentativa (arquivo inteiro) só existe se o arquivo cabe no limite de contexto; senão use **⋯ → 📝 Editar na mão**. Cada tentativa gasta uma resposta da cota da IA.
- Patch: aplicado em um arquivo por vez (não há "enviar tudo num commit" para patches). Se duas respostas alteram o mesmo arquivo, envie a primeira antes de preparar a segunda.
- A página inicial não se atualiza quando você muda algo direto no GitHub, aceita um PR ou desfaz um commit; use **Site → Gerar página inicial**.
- O limite de tentativas usa KV, que não é atômico: muitas tentativas simultâneas podem passar antes da contagem subir. Se o KV falhar (ou estourar 1.000 gravações grátis por dia), o proxy deixa passar sem limitar. A senha longa continua sendo a proteção principal. Quem usa **domínio próprio** no Cloudflare (não o `*.pages.dev`) pode somar uma regra grátis de *Rate limiting* em *Security → WAF* para o caminho `/api/login` (ex.: 10 pedidos por minuto por IP); ela conta de forma exata, antes de o pedido chegar ao app. Ao bloquear (429) no login, o app mostra o aviso "Muitas tentativas de senha" (`loginFlow`, senha.js).
- **Limitações da sessão por cookie**: o cookie vale por aparelho/navegador (o app instalado na tela inicial e o Chrome costumam compartilhar o mesmo; um navegador diferente pede a senha de novo). Limpar os dados do navegador encerra a sessão. A sessão dura 30 dias a partir do login (não renova sozinha). **Com o KV `LOCK`**, cada login vira uma sessão guardada no servidor: em **Ajustes → Avançado → 🔐 Aparelhos conectados** aparecem o aparelho (sistema e navegador), o país, quando entrou e o último uso, e dá para **Encerrar** um aparelho (ex.: celular perdido) ou **Encerrar todos os outros**, sem trocar a senha. O encerrado volta a pedir a senha (o Cloudflare leva até ~1 minuto para valer em todo lugar). **Sair deste aparelho** também apaga a sessão no servidor, então uma cópia do cookie deixa de valer. Se o KV ficar fora do ar, vale só a assinatura do cookie (o app não tranca você fora). **Sem o KV**, o servidor não guarda sessões: Sair apaga o cookie só neste aparelho, e o que encerra os outros é trocar `SESSION_SECRET` (ou `APP_PASSWORD`).
- **Chats no IndexedDB**: as mensagens dos chats ficam no IndexedDB do navegador, que não tem o limite de ~5 MB do `localStorage` (preferências, listas de chats e painel de teste continuam no `localStorage`, que é pequeno). Cada chat guarda até 200 mensagens (a IA continua recebendo só as últimas 20). Ao abrir o app depois da atualização, os chats antigos são copiados sozinhos para o IndexedDB e só então saem do `localStorage`. Se o IndexedDB não abrir (alguns modos privados), o app continua usando o `localStorage`, com o limite antigo, e avisa na aba Ajustes, em *Dados e backup*. Com o app aberto em duas abas (ou no app instalado e no navegador), a outra aba recebe as mudanças na hora; se ela estiver no meio de uma resposta da IA, vale a última gravação. **Proteção**: com o aparelho quase sem espaço, o navegador pode apagar dados de sites sozinho. Por isso, quando já há chat com mensagem sua, o app pede ao navegador o armazenamento "persistente" (que ele só apaga se você mandar). Quem decide é o navegador: o Chrome não pergunta nada e costuma aceitar quando o app está instalado na tela inicial ou é muito usado; o Firefox pode perguntar. A aba Ajustes mostra em *Dados e backup* se a proteção está **ativa** ou **comum**, com o botão **Pedir proteção**. Mesmo protegido, limpar os dados do navegador apaga os chats: faça o backup.
- **Instalar o próprio PocketCode**: no menu do navegador, toque em *Instalar app* ou *Adicionar à tela inicial*. O app usa `manifest.webmanifest`, ícones PNG e `sw.js` (rede primeiro: sempre abre a versão nova quando há internet; a prévia guarda uma única cópia de `previa-quadro.html`, sem o número que muda a cada abertura, para o cache não crescer; sem internet abre a última cópia, mas login, GitHub e IAs não funcionam offline). Quem instalou antes desta versão pode ver o ícone antigo: desinstale e instale de novo para trocar. Se algo ficar "preso" numa versão velha, aba Ajustes → ↻ Atualizar app, ou limpe os dados do site no navegador.
- **Testes automáticos**: a cada commit o GitHub roda `testes.yml` (aba **Actions** do repositório): ✅ verde = sintaxe e testes passaram; ❌ vermelho = algo quebrou (toque na execução para ver qual teste falhou). Na `main`, o deploy só acontece **depois** que os testes passam (com os segredos do item 7 de *Configuração → 1*); com ❌ o site continua na versão anterior. Os testes cobrem o proxy (IAs personalizadas, rotas do GitHub, bloqueio de `force` e da branch principal com o GitHub simulado, sessão (só o cookie entra), `SESSION_SECRET`, login e limite de tentativas com KV simulado), o service worker e o front (patch, Markdown). Um segundo grupo, **no navegador** (`tests/navegador/`), abre o app inteiro num Chrome com tela de celular e usa como a pessoa usaria: senha (errada e certa, cookie protegido), menus de repositório e branch, aba Arquivos, mensagem com a resposta chegando aos poucos, card, commit e desfazer, PR e merge, prévia isolada, aviso de arquivo sensível e erro da IA, conferindo também que não aparece nenhum erro de JavaScript. Nesses, o `/api` é o proxy de verdade; só o GitHub e o Gemini atrás dele são simulados, então nenhuma chamada real às IAs é testada. Para rodar no computador: instale o Playwright (`npm install --prefix /tmp/pw playwright` e `node /tmp/pw/node_modules/playwright/cli.js install chromium`) e rode `PLAYWRIGHT_MODULE=/tmp/pw/node_modules/playwright/index.mjs node --test tests/navegador/app.e2e.mjs`.
- **Checagem de tipos**: a cada commit o GitHub também roda o TypeScript sobre o JavaScript do app (`jsconfig.json`, com as formas do estado, das preferências, das mensagens e dos cards descritas em `tipos/app.d.ts` e comentários `/** @param … */` nas funções principais). Ele não muda nada no app (que continua JavaScript sem build), só **acusa** erros como um campo com nome errado (`estado.reop`), um argumento do tipo errado ou um elemento da página usado como se fosse outro. Se acusar erro, o deploy não acontece, como nos testes. A checagem é branda (`strict` desligado): o que não tem tipo descrito passa. Quem edita no computador vê os mesmos avisos no editor (VS Code e outros leem o `jsconfig.json`). Código entregue pela IA pelo celular pode cair nessa checagem; o erro aparece na aba **Actions** com arquivo e linha.
- **Acessibilidade**: os botões e campos têm nome para leitores de tela (TalkBack), o foco do teclado aparece com contorno azul, as janelas (inclusive as de confirmação e de digitar texto, que substituíram as janelas do navegador) fecham com Esc e o fundo fica inativo enquanto uma janela está aberta. O cartão do app gerado (prévia) é o código da IA e não passa por essa conferência. As cores seguem contraste mínimo de 4,5:1 no texto. Não foi testado com TalkBack real no celular.

- **Listas do GitHub e repositórios grandes**: repositórios, branches, PRs abertos e arquivos de um PR vêm em páginas de 100 (até 1.000 repositórios/branches, 300 PRs e 3.000 arquivos por PR, o máximo que o GitHub mostra). Cada página é um pedido a mais, então quem tem muitos repositórios espera um pouco mais no menu. Em repositório muito grande (mais de 100 mil arquivos ou lista acima de 7 MB) o GitHub manda a lista de arquivos **incompleta**: o app avisa, a aba Arquivos mostra só o que veio, a busca (`buscar`) só procura nesses, e a leitura automática ainda lê pastas (pela API de conteúdo, só o primeiro nível, até 1.000 itens) e arquivos fora da lista.
- **Aviso de arquivos sensíveis**: a lista é por nome de arquivo e pasta (`SENS`, avisos-sensiveis.js), então não enxerga o que está *dentro* de um arquivo comum (um `.js` normal também pode conter código perigoso: leia o diff). Na confirmação do merge o app lê até 100 arquivos do PR. Arquivo com nome fora da lista não gera aviso; para incluir um tipo novo, acrescente uma linha em `SENS`.

## Para continuar o projeto
Quem for dar continuidade (pessoa ou IA) deve ler primeiro o [docs/continuar.md](docs/continuar.md) (regras de trabalho e mapa de onde mexer) e depois o arquivo de [docs/](docs/README.md) do assunto.
