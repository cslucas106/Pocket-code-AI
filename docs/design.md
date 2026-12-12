# Identidade visual do PocketCode AI — Redesign (Opção B, Estúdio criativo)

> Guia da identidade visual aplicada no Redesign. Direção escolhida pelo Lucas em 04/12/2026.
> Regras permanentes em `CHATGPT-LEIAME.md`; plano do trabalho em `peppin-leiame.md`.

## Conceito

Ferramenta criativa e técnica, acessível a quem está começando, com prioridade para o celular.
Escuro, mas menos preto e mais azulado que o original; verde-água como assinatura; índigo como
apoio para IA; cada modo com um acento discreto, sem que cor de modo se confunda com
erro/sucesso. Hierarquia por tamanho, peso e espaço — não só por cor.

O que **não** muda: fluxos, nomes, seletores e classes funcionais, recursos, ordem dos scripts
e a prévia isolada com fundo branco.

## Tokens (`css/style.css`, `:root`)

### Fundos, superfícies e bordas

| Token | Valor | Uso |
|---|---|---|
| `--bg` | `#0b1220` | Fundo do app |
| `--surface` | `#131a2a` | Cartões, seções, cabeçalho, nav |
| `--surface-2` | `#1a2438` | Superfície elevada / hover de lista |
| `--surface-3` | `#1c2740` | Diálogos, sheet, prévia |
| `--disabled` | `#1a2438` | Superfície de controle desabilitado ou vazio (mesmo tom de `--surface-2`); texto `--muted` — nunca `opacity` sobre a marca |
| `--border` | `#2b3a55` | Bordas padrão |
| `--border-strong` | `#3d4f6e` | Bordas de campo em repouso |
| `--text` | `#e6edf3` | Texto principal (15,85:1 sobre `--bg`, AAA) |
| `--muted` | `#9aa7b8` | Texto secundário / metadados (7,66:1 sobre `--bg`, AA a 12 px) |

### Marca e apoio

| Token | Valor | Uso |
|---|---|---|
| `--brand` | `#10b981` | Cor principal, ação primária, status "pronto" |
| `--brand-ink` | `#0b1220` | **Texto sobre `--brand`** — branco sobre `#10b981` dá só 2,54:1 e reprova; texto escuro dá 7,38:1 |
| `--brand-soft` | `#10b9811f` | Fundo suave da marca |
| `--accent` | `#6366f1` | Apoio / IA — nunca texto pequeno sobre fundo escuro (4,19:1) |
| `--accent-strong` | `#4f46e5` | Fundo sólido índigo com texto branco (6,29:1) |
| `--accent-text` | `#a5b4fc` | Texto índigo sobre fundo escuro (9,39:1) |

### Semânticas — nunca usar como cor de modo

| Token | Valor | Uso |
|---|---|---|
| `--success` | `#34d399` | Texto/ícone de sucesso sobre escuro (9,74:1) |
| `--danger` | `#f85149` | Borda/ícone de erro |
| `--danger-text` | `#ffa198` | Texto de erro sobre escuro (9,63:1) |
| `--danger-solid` | `#da3633` | Fundo sólido destrutivo, texto branco (4,61:1) |
| `--warning` | `#f0b429` | Aviso (10,04:1); texto claro de aviso `#ffd479` (13,33:1) |
| `--info` / `--link` | `#7db8ff` | Informação e link sobre escuro (9,07:1) |

### Cores de modo — acento discreto no cabeçalho (borda de 3 px)

| Modo | Token | Valor |
|---|---|---|
| Código | `--mode-code` | `#10b981` |
| Chat livre | `--mode-chat` | `#a5b4fc` |
| Vídeo | `--mode-video` | `#f97316` (texto laranja claro `#fdba74`, 11,10:1) |
| Mídia | `--mode-media` | `#67e8f9` (12,92:1 como texto) |
| Meus Cinematic | `--mode-cinematic` | `#c4b5fd` (violeta só como acento do modo) |
| Repositórios | `--mode-repos` | `#f0b429` |

