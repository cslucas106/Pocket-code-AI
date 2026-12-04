# Motores de jogos no Chat livre

## Objetivo e escopo da Parte 1

O Chat livre continua sendo o lugar para criar páginas, experiências visuais e jogos sem conectar um repositório. A seleção de motor só se aplica quando o pedido realmente é criar um jogo.

- Se a pessoa pedir um jogo sem indicar motor, o padrão é **Phaser 3.90.0**.
- Se indicar explicitamente uma tecnologia alternativa já documentada, a IA respeita a escolha e não troca por Phaser.
- Se indicar um motor ainda não integrado, a IA explica a limitação e não simula compatibilidade nem faz uma troca silenciosa.
- Páginas, ferramentas, animações e cenas 3D que não sejam jogos continuam no fluxo atual, sem Phaser obrigatório.

## Registro e responsabilidade

`js/motores-jogos.js` mantém `ADAPTADORES_JOGOS`, o registro inicial dos motores que o PocketCode reconhece como adaptadores. Cada entrada identifica:

| Campo | Responsabilidade |
|---|---|
| `id` | Identificador estável do adaptador |
| `nome` e `aliases` | Nome e formas explícitas de seleção |
| `versao` e `script` | Versão e carregamento reproduzível |
| `estado` | Maturidade real da integração |
| `skill` | Manual que orienta a geração |

Nesta primeira fundação, Phaser é o único adaptador registrado. O estado `fundacao` é intencional: o app já detecta Phaser na prévia e mostra o aviso existente, mas ainda não oferece suporte completo aos recursos de imagem e áudio carregados de caminhos do repositório.

Canvas 2D e Three.js continuam disponíveis como tecnologias documentadas para pedidos explícitos; não são apresentados como adaptadores Phaser nem como motores totalmente integrados.

## Skill do Phaser

A skill `jogos/phaser.md` é mantida em `js/skills-iniciais.js`, junto às skills iniciais do repositório central `minhas-skills`. O conteúdo também é incorporado ao prompt do Chat livre quando o pedido é reconhecido como jogo, para que a orientação funcione mesmo se a pessoa ainda não tiver criado ou atualizado seu repositório de skills.

A skill orienta o uso de uma versão fixa do Phaser, estrutura de cenas, escala responsiva, controles por toque, ciclo de atualização, colisões e recursos procedurais para a prévia atual.

## Fluxo de seleção

1. `js/prompts.js` acrescenta as instruções de motor somente no ramo do Chat livre.
2. `motorJogoTxt(texto)` retorna vazio para pedidos que não parecem ser jogos.
3. Para jogos, verifica tecnologias explicitamente pedidas:
   - Canvas 2D e Three.js seguem as skills existentes, sem substituição automática.
   - Godot, Unity, Unreal, GameMaker, Construct, GDevelop, Defold, Cocos, PixiJS e Babylon.js são identificados como motores ainda não registrados.
   - Sem alternativa explícita, Phaser é selecionado como padrão.
4. `js/chat-render.js` mantém a regra geral do Chat livre; `js/previa.js` mantém a detecção e o aviso Phaser já existentes.

A identificação textual é uma proteção auxiliar. A IA continua responsável por interpretar a intenção e não deve aplicar o motor a um pedido que não seja de jogo.

## Contrato para futuros adaptadores

Um novo motor só deve entrar no registro depois que sua integração tiver, no mínimo:

- identificador, nome, aliases e versão fixada;
- skill própria e instruções de geração;
- estratégia de prévia isolada e carregamento de recursos;
- verificações específicas de inicialização, controles, cenas e erros;
- estratégia de exportação/publicação compatível com o GitHub Pages.

As próximas partes do Projeto 1 cobrem execução/prévia, capacidade de criação, autoverificação e publicação. Esta Parte 1 não declara essas etapas concluídas nem altera o fluxo de commit, PR ou deploy.
