/* Skills que entram no repositório minhas-skills quando o app cria ele (Ajustes → 📚 Skills → Criar). Depois são do usuário:
   ele muda, apaga ou cria outras pelo chat ("crie uma skill de…"). Cada uma: --- nome / descricao --- e passos curtos. */

const LEIAME = `# Minhas skills

Manuais que a IA do PocketCode AI lê quando o pedido tem a ver com eles, em qualquer modo (Código, Chat livre e Vídeo).

- Cada pasta é uma área: \`jogos/\`, \`videos/\`, \`sites/\`, \`design/\`… (pode criar outras, em minúsculas).
- Cada skill é um arquivo \`area/nome.md\` que começa assim:

\`\`\`
---
nome: nome-da-skill
descricao: quando usar, numa frase
---
\`\`\`

- No app: o botão **📚 Skill** (em cima da caixa de mensagem) fixa uma skill no chat; sem fixar, a IA vê a lista e lê a que precisar.
- No modo Vídeo, as skills de \`videos/\` aparecem em **Direção** e as de \`remotion/\` em **Cenas animadas pela IA** (a IA as segue ao escrever o código da animação).
- Para criar: peça no chat "crie uma skill de…" e toque em **💾 Salvar** no card.
`;

const THREEJS = `---
nome: threejs-3d
descricao: Jogos e cenas 3D no navegador com Three.js, num app que abre na prévia do celular
---

# Three.js 3D (sem build)

1. Carregar o Three.js depende do modo:
   - **Chat livre** (um arquivo HTML só): \`<script type="module">\` com o importmap de three@0.160.0 que o app pede, e \`import * as THREE from "three"\`.
   - **Modo Código** (vários arquivos com script comum, sem import): \`<script src="https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js"></script>\` antes dos seus scripts (variável global THREE; a partir da 0.160 o three.min.js não existe mais).
2. Organize por assunto: cena (renderer, câmera, luzes), mundo (objetos), controles, jogo (regras e laço). No modo Código, cada parte num arquivo pequeno (\`cena.js\`, \`mundo.js\`, \`controles.js\`, \`jogo.js\`), carregados em ordem.
3. Renderer: \`new THREE.WebGLRenderer({ antialias: true })\`, \`setPixelRatio(Math.min(devicePixelRatio, 2))\` e tamanho da janela; refaça o tamanho no \`resize\` (câmera.aspect + updateProjectionMatrix).
4. Luz: uma HemisphereLight fraca + uma DirectionalLight com sombra só se precisar (sombra pesa no celular).
5. Laço com \`requestAnimationFrame\` e tempo real (\`clock.getDelta()\`, no máximo 0.05) para o jogo andar igual em qualquer celular.
6. Performance no celular: poucos objetos, reaproveite geometrias e materiais, MeshLambertMaterial ou MeshStandardMaterial simples, nada de texturas enormes.
7. Toque: siga a skill jogos/controles-touch (joystick virtual e botões grandes). Teclado também funciona (setas/WASD).
8. Sempre tenha tela de início (toque para começar), pontuação na tela (HTML por cima do canvas) e reiniciar.
`;