**Sem aliases legados (Onda 3):** os nomes curtos antigos (`--c`, `--b`, `--t`,
`--m`, `--g`, `--g2`, `--i`, `--r`) foram aposentados; CSS e JS usam só os tokens
semânticos acima, e cor solta fora do `:root` é proibida (teste `onda-3`).

## Tipografia

Fonte de sistema, sem webfont. Monoespaçada só para código, caminho de arquivo e
modelo (`--mono`) — folha de escolha, título de chat e status em fonte normal (AV-027).

| Uso | Tamanho / peso / altura de linha |
|---|---|
| Título de tela (`--fs-tela`) | 20 px / 700 / 1,3 |
| Título de seção (`--fs-secao`, `.sec h3`) | 17 px / 600 / 1,4 |
| Campo (`--fs-campo`) | 16 px — abaixo disso o iOS dá zoom ao focar |
| Corpo / mensagem (`--fs-corpo`) | 15 px / 400 / 1,5 |
| Controle compacto (`--fs-compacto`) | 14 px — chip, valor de ajuste, linha densa |
| Rótulo / metadados / selo (`--fs-meta`) | 13 px / 1,4 — **mínimo absoluto** (AV-027); nada menor nem meios-pixels |

A escala é fechada: 13/14/15/16/17/20 px, e só ela (teste `onda-3`).

Truncamento com `…` sempre com o valor completo acessível (título/`aria-label`).

## Espaçamento, raio, elevação e movimento

- **Espaçamento:** escala `4 / 8 / 12 / 16 / 24 px` (`--sp-1` a `--sp-5`).
- **Raio:** `4 px` (`--raio-xs`, código inline e marca), `8 px` (`--raio-s`, selo e
  controle pequeno), `12 px` (`--raio-m`, botão, cartão, campo e painel de conteúdo)
  e `16 px` (`--raio-l`, só sobreposição: diálogo, senha, guia e folha);
  `999 px` só para pílula/chip e interruptor. Nenhum raio fora dessa escala.
- **Elevação:** nível 0 (fundo plano); nível 1, diálogos/sheet/prévia, sombra
  `0 8px 24px rgba(0,0,0,.45)`; nível 2, toast, `0 12px 32px rgba(0,0,0,.55)`.
- **Desktop:** coluna de **880 px** a partir de 900 px de largura (AV-040), folhas
  centralizadas com no máximo 720 px; o fundo `--bg` fica nas laterais.
- **Movimento (AV-030):** curto e da origem — folha sobe em 220 ms, diálogo
  entra com leve escala em 180 ms, toast sobe de baixo em 200 ms, troca de
  aba/modo só esmaece em 160 ms e a seta de pasta gira ao abrir/fechar.
  Transições de cor/fundo/borda em 150 ms. Nada decorativo nem que atrase o
  uso; `prefers-reduced-motion: reduce` desliga **todas** as animações e
  transições.

## Componentes

- **Botão primário:** fundo `--brand`, texto `--brand-ink`, altura mínima 44 px, raio
  12 px, peso 600. É a ação principal da tela — inclusive "Buscar dados e escrever
  roteiro" no Vídeo e "Gerar imagem" / "Gerar narração" na Mídia.
  **Botão IA:** fundo `--accent-strong`, texto branco, só para ações secundárias
  de IA (ex.: "Corrigir com a IA", "Continuar acompanhando").
  **Secundário/fantasma:** borda `--border-strong`, texto `--text`.
  **Destrutivo:** borda `--danger`, texto `--danger-text`; sólido só para a ação final.
  A seleção de tipo de vídeo (`.vc.on`) continua laranja: é o acento do modo
  Vídeo, não a ação principal; o mesmo vale para o ciano da Mídia (`.vaba.on`).
