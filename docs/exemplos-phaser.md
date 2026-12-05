# Exemplos práticos de jogos Phaser no PocketCode AI

Este material reúne pedidos que você pode copiar e adaptar. O Phaser 3.90.0 é escolhido automaticamente quando o pedido é criar um jogo sem especificar outro motor.

## 1. Jogo de plataforma

**Pedido inicial (Modo Código):**

> Crie na pasta `ilha-das-nuvens/` um jogo de plataforma 2D com Phaser 3.90.0. O personagem deve andar e pular por uma fase curta com plataformas, moedas e uma chegada. Inclua controles grandes por toque, teclado como alternativa, contador de moedas, tela de vitória e botão de reinício. Faça o cenário com gráficos procedurais nesta primeira versão. Entregue `index.html`, `style.css` e `game.js`, sem build e sem arquivos fora dessa pasta. Inclua testes declarativos para inicialização, movimento, colisão e vitória.

**Pedido de evolução:**

> Leia os arquivos de `ilha-das-nuvens/`. Adicione um checkpoint no meio da fase e uma tela de pausa. Preserve os controles atuais e atualize os testes declarativos para conferir pausa, retomada e checkpoint.

## 2. RPG de exploração

**Pedido inicial:**

> Crie na pasta `trilha-da-floresta/` um pequeno RPG de exploração com Phaser 3.90.0. Faça um mapa compacto, personagem controlado por toque, três pontos de interesse, um NPC com diálogo curto, uma missão simples e um item coletável. Inclua objetivo visível, HUD, tela de conclusão e reinício. Priorize uma missão completa em vez de um mundo enorme. Separe os arquivos e inclua testes declarativos para início, interação, coleta e conclusão.

## 3. Corrida

**Pedido inicial:**

> Crie na pasta `corrida-neon/` um jogo de corrida visto de cima com Phaser 3.90.0. Faça uma pista curta, controles por toque para virar e acelerar, cronômetro, três voltas, checkpoints e tela de resultado. Use formas procedurais, sem imagens externas por enquanto. Inclua botão para reiniciar e testes declarativos para inicialização, controles, movimento e fim da corrida.

## 4. Estratégia e defesa

**Pedido inicial:**

> Crie na pasta `defesa-da-ilha/` um jogo pequeno de estratégia e defesa com Phaser 3.90.0. Use uma grade simples, recursos limitados, dois tipos de torre, inimigos que seguem um caminho e três ondas. Permita selecionar e posicionar torres por toque, mostre recursos e vidas, e apresente vitória ou derrota com opção de reiniciar. Mantenha os custos e atributos em dados fáceis de ajustar. Inclua testes declarativos para posicionamento, recursos, ondas e resultado.

## 5. Puzzle

**Pedido inicial:**

> Crie na pasta `quebra-circuito/` um puzzle de combinar peças em uma grade pequena com Phaser 3.90.0. Use controles por toque, instruções curtas, contador de movimentos, detecção de solução, botão de reinício e uma mensagem de conclusão. Inclua testes declarativos para seleção, atualização do tabuleiro e condição de vitória.

## 6. Chat livre versus Modo Código

| Recurso | Chat livre | Modo Código |
|---|---|---|
| Formato | Um HTML completo | Pasta com HTML, CSS e JS separados |
| Repositório | Não grava no GitHub durante a geração | Trabalha no repositório e branch selecionados |
| Prévia | Prévia do HTML gerado | Prévia isolada com leitura dos recursos locais reconhecidos na branch |
| Entrega | Baixar o HTML | Commit ou Branch + PR |
| Publicação | Não automática | GitHub Pages do repositório configurado |

No Chat livre, peça um HTML autocontido e prefira formas procedurais ou recursos externos confiáveis. Para organizar arquivos e publicar, use o Modo Código e selecione explicitamente o repositório público de destino antes de gerar o jogo.

## 7. Checklist de revisão

- [ ] O jogo inicia sem erro no console da prévia.
- [ ] Os controles principais funcionam por toque; teclado é complementar.
- [ ] O canvas se adapta a telas estreitas e à rotação.
- [ ] Colisões, pontuação, fases e condições de vitória/derrota funcionam.
- [ ] Existe uma forma clara de pausar ou reiniciar quando fizer sentido.
- [ ] O bloco JSON `testes` corresponde a elementos e estados que o jogo realmente publica.
- [ ] O diff não altera arquivos fora da pasta pretendida.
- [ ] As referências estáticas de CSS, JS, imagens, áudio e mapas apontam para arquivos existentes.
- [ ] Depois do merge na branch publicada, o jogo foi aberto e testado no endereço real do GitHub Pages.

## 8. Limites que devem ser lembrados

- Phaser 3.90.0 é carregado por URL fixa; não há instalação de pacotes nem etapa de build no PocketCode.
- Na prévia do Modo Código, recursos locais reconhecidos são lidos da branch ativa, com limite de 40 arquivos, 4 MB por arquivo e 12 MB no total.
- Caminhos montados dinamicamente, recursos externos e carregamento condicionado a eventos podem escapar da análise estática.
- O teste declarativo verifica somente os cenários que foram descritos; não prova diversão, equilíbrio ou ausência de todos os bugs.
- A checagem de publicação procura dependências estáticas conhecidas. O teste final no site publicado continua sendo manual.
- O envio de um jogo reconhecido grava sempre em `cslucas106/meus-apps` (`REPO_JOGOS`, `js/projetos-destino.js`), numa pasta própria criada pelo app, e copia os recursos locais da pasta de origem; o repositório selecionado é só a origem de leitura. O destino é fixo de propósito, para que um jogo não caia por acidente no repositório do próprio PocketCode. Em um fork, troque `REPO_JOGOS` pelo seu repositório.
- Canvas 2D e Three.js podem ser pedidos explicitamente. Para motores sem adaptador, como Godot ou Unity, o PocketCode deve explicar a limitação em vez de fingir suporte.