const PHASER_SKILL = `---
nome: phaser-jogos
descricao: Criação de jogos 2D no navegador com Phaser 3, priorizando celular, toque e prévia isolada
---

# Jogos com Phaser 3

1. **Motor e carregamento**
   - Para jogos sem outro motor explicitamente solicitado, use exclusivamente Phaser 3.90.0. Não misture exemplos de Phaser 4.
   - **Chat livre:** entregue um único HTML completo. Carregue a versão fixa com \`<script src="https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js"></script>\` antes do código do jogo.
   - **Modo Código:** organize o jogo na pasta do projeto em \`index.html\`, \`style.css\` e arquivos JavaScript pequenos (por exemplo, \`game.js\` e \`controls.js\`). Carregue Phaser pela mesma URL fixa antes dos scripts do jogo, sem \`import\` de pacote nem etapa de build.
   - Não use \`latest\`, URLs sem versão, importações de pacote que exigem build ou dependências instaladas.
   - Não aplique Phaser a páginas, formulários, animações ou cenas 3D que não sejam jogos.

2. **Estrutura**
   - Separe conceitualmente configuração, cenas, estado, regras, controles e interface, mesmo quando tudo estiver no mesmo HTML.
   - Use cenas distintas para início/menu, jogo e fim quando isso fizer sentido.
   - Crie o jogo com \`new Phaser.Game(config)\`; mantenha o código organizado e evite variáveis globais desnecessárias.
   - Use \`Phaser.AUTO\` para permitir WebGL com fallback para Canvas.

3. **Celular e redimensionamento**
   - Faça o contêiner e o canvas ocuparem a área disponível sem causar rolagem da página.
   - Configure \`scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.CENTER_BOTH }\` e trate mudanças de tamanho quando necessário.
   - Use \`touch-action: none\` somente na área de jogo e não bloqueie controles ou acessibilidade fora dela.
   - Os controles principais precisam funcionar por toque, sem depender de teclado ou hover. Teclado pode ser um complemento.

4. **Jogabilidade**
   - Use o ciclo \`update(time, delta)\` do Phaser; converta delta para segundos quando calcular movimento e limite saltos grandes de tempo.
   - Prefira Arcade Physics para colisões 2D simples. Configure gravidade, corpos e colisões explicitamente.
   - Separe estado de jogo (início, jogando, pausa e fim), pontuação, vidas e progressão.
   - Inclua instruções visíveis, feedback de ações e uma forma clara de reiniciar.

5. **Modelos de gênero e sistemas de jogo**
   - Antes de codificar, transforme o pedido em um escopo jogável: fantasia/tema, objetivo, ciclo principal (o que o jogador faz repetidamente), condição de vitória/encerramento, controles, duração aproximada e recursos necessários. Se faltar uma decisão que mude muito o jogo, faça uma pergunta curta; caso contrário, escolha uma solução simples e informe a suposição.
   - **Plataforma:** planeje mundos e plataformas, gravidade, aceleração, salto, câmera, pontos de controle e obstáculos; ajuste a física para o tamanho da tela e para controles de toque.
   - **RPG e exploração:** organize áreas/mapas, pontos de interesse, personagens/NPCs, diálogos, missões, inventário e evolução. Comece com uma área pequena e uma missão completa, em vez de prometer um mundo enorme.
   - **Corrida:** defina pista, direção/curvas, aceleração e frenagem, limites da pista, voltas, checkpoints, cronômetro e adversários simples quando pedidos.
   - **Estratégia e defesa:** represente tabuleiro/grade, recursos, unidades ou estruturas, custos, alcance, tempo de recarga, objetivos e condições de vitória/derrota; mantenha regras e balanceamento em dados fáceis de ajustar.
   - **Ação e sobrevivência:** implemente movimentação, ameaças abstratas, padrões previsíveis, tempo de recarga, itens, saúde/vidas, dificuldade gradual e condições claras de fim; priorize legibilidade e resposta dos controles.
   - **Puzzle e quebra-cabeça:** defina regras verificáveis, estado do tabuleiro, ações permitidas, detecção de solução, feedback, reinício e, quando fizer sentido, desfazer.
   - Não force um gênero em outro: adapte câmera, física, interface, ritmo e progressão ao tipo de jogo solicitado. Se o pedido combinar gêneros, identifique qual é o ciclo principal e trate os demais como sistemas secundários.
   - Construa uma primeira versão pequena, mas completa e jogável, antes de adicionar conteúdo: início → partida → resultado → reinício. Use dados/configurações para fases, inimigos, itens e dificuldade, evitando duplicar lógica.
   - Menus, HUD, personagens, animações, colisões, áudio, salvamento e progressão entram conforme o escopo. Não adicione sistemas só para preencher uma lista; cada sistema precisa apoiar o objetivo do jogo.
   - Explique no próprio jogo como começar, quais são os controles e como vencer. Garanta que ações essenciais possam ser feitas por toque; teclado é complementar.
   
6. **Recursos e prévia atual**
   - Para a primeira prévia, prefira gráficos procedurais com \`this.add.graphics()\`, formas, texto e partículas simples. Assim o jogo não depende de arquivos externos.
   - **Modo Código:** use caminhos relativos à pasta do \`index.html\` para imagens, áudio, spritesheets e mapas. A prévia resolve recursos estáticos presentes na branch ativa, dentro dos limites documentados; caminhos calculados dinamicamente podem não ser detectados.
   - **Chat livre:** sem repositório de arquivos, prefira recursos externos confiáveis ou gráficos procedurais; não invente caminhos locais. Não afirme que um recurso foi testado quando não foi.
   - Não invente arquivos, caminhos ou recursos que não foram entregues.
   - Evite áudio automático antes de uma interação do usuário; respeite as políticas de reprodução do navegador.

7. **Qualidade**
   - Mantenha cenas, controles e HUD legíveis em telas estreitas.
   - Evite loops próprios concorrentes com o loop do Phaser, timers desnecessários e recriação de objetos a cada quadro.
   - Trate estados vazios e erros de carregamento com uma mensagem útil.
   - Antes de concluir, confira inicialização, redimensionamento, controles por toque, colisões, reinício e console da prévia.
   - Ao entregar um jogo Phaser interativo, inclua um bloco chamado testes, em JSON declarativo (nunca JavaScript), com cenários de início, controles, movimento, colisões e transição de cena, conforme o que implementou.
   - Use phaser para confirmar a inicialização; cena para a cena ativa; toque e pressionar com seletor @jogo para simular controles; aguardar para dar tempo aos quadros; posicao para conferir movimento; dado para pontuação/vidas/colisões/fase em scene.data; objetos e corpos para conferir entidades e corpos físicos; recurso para confirmar textura, áudio, tilemap ou JSON no cache do Phaser.
   - Nomeie entidades relevantes com setName("player") e publique valores testáveis com scene.data.set("chave", valor). Não invente resultados esperados: use os valores que o próprio jogo atualiza.
`;