- **Desabilitado:** superfície `--disabled` **+** texto `--muted`, sem `opacity` por
  cima da cor da marca (cf. Claude `primary-disabled`) — vale para `.btn:disabled`,
  `.send:disabled` e `.send.vazio`. O motivo continua visível ao lado/abaixo
  (`.btn-motivo`, 12 px, `--muted`) — nunca desabilitado sem explicação.
- **Campo:** fundo `--surface`, borda `--border-strong`, raio 12 px, altura mínima
  44 px; auto-grow até 140 px, sem barra de rolagem enquanto o texto cabe
  (`#ta` com `overflow-y: hidden`; `grow()` só liga `auto` acima do teto) e
  voltando a uma linha quando vazio (o placeholder longo não infla a altura);
  foco: borda `--accent` **+ outline de 2 px** — o foco nunca é anulado.
- **Enviar:** só fica verde (`--brand`) quando há texto no campo; vazio, usa
  `--disabled` com a seta em `--muted` (`.send.vazio`, como v0/Replit/Perplexity
  fazem). O botão continua clicável e `send()` ignora o vazio; enquanto a IA
  responde ele vira ⏹ verde, com o motivo em `#snd-motivo`. O mesmo vale para
  **"Gerar narração"** (Mídia > Voz): sem texto, desabilitado com `--disabled`;
  o motivo do GitHub continua em `.btn-motivo` e o estado vazio (`.em`) explica
  que é para escrever o texto.
- **Toque:** mínimo **44 × 44 px** para todo alvo (chips, `.lk`, `✕` da miniatura,
  fechar do toast, botão de modo do cabeçalho). A área visual pode ser menor; a
  área de toque, não.
- **Feedback de toque:** `:active` com fundo `--surface-2` e escala 0,98.
- **Chips:** altura 44 px, rolagem horizontal com fade na borda direita indicando
  que há mais. O snap é obrigatório (`scroll-snap-type: x mandatory`) e alinha o
  início do botão (`scroll-snap-align: start`), então a rolagem nunca para no
  meio de um botão; `scroll-padding: 0 10px` deixa o último botão entrar inteiro.
- **Selo:** ícone + texto, nunca só bolinha: `✓ pronto`, `⏳ aguardando`, `✕ erro`,
  `! aviso`. Cor nunca é o único indicador de estado.
- **Toast** (`js/base.js`, `toast(m, ms, tipo)`): variantes `ok` / `erro` / `aviso`,
  **embaixo, acima do menu inferior** (AV-005) — nunca sobre o título nem sobre o
  campo com erro. A posição vem da altura real do `nav`, medida em `toast()`.
  Tocar em qualquer lugar fecha o aviso curto; aviso longo é progresso e só fecha
  no ✕. Trocar de modo não mostra toast, e erro de formulário fica só inline.
- **Estado vazio** (`.em`): título 17 px semibold + texto 13 px `--muted` + ação
  primária quando houver.
- **Carregamento:** skeleton com fundo `--surface-2`; nada de tela preta vazia.
  **Erro:** borda `--danger`, texto `--danger-text`, ação "Tentar de novo".
- **Espera longa** (AV-048/066): barra de progresso por etapa + tempo decorrido
  andando + estimativa rotulada como estimativa (se passar, diz que passou e
  continua), etapa atual com indicador animado discreto (desliga com
  `prefers-reduced-motion`) e estados em texto (pronta/agora/aguardando);
  **Cancelar** discreto em perigo, nunca com cara de ação principal; dizer se
  pode sair da tela. Progresso de processo longo mora na tela/folha, não em
  toast (AV-063).
- **Essencial × acabamento** (AV-045): o que decide o resultado fica visível; o
  resto recolhe num bloco com o resumo dos padrões atuais na cara e verbo para
  abrir (**Ajustar**). Ação principal de tela longa fica fixa embaixo,
  alcançável sem rolar tudo, com o motivo colado quando desabilitada.
- **Resultado em camadas** (AV-049): assistir → postar → arquivos recolhidos →
  refazer recolhido → novo (primário) → excluir discreto em perigo. Nada se
  repete entre camadas.
