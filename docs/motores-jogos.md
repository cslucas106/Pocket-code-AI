# Motores de jogos no PocketCode AI

## Objetivo

O registro de motores é uma capacidade compartilhada da plataforma, usada pelo **Chat livre** e pelo **Modo Código**. A seleção só se aplica quando o pedido realmente é criar um jogo.

- Se a pessoa pedir um jogo sem indicar motor, o padrão é **Phaser 3.90.0**.
- Se indicar explicitamente Canvas 2D ou Three.js, a IA respeita a tecnologia já documentada e não troca por Phaser.
- Se indicar um motor ainda não integrado, a IA explica a limitação e não simula compatibilidade nem faz uma troca silenciosa.
- Páginas, ferramentas, animações e cenas 3D que não sejam jogos continuam no fluxo atual, sem Phaser obrigatório.

## Política de versões do Phaser

O adaptador integrado do PocketCode fixa **Phaser 3.90.0**. Essa é a única versão garantida no Chat livre e no Modo Código. A URL do CDN, a skill embutida, os exemplos e os testes devem apontar para a mesma versão.

O repositório `minhas-skills` mantém manuais separados: `jogos/phaser-3-core.md` e `jogos/phaser-3-arcade-physics.md` são exclusivos do Phaser 3.90.0; `jogos/phaser-4-core.md` e `jogos/phaser-4-arcade-physics.md` são exclusivos do Phaser 4.2. Os manuais Phaser 4 são preservados para projetos que realmente usem essa versão, mas não devem ser lidos nem aplicados ao gerar jogos pelo adaptador padrão do PocketCode. Se alguém solicitar Phaser 4 no PocketCode, explique que ainda não há adaptador de prévia e publicação para essa versão.

Não misture snippets, nomes de APIs ou configurações entre versões. Antes de editar um jogo existente, confira a versão efetivamente carregada no HTML ou no manifesto; nunca migre de versão por iniciativa própria.

## Registro e seleção compartilhada

`js/motores-jogos.js` mantém `ADAPTADORES_JOGOS`, o registro dos motores que o PocketCode reconhece. Cada entrada identifica:

| Campo | Responsabilidade |
|---|---|
| `id` | Identificador estável do adaptador |
| `nome` e `aliases` | Nome e formas explícitas de seleção |
| `versao` e `script` | Versão fixada e endereço de carregamento |
| `estado` | Maturidade real da integração |
| `skill` | Manual que orienta a geração |

Phaser é o primeiro adaptador. O estado `previa` indica que já há geração orientada e execução na prévia isolada, mas não significa que todas as etapas do Projeto 1 estejam concluídas.

A função `motorJogoTxt(texto)` é compartilhada: `js/prompts.js` a injeta tanto no ramo do Chat livre quanto no prompt do Modo Código. Assim, a seleção do motor e as regras de compatibilidade não ficam duplicadas por tela.

### Formato de projeto em cada modo

- **Chat livre:** continua entregando um HTML completo, sem exigir repositório.
- **Modo Código:** organiza o jogo na pasta do projeto, com `index.html`, CSS e arquivos JavaScript separados, seguindo a arquitetura sem build do PocketCode.

A skill embutida `phaser-3-jogos` e as skills centrais `jogos/phaser-3-core.md` / `jogos/phaser-3-arcade-physics.md` descrevem os dois formatos com Phaser 3.90.0. As skills Phaser 4 são separadas e não participam desse fluxo.

## Execução e prévia isolada — Parte 2

A prévia continua rodando em `previa-quadro.html`, dentro de um `iframe` com `sandbox`. O documento gerado não recebe o token do GitHub nem acesso ao estado interno do PocketCode.

Para projetos Phaser no Modo Código, a prévia agora:

1. Junta o HTML, CSS e JavaScript da resposta, do chat e da branch ativa, usando o fluxo existente de `previaCompleta`.
2. Identifica referências estáticas de recursos em chamadas Phaser como `load.image`, `load.audio`, `load.spritesheet`, `load.atlas` e `load.tilemapTiledJSON`, além de referências de mídia no HTML e `url(...)` no CSS.
3. Busca somente os arquivos que existem na branch selecionada, usando o proxy autenticado do PocketCode.
4. Envia os dados binários ao iframe por `postMessage`; os endereços `blob:` são criados dentro do próprio quadro isolado.
5. Resolve as referências locais antes da execução e intercepta solicitações XHR/fetch para caminhos estáticos reconhecidos.

O mesmo carregamento é usado pela prévia visível e pela autoverificação escondida. Falhas ou recursos fora dos limites são avisados; não impedem a tentativa de abrir o restante do jogo.

### Limites atuais dos recursos