const CANVAS2D = `---
nome: jogo-2d-canvas
descricao: Jogos 2D simples (plataforma, nave, cobrinha, quebra-cabeça) com canvas, sem biblioteca
---

# Jogo 2D com canvas

1. Um \`<canvas>\` que ocupa a tela; desenhe numa resolução lógica fixa (ex.: 360×640 em pé) e escale com CSS, usando \`devicePixelRatio\` para não borrar.
2. Separe por assunto: estado e regras, desenho, controles, sons (Web Audio, sons curtos gerados por código). No modo Código, um arquivo para cada (\`jogo.js\`, \`desenho.js\`, \`controles.js\`, \`sons.js\`); no Chat livre, tudo num HTML só, com essas partes em ordem.
3. Laço: \`requestAnimationFrame\` com dt em segundos (limite 0.05). Atualiza e depois desenha; nada de \`setInterval\`.
4. Estados claros: \`inicio\`, \`jogando\`, \`pausa\`, \`fim\`. Toque/clique muda de estado.
5. Colisão: caixas (AABB) ou círculos; poucos objetos, guardados em arrays simples.
6. Dificuldade que sobe aos poucos (velocidade, quantidade) e recorde salvo no localStorage (com try/catch).
7. Visual: formas e cores (sem imagens externas), fundo com profundidade (2 ou 3 camadas que andam em velocidades diferentes).
8. Teste mental: dá para jogar só com o polegar, em pé, no celular?
`;

const TOUCH = `---
nome: controles-touch
descricao: Controles de toque para jogos no celular (joystick virtual, botões, deslizar)
---

# Controles de toque

1. Use Pointer Events (\`pointerdown\`, \`pointermove\`, \`pointerup\`, \`pointercancel\`) e \`touch-action: none\` no canvas e nos botões; guarde o \`pointerId\` para vários dedos.
2. Joystick virtual: aparece onde o dedo encosta na metade esquerda da tela; raio de uns 60 px; devolve x e y de -1 a 1 (zona morta de 0,15).
3. Botões de ação: redondos, no mínimo 64 px, na metade direita, embaixo, semitransparentes, com estado apertado visível.
4. Deslizar (swipe): distância mínima de 30 px e menos de 300 ms; decida pela direção maior.
5. Nunca dependa de hover nem de teclado; mas aceite teclado também (setas, WASD, espaço) para testar no computador.
6. Evite o zoom e a rolagem da página: \`<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">\` e \`overscroll-behavior: none\`.
7. Vibração curta (\`navigator.vibrate?.(20)\`) ao pegar algo ou bater, se o aparelho deixar.
`;

const DOCUMENTARIO = `---
nome: diretor-documentario
descricao: "Estilo de direção de vídeo documentário: calmo, informativo, com contexto e conclusão"
---

# Estilo documentário

- Ritmo calmo: cenas um pouco mais longas, uma ideia por cena.
- Abertura com uma pergunta de curiosidade, sem exagero ("O que os números dizem sobre…?").
- Antes de cada número, uma frase de contexto (o que é, de quando é). Depois, o que ele quer dizer.
- Prefira comparação (antes e depois, um lugar e outro) a número solto.
- Transições suaves: "deslizar" e "subir"; "corte" só para um número muito forte.
- Termine com uma conclusão curta e honesta, sem sensacionalismo, e com um convite para pensar.
- Tom: de professor que gosta do assunto. Nada de gírias nem gritos.
`;