- **Apagar vários** (AV-064): **Selecionar vários** com checks visíveis, barra
  fixa **Excluir N** em perigo (desabilitada com motivo quando nada marcado) e
  uma confirmação só dizendo o que sai e que não dá para desfazer.
- **Estado ativo sem só-cor** (AV-067): chip/aba ativos com check, peso e
  contorno; botão de expandir com rótulo (**＋ Mais opções**), nunca só símbolo.
- **Controles nativos no tema:** `color-scheme: dark` global (player de áudio
  escuro, AV-054).

## Ícones

- **Interface:** SVG monocromático (`js/icones.js`, `ic('nome')`), mesmo traço do
  nav (24×24, traço 2, `currentColor`). Botão, aba, chip, título de seção, controle
  só com ícone **e valor de ajuste** usam `ic()` — opção de ajuste declara o ícone
  no campo `ic:` e a escolha renderiza ícone + nome (AV-041). **Escala fechada:**
  16 px selo, 20 px controle/botão/chip, 24 px nav e botão de modo; o tamanho vem
  do CSS, nunca do desenho. Opções de sheet podem ter ícone SVG, grupo (`grupo`),
  ativo com selo (`sel`) e perigo em vermelho; a folha tem alça, ✕ visível e fecha
  arrastando para baixo (AV-007).
- **Glifos de texto:** `✓` `✕` `✖` `▶` `↻` `⏹` `⚠` continuam como texto (são os
  selos de estado: `✓ pronto`, `✕ erro`, `⚠ aviso`). Cor nunca é o único indicador.
- **Emoji fica só em conteúdo/expressão:** texto da IA e do usuário, atalhos de
  prompt (`CHIPS`), nomes de skills e toast de comemoração. Valor de ajuste,
  arquivo para baixar, etapa e modo não usam emoji — é ícone de linha + nome.
- **Ícone do app:** fonte vetorial versionada em `icon.svg` (chevrons de código na
  marca verde e ponto índigo da IA sobre o fundo do tema, desenho atual vetorizado).
  `node ferramentas/gerar-icones.mjs` regenera `icon-192.png`, `icon-512.png` e
  `icon-maskable-512.png` a partir dela, sem dependências; o manifest lista o SVG
  e os PNGs, e o favicon é o SVG. Para voltar ao ícone anterior, restaure os PNGs
  de um commit antigo (eles continuam no histórico).

## Cinematic e identidade (Pacote D, 2026-12-12)

Direção adotada: **um app só**. O Meus Cinematic usa os mesmos tokens, tipografia,
raios, botões, folhas e navegação dos outros modos; o violeta (`--mode-cinematic`)
é só o acento do modo, como o laranja do Vídeo e o ciano da Mídia. Nada de hero
de marketing, gradiente próprio ou CSS paralelo minificado — é ferramenta de
trabalho no celular: título compacto, criação na primeira tela e, com rascunho,
a revisão primeiro. A diferença prática entre os dois vídeos é dita na folha de
modos e no topo de cada Criar (dados conferidos × direção cinematográfica), e os
Ajustes de vídeo/mídia são alcançáveis também do Cinematic, com seção do modo.

## Correções visuais entregues com o Redesign

- Diálogo de senha explica que sem ela o app não abre e aponta o passo de
  Configuração no `GUIA-COMPLETO.md` (`js/senha.js`).
- Toast não fica mais por cima do campo de mensagem (fica acima do compositor).
- "Chats de" sem nome virou "Chats" + nome do repo como subtítulo (`index.html`,
  `js/chats-lista.js`); "1 chat(s)" virou "1 chat" / "2 chats" (`js/painel-apis.js`).
- "De volta ao repositório ." com nome vazio só aparece quando há repo
  (`js/repos-menu.js`).