- Até **40 arquivos**, **4 MB por arquivo** e **12 MB no total** por prévia.
- O arquivo precisa existir na branch ativa do repositório.
- São reconhecidos caminhos estáticos relativos ao `index.html` do jogo. Caminhos calculados dinamicamente em tempo de execução podem não ser detectados.
- Recursos externos continuam sob responsabilidade do navegador e do servidor de origem.
- No Chat livre, sem repositório conectado, não há busca de recursos privados do GitHub; use recursos externos ou procedurais.

A prévia não substitui a conferência no GitHub Pages. O aviso/link existente continua disponível para conferir o projeto publicado.

## Skill do Phaser

A skill `jogos/phaser.md` é mantida em `js/skills-iniciais.js`, junto às skills iniciais do repositório central `minhas-skills`. Ela é incorporada ao prompt quando o pedido é reconhecido como jogo, inclusive se a pessoa ainda não criou ou atualizou seu repositório de skills.

A skill orienta a versão fixa, estrutura de cenas, escala responsiva, controles por toque, ciclo de atualização, colisões, recursos e organização adequada a cada modo.

## Capacidade de criação da IA — Parte 3

A Skill embutida em `js/skills-iniciais.js` orienta a IA a planejar uma primeira versão jogável e adaptar os sistemas ao gênero pedido, em vez de aplicar uma receita única. Ela inclui referências para plataforma, RPG/exploração, corrida, estratégia/defesa, ação/sobrevivência e puzzles.

O planejamento cobre ciclo principal, objetivo, estados de jogo, menus, fases, personagens, física, colisões, animações, controles, HUD e progressão conforme a necessidade do gênero. A instrução prioriza uma fatia pequena e completa (início, partida, resultado e reinício), com controles essenciais por toque e teclado como complemento.

A orientação é compartilhada porque `motorJogoTxt(texto)` injeta a Skill tanto no Chat livre quanto no Modo Código. Páginas e experiências que não sejam jogos continuam fora dessa seleção.

A Parte 4 amplia a autoverificação para observar sinais reais do runtime Phaser, controles e estado de jogo por um contrato declarativo limitado. Isso não substitui a revisão humana nem valida aspectos subjetivos como diversão e equilíbrio.

## Testes e autoverificação de jogabilidade — Parte 4

A autoverificação existente continua executando o projeto numa segunda instância isolada do iframe. Para jogos Phaser, o contrato declarativo `testes` agora também consegue observar o estado do motor sem executar JavaScript arbitrário fornecido pela IA.

- **Inicialização:** confirma um jogo Phaser ativo, com canvas e Game Scene Manager inicializados.
- **Cenas:** confere a chave da cena ativa após o carregamento ou uma transição.
- **Controles:** simula toque em coordenadas normalizadas no canvas e teclas permitidas no jogo.
- **Movimento:** verifica a posição x/y de um objeto nomeado na cena após as ações e alguns quadros.
- **Estado e colisões:** verifica valores simples publicados em `scene.data`, como pontuação, vidas, fase e contador de colisões.
- **Recursos:** confirma a presença de texturas, áudio, tilemaps e JSON no cache do Phaser.
- **Estrutura física:** confere objetos nomeados na lista de exibição e corpos ativos do Arcade Physics.
- **Falhas:** resultados negativos e tempo esgotado entram no fluxo existente de correção da IA, com até duas tentativas automáticas.

O contrato é JSON declarativo, limitado a 8 cenários, 10 ações e 10 verificações por cenário. Ele não aceita expressões JavaScript. Para tornar o jogo observável, a Skill orienta nomear entidades com `setName()` e publicar indicadores com `scene.data.set()`.

**Limites:** as verificações confirmam sinais observáveis do runtime, não provam equilíbrio, diversão, qualidade artística ou ausência de todos os bugs. A execução de recursos privados do repositório depende dos limites da prévia documentados acima. A publicação e validação do projeto no GitHub Pages continuam na Parte 5.

## Publicação no GitHub Pages — Parte 5

O envio de jogos é separado do repositório de trabalho: **Enviar tudo num commit** publica em `cslucas106/meus-apps`, na branch principal configurada; **Branch + PR** prepara a publicação no mesmo repositório para revisão antes do merge. O repositório selecionado continua sendo a origem de leitura e contexto, nunca o destino de gravação de um jogo reconhecido. Arquivos locais de jogo (HTML, CSS, JavaScript, imagens, áudio, spritesheets, mapas e JSON) precisam estar no repositório e manter seus caminhos relativos. Para o repositório central de aplicativos, use a pasta própria do jogo dentro de `meus-apps`, sem substituir o `index.html` da página inicial.

Antes da publicação, o PocketCode cria uma pasta exclusiva em `meus-apps` (usa o nome da pasta do projeto ou o título do HTML; se já existir, escolhe um sufixo livre), envia os arquivos gerados e copia recursos existentes dentro da pasta de origem do jogo. Se não conseguir conferir a árvore de origem ou de destino, interrompe a operação sem gravar o jogo no repositório principal. Depois da publicação ou da criação do PR, o PocketCode reúne o HTML principal e suas dependências locais conhecidas e confere:
- referências de folhas CSS e scripts locais no HTML;
- referências estáticas a imagens, áudio, mapas e outros recursos em HTML, CSS e chamadas Phaser `load.*`;
- presença dos caminhos na entrega ou na árvore da branch.

