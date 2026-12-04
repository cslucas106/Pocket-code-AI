# Motores de jogos no PocketCode AI

## Objetivo

O registro de motores é uma capacidade compartilhada da plataforma, usada pelo **Chat livre** e pelo **Modo Código**. A seleção só se aplica quando o pedido realmente é criar um jogo.

- Se a pessoa pedir um jogo sem indicar motor, o padrão é **Phaser 3.90.0**.
- Se indicar explicitamente Canvas 2D ou Three.js, a IA respeita a tecnologia já documentada e não troca por Phaser.
- Se indicar um motor ainda não integrado, a IA explica a limitação e não simula compatibilidade nem faz uma troca silenciosa.
- Páginas, ferramentas, animações e cenas 3D que não sejam jogos continuam no fluxo atual, sem Phaser obrigatório.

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

A Skill do Phaser descreve os dois formatos e mantém a mesma versão fixa da biblioteca.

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

## Tecnologias alternativas

- **Canvas 2D** e **Three.js** continuam disponíveis quando pedidos explicitamente, conforme suas skills existentes. Não são apresentados como adaptadores Phaser.
- Godot, Unity, Unreal, GameMaker, Construct, GDevelop, Defold, Cocos, PixiJS e Babylon.js ainda não têm adaptador registrado. O PocketCode explica a limitação em vez de gerar código fingindo compatibilidade.

## Próximas partes

A Parte 2 cobre a execução isolada e a resolução de recursos estáticos. Ainda ficam para as próximas partes:

- ampliação da capacidade de criação para diferentes gêneros e sistemas de jogo;
- verificações específicas de jogabilidade (controles, movimentação, colisões, cenas e progressão), sem confundir a abertura da prévia com um jogo funcional;
- exportação e publicação no GitHub Pages;
- acabamento, exemplos e documentação final.

Não declarar o Projeto 1 concluído antes dessas etapas e de seus testes.