- "Sem imagens" sem 🚫 vermelho; é uma opção neutra (`js/video.js`).
- Voz padrão única: Mídia e Vídeo usam `VOZ_PADRAO` (Antonio), exportada de
  `js/video.js` (`js/midia.js`).
- Gaveta do Vídeo agrupada em **Conteúdo**, **Visual e som** e **Publicação**
  (`.vgrupo`).
- Botão "Pedir proteção" saiu do meio do parágrafo e virou botão próprio
  (`js/armazem-chats.js`).
- Botões principais de Vídeo e Mídia desabilitados mostram o motivo ao lado.

### Correções da validação ao vivo (branch `fix/redesign-validacao-ao-vivo`)

- Cabeçalho com respiro: as declarações de `padding`, fundo e borda do `header`
  estavam órfãs no CSS (fora de qualquer regra, depois de um `}`) e o navegador as
  ignorava — o botão de modo ficava cortado na borda e encostado no topo. O `header`
  agora tem regra própria com `padding` e `safe-area`.
- Atalhos do Código rolam por dentro: `.chips` (e `.prev`, das miniaturas) tinham
  `min-width: auto` no flex e estouravam a largura da tela em vez de rolar; agora
  têm `min-width: 0`, rolagem horizontal com fade e `scroll-snap` para não cortar
  botão pela metade. O campo de busca da `.bar` ganhou o mesmo `min-width: 0`.