O resultado aparece no status do card junto ao estado do GitHub Pages. Se houver arquivos não localizados, confira-os antes de considerar a publicação pronta. Se a branch publicada pelo Pages for diferente da branch de trabalho, o app orienta levar as mudanças à branch configurada por meio de PR.

**Conferência final:** abra o link do GitHub Pages depois que o deploy terminar e teste o início do jogo, imagens, áudio e controles no navegador. A conferência automática cobre referências estáticas; caminhos montados dinamicamente, recursos externos, carregamento condicionado a eventos e comportamento real do jogo ainda exigem teste no site publicado. A prévia isolada continua sendo uma etapa anterior, não uma prova de publicação.

## Exemplos de uso — Parte 6

Os pedidos abaixo são modelos: troque tema, regras, quantidade de fases e controles conforme a ideia. A IA deve começar com uma versão pequena, completa e jogável.

### Chat livre

Peça um único HTML completo, com Phaser 3.90.0 carregado pela URL fixa:

> Crie um jogo de corrida visto de cima, chamado Corrida Neon. Faça uma pista curta, controles por toque para virar e acelerar, cronômetro, três voltas, tela de resultado e botão para jogar novamente. Use formas e gráficos procedurais para não depender de imagens externas. Entregue um HTML completo para eu abrir na prévia e baixar.

O Chat livre não está conectado a um repositório durante essa geração. O HTML pode ser pré-visualizado e baixado, mas não é publicado automaticamente no GitHub Pages.

### Modo Código

Selecione primeiro o repositório público que receberá o jogo (por exemplo, `meus-apps`) e peça uma pasta exclusiva:

> Crie na pasta `corrida-neon/` um jogo Phaser 3.90.0 com `index.html`, `style.css` e `game.js`. Faça uma corrida curta com controles por toque, três voltas, cronômetro, tela de resultado e reinício. Use gráficos procedurais nesta primeira versão. Inclua o bloco JSON declarativo `testes` para início, controles, movimento e resultado. Não altere arquivos fora dessa pasta nem o `index.html` da raiz do site.

Para evoluir, peça uma mudança limitada e nomeie o arquivo ou a pasta que deve ser lida:

> Leia os arquivos de `corrida-neon/`. Adicione efeitos sonoros locais e uma tela de pausa, mantendo os controles atuais. Atualize os testes declarativos para cobrir pausa e retomada.

### Revisão e publicação

1. Abra a prévia e leia o resultado da autoverificação; corrija falhas antes de enviar.
2. Confira o diff. Para uma mudança relevante, prefira **Branch + PR** em vez de commit direto.
3. Verifique o aviso de dependências no card. Ele procura referências estáticas conhecidas e caminhos presentes na entrega ou na árvore da branch; não consegue provar caminhos calculados dinamicamente.
4. Depois que a PR for revisada e integrada à branch configurada no GitHub Pages, espere o deploy terminar e abra o endereço publicado.
5. Teste em celular e desktop: início, controles por toque/teclado, redimensionamento, imagens, áudio, colisões, transições e reinício.

**Importante:** não é necessário selecionar `meus-apps` como repositório ativo. O PocketCode usa o repositório ativo somente como origem para ler o projeto e envia o jogo reconhecido para uma pasta exclusiva em `meus-apps`. O repositório `Pocket-code-AI` não recebe os arquivos do jogo. No primeiro uso, o token do GitHub precisa ter acesso de escrita a `meus-apps`.

## Tecnologias alternativas

- **Canvas 2D** e **Three.js** continuam disponíveis quando pedidos explicitamente, conforme suas skills existentes. Não são apresentados como adaptadores Phaser.
- Godot, Unity, Unreal, GameMaker, Construct, GDevelop, Defold, Cocos, PixiJS e Babylon.js ainda não têm adaptador registrado. O PocketCode explica a limitação em vez de gerar código fingindo compatibilidade.

## Fechamento do Projeto 1

As Partes 1 a 6 cobrem seleção do motor, prévia isolada, capacidade de criação, autoverificação de jogabilidade, conferência de dependências para publicação e documentação de uso com exemplos. A conclusão do Projeto 1 depende da revisão e integração desta documentação e de todos os testes da Parte 6.

A publicação automática em `meus-apps` faz parte do fluxo de jogos. O repositório de trabalho é apenas a origem de leitura; o destino é fixo e os jogos são gravados em pastas próprias. O app deve falhar de forma segura quando não conseguir publicar, sem fazer fallback para o repositório principal.