const TIKTOK = `---
nome: diretor-tiktok
descricao: "Estilo de direção de vídeo curto viral (TikTok, Reels, Shorts): gancho forte e ritmo rápido"
---

# Estilo TikTok / Reels

- Os 2 primeiros segundos decidem tudo: comece pelo número ou fato mais surpreendente, ou por um desafio ("Aposto que você não sabia…").
- Frases curtíssimas: uma por cena, de 2 a 3 segundos. Corte o que não for essencial.
- Ritmo rápido e variado: alterne número, lista, comparação; transições "corte" e "zoom".
- Fale com a pessoa ("você"), use perguntas ("Sabe quanto é?") e suspense curto antes de revelar.
- Termine com algo que dê vontade de comentar ou compartilhar ("Qual te surpreendeu mais?").
- Hashtags do post: 3 a 5, do assunto e uma geral (#VocêSabia, #Curiosidades).
`;

const LANDING = `---
nome: landing-page
descricao: Página de apresentação (landing page) de um produto, serviço ou evento, bonita no celular
---

# Landing page

1. Estrutura: topo com título forte + uma frase + botão de ação; benefícios (3 cartões); como funciona (3 passos); depoimento ou números; perguntas frequentes; chamada final; rodapé.
2. Mobile primeiro: uma coluna, textos de 16 a 18 px, botões com 48 px de altura, espaço generoso.
3. Um só botão de ação principal, sempre com o mesmo texto e a mesma cor (ex.: "Quero participar").
4. No modo Código: \`index.html\` (só a estrutura), \`style.css\` (variáveis de cor e fonte no :root), \`script.js\` (menu, perguntas que abrem e fecham). No Chat livre: um HTML só, com o CSS e o script dentro.
5. Nada de imagens de banco que não existem: use formas, gradientes, emojis grandes ou SVG feito no código.
6. Acessível: contraste bom, textos alternativos, títulos em ordem (h1, h2…), foco visível.
7. Textos de exemplo realistas e curtos, que o usuário troca depois.
`;

const PALETA = `---
nome: paleta-e-tipografia
descricao: Escolher cores e fontes que combinam para sites, apps e jogos
---

# Paleta e tipografia

1. Paleta: 1 cor de destaque, 1 de fundo, 1 de superfície (cartões), 2 de texto (forte e suave) e 1 de erro. Guarde como variáveis CSS no :root.
2. Contraste: texto normal com pelo menos 4,5:1 sobre o fundo; confira o texto suave também.
3. Tema escuro: fundo quase preto azulado (ex.: #0f172a), superfície um pouco mais clara, destaque vivo. Tema claro: fundo #f8fafc, texto #0f172a.
4. Fontes: no máximo duas (uma para títulos, outra para texto). Sem internet, use a pilha do sistema: \`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif\`.
5. Escala de tamanhos: 14, 16, 20, 24, 32, 40 px; altura de linha 1,4 a 1,6 no texto.
6. Espaçamento em múltiplos de 4 ou 8 px; cantos arredondados iguais em tudo (ex.: 12 px).
7. Mostre a paleta escolhida num comentário no topo do CSS, com o nome de cada cor e onde ela é usada.
`;

const REMOTION = `---
nome: animacoes-remotion
descricao: "Como escrever cenas animadas fluidas: tempo, mola, escala e cores do tema"
---

# Animações no Remotion (cenas animadas pela IA)

1. Tudo se move em função do quadro: use p (progresso de 0 a 1) ou f; nada de valores fixos que não mudam.
2. Entrada com mola(atraso): comece cada peça com um atraso diferente (0, 6, 12…) para elas não aparecerem juntas.
3. Use entre(a, b, ini, fim) para mover, crescer ou mudar a opacidade; termine a animação antes de p = 0,8 para o resultado ficar parado na tela.
4. Um elemento principal por cena, grande e centralizado; no máximo 3 elementos secundários.
5. Cores só de cor (destaque, brilho, texto, fundo): assim a animação combina com o tema do vídeo.
6. Números na tela sempre com texto(id) ou conta(id, k); o número deve terminar de contar junto com a fala.
7. Margens de 8% nos lados e texto com fontSize de pelo menos 60 no viewBox de 1000.
8. Repetição (várias moedas, barras, pontos): faixa(n).map, com n pequeno (até 30).
`;

const SKILLS_INICIAIS = {
  'README.md': LEIAME,
  'jogos/phaser.md': PHASER_SKILL,
  'jogos/threejs-3d.md': THREEJS,
  'jogos/jogo-2d-canvas.md': CANVAS2D,
  'jogos/controles-touch.md': TOUCH,
  'videos/diretor-documentario.md': DOCUMENTARIO,
  'videos/diretor-tiktok.md': TIKTOK,
  'remotion/animacoes-remotion.md': REMOTION,
  'sites/landing-page.md': LANDING,
  'design/paleta-e-tipografia.md': PALETA
};

export { SKILLS_INICIAIS, PHASER_SKILL };