- Botões principais de Vídeo ("Buscar dados e escrever roteiro") e de Mídia ("Gerar
  imagem", "Gerar narração") usam a marca (`--brand`); a seleção de tipo de vídeo
  (`.vc.on`) continua laranja como acento do modo Vídeo, e as abas da Mídia
  (`.vaba.on`) continuam ciano.
- Missão e Equipe desabilitados mostram o motivo visível abaixo dos atalhos
  (`#chips-motivo`, padrão `.btn-motivo`); antes o motivo estava só no nome acessível.
- Botão de montar do Vídeo distingue configuração ainda não carregada ("Carregando
  a configuração do servidor…"), falha de carga (com "↻ Tentar de novo"), falta de
  login e falta de chave — antes todos os casos mostravam "Sem provedor de IA com
  chave". A causa: a primeira tela do Vídeo é desenhada antes de o `/api/config`
  responder (`servidor` nasce `{ai: {}, ok: null}`); o redesenho quando a
  configuração chega já existia (`loadCfg` → `desenhaCabecalho` → `cabecalhoModo`).
- Títulos de seção em Arquivos (com contador) e Fontes; estados vazios padronizados
  (`.em` com título + ação) em Chats, Arquivos, Vídeos, Galeria e Mídia.

### Correções da validação ao vivo da v1.39.0 (branch `fix/validacao-ao-vivo-1390`)

Referências: `VoltAgent/awesome-design-md` — Claude (`primary-disabled`, token
próprio de desabilitado em vez de `opacity` sobre a marca), v0 (`button-send-disabled`,
seta sem fill enquanto o campo está vazio), Replit e Perplexity (botão de envio
neutro antes de haver texto).

- Toast embaixo, acima do menu inferior (AV-005): nunca sobre o título nem sobre o campo com erro; trocar de modo não mostra toast.
- Atalhos do Código com snap obrigatório (`scroll-snap-type: x mandatory`) e
  `scroll-padding: 0 10px`: a rolagem nunca para no meio de um botão e o último
  entra inteiro; o fade na borda direita continua.
- Campo de mensagem sem barra de rolagem enquanto vazio: `#ta` com
  `overflow-y: hidden`; `grow()` só liga `auto` quando o texto passa do teto de 140 px.
- Enviar e "Gerar narração" sem fill `--brand` com o campo vazio: usam a superfície
  `--disabled` com seta/rótulo `--muted` e só ficam verdes quando há texto. O
  `.btn-motivo` continua para os outros motivos.
- Troca de modo sem toast (AV-005): o cabeçalho e a tela já mostram onde a pessoa está.

## O que não mudou

Fluxos, permissões, cotas, segurança, prévia isolada, ordem dos scripts, nomes,
seletores e eventos. Não há tema claro nesta etapa; o app continua escuro.


## Dicionário de cor, nomes e portas (Onda 0+1 da auditoria visual, 2026-12-12)

- **Uma cor de ação primária:** `--brand` (verde). Índigo (`--accent`) é apoio/IA,
  nunca o primário genérico de diálogo nem "Ver prévia" (secundária). Perigo é
  sempre vermelho (`--danger-*`); link é sempre `--link`; ativo usa selo/fundo
  `--brand-soft`; sucesso usa `--success`; protegido usa `--warning` com ícone e
  texto; cor de modo é acento fino (barrinha do cabeçalho, botão de modo, borda
  esquerda na folha de modos), nunca borda de pílula nem gradiente.
- **Um primário por card** de entrega: commit/PR/merge recomendado; prévia e
  mudanças são secundárias lado a lado.
- **Tokens:** valores repetidos fora do `:root` viraram token (`--on-solid`,
  `--overlay*`, `--border-input`, `--accent-border`, `--danger-soft/border`,
  `--warning-soft/border`, `--brand-border`, `--raio-full`); raios consolidados
  em 8/12/16/`--raio-full`.
- **Glossário de nomes:** aba principal é **Conversa**; destrutivo/ambíguo leva
  verbo + objeto — **Limpar conversa**, **Limpar seleção**, **Apagar todos os
  chats**, **Ver site**. "Gerar" é para imagem/narração/vídeo; "Criar" para
  repositório/chat/comando.
- **Portas principais:** criar/gerenciar repositório mora na aba **Repositórios**
  (a folha do topo é só troca rápida e aponta para lá); fixar skill no chat é o
  chip **Skills deste chat**, gerenciar é **Gerenciar skills** em Ajustes; gerar
  imagem pelo **+** entra na conversa e fica na Galeria da Mídia.

## Identidade unificada (Onda 3 da passada 1, 2026-12-12)

A Onda 3 fechou o que restava de identidade depois do Pacote D, sem trocar a
direção: **um app só, seis acentos**. Cada modo define `--modo` (acento) e
`--modo-texto` (versão legível em texto pequeno) a partir do `data-modo` do
`body`, e é esse par que pinta a barrinha do cabeçalho, o botão de modo, o
subtítulo do contexto, a aba ativa do menu inferior (com peso 700, nunca só
cor) e o ícone de cada modo na folha de modos e no guia. A ação primária
continua verde da marca em todos os modos; cor de modo é acento, não ação.

Regras que valem para tela nova nascer igual às outras:

- **Superfície:** cartão/painel de conteúdo é `--surface` + borda `--border` +
  raio `--raio-m` + respiro de 12 px, em qualquer modo (`.sec`, `.cin-panel`,
  `.rp-item`, `.aj-card`); sobreposição (diálogo, senha, guia, folha) usa
  `--raio-l`. Campo é sempre fundo `--bg`, borda `--border-input`, raio
  `--raio-m` e altura mínima de 44 px, inclusive no Cinematic e no ZIP.
- **Controles gêmeos:** interruptor é um só desenho (52×32 px, pílula, botão de
  26 px) nos Ajustes e no Vídeo; barra de progresso tem 8 px de altura e raio
  cheio em espera, importação, contexto e teste de modelos; check de seleção
  em lote é o mesmo quadrado de 28 px na Galeria, nos Vídeos e no Cinematic.
- **Estado vazio:** `.em` (tracejado, título de seção, texto curto e ação quando
  houver) também no Cinematic — nada de texto solto sem moldura.
- **Páginas geradas** (diff na prévia e “Meus apps”) usam a mesma paleta e a
  mesma escala de tipo do app, não a paleta antiga do GitHub.
- **Guia e senha:** a senha é tela própria opaca e o guia só aparece depois de
  entrar, abrindo do topo com o primeiro modo inteiro (Chat livre).
