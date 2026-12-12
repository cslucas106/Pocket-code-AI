## 1.41.3 — 12/12/2026

### Ajustes abre com telemetria de erro salva

- **Causa do “reading 'pedido'”**: o resumo do painel Teste das IAs contava os erros no lugar errado (`r.err[...]` num registro que só tem o tipo do erro em `r.e`). Qualquer resposta registrada com erro derrubava os Ajustes gerais inteiros para a tela de recuperação. Agora conta no grupo certo e a tela abre normal, com os erros contados por tipo.
- Testes: caso novo no navegador com o estado exato que quebrava (telemetria salva com erro do tipo `pedido`).

## 1.41.2 — 12/12/2026

### Entrar funciona de verdade e Ajustes aguenta estado salvo antigo

- **Senha aceita entra**: a sessão recém-criada pode levar segundos para valer em todo o Cloudflare (KV); agora ela vale pela assinatura nessa janela e o app confere a configuração de novo por ~15 s depois do login. Antes, o cartão de senha fechava e nada mudava na tela, sem mensagem.
- **Estado salvo torto não quebra Ajustes**: preferências, erros registrados, telemetria e respostas do servidor com campo faltando ou de outro tipo (versão antiga, backup importado) são normalizados ao abrir; a tela de recuperação vira só último recurso e mostra o detalhe do erro.
- Testes: novo `tests/ajustes-estado.test.mjs` (estado torto, sessão recém-criada com KV atrasado, limite de tentativas).

## 1.41.1 — 12/12/2026

### Sem sessão, o app pede a senha de novo (não fica "sem chave" nem em branco)

- **Pedido de senha não desiste**: senha errada ou erro passageiro na entrada pede a senha outra vez, em vez de fechar a janela e deixar o app preso mostrando "sem chave no Cloudflare" e "sem GitHub" (as chaves continuavam no Cloudflare; faltava só entrar).
- **Ajustes gerais honestos no bloqueio**: botão **Entrar** visível na linha Conexão, GitHub e IAs dizem "entre com a senha do app" em vez de afirmar falta de chave, e a tela nunca fica em branco — se algo salvo no aparelho quebrar o desenho, aparece o caminho de volta (Entrar / Atualizar app).
- **Cabeçalho e folha de provedores**: bloqueado mostra **Bloqueado** / "Entre com a senha do app", não "Sem chave" / "Configure em Ajustes".
- Testes: novo `tests/bloqueado.test.mjs` e caso no navegador (senha errada pede de novo; Ajustes com Entrar e sem "sem chave" enganoso).

## 1.41.0 — 12/12/2026

### Pensamento das IAs no seu controle + corte por limite pensando

- **Chip Pensamento** (fileira acima da caixa de mensagem e em Ajustes → Como o agente trabalha): **Automático** (padrão, o provedor decide), **Desligado**, **Low**, **Medium** ou **High**. Fica salvo no aparelho e vale para os próximos pedidos de conversa; teste de modelo e resumo automático continuam no automático. O proxy traduz para cada provedor (DeepSeek: `thinking`/`reasoning_effort`, com Medium virando High lá; OpenRouter: `reasoning.effort`; Gemini: nível/orçamento de pensamento; Anthropic/Cohere: orçamento; formato OpenAI: `reasoning_effort`). Modelo que recusa o parâmetro não quebra: o pedido repete sem ele e fica registrado no painel.
- **Sem mais corte seco por pensar demais**: pensamento e resposta dividem o mesmo limite de tokens. Se a resposta vier vazia depois de pensar (como as mil linhas do DeepSeek), o app tenta de novo na mesma IA com pensamento **Low** e depois **Desligado**, avisando a cada descida, e só então cai para a IA reserva. Raciocínio sozinho não bloqueia mais a reserva, stream cortado no caminho é marcado como interrupção e a mensagem de erro parou de culpar conversa longa.
- **Painel Teste das IAs** registra nível de pensamento, teto final de tokens, tamanho do pensamento, motivo do fim e parâmetro ignorado, com as últimas respostas listadas.
- Testes: novo `tests/pensamento.test.mjs` (tradução por provedor, recusa do parâmetro, redução de teto, stream só com pensamento, descida e UI).

## Próxima versão (em andamento — nada aqui está publicado)

### Auditoria visual — Onda 4 (movimento) + pastas fechadas e trocar de repositório

- **Movimento curto e consistente** (AV-030): a folha sobe da origem, o diálogo entra com leve escala, o aviso (toast) sobe de baixo e a troca de aba/modo só esmaece — 160–220 ms, sempre desligado com movimento reduzido do sistema. Nada anima à toa nem atrasa o uso.
- **Pastas fechadas primeiro** (pedido do Lucas): na aba **Arquivos**, os grupos por pasta vêm recolhidos e ele abre a que quiser; o que abrir/fechar vale na sessão e sobrevive ao redesenho da lista. Buscar mostra os resultados abertos, e **Marcar todos/os da busca** e **Marcar pasta** continuam iguais.
- **Trocar de repositório fácil** (pedido do Lucas): botão curto ⇄ ao lado do nome do repositório no modo Código, só de trocar — abre a escolha de repositório direto (com busca e data). Tocar no nome/branch continua abrindo as opções atuais; em tela estreita os chevrons decorativos somem para nome e modelo não truncarem.
- Testes: novo `tests/onda-4.test.mjs` (pastas fechadas/busca, botão de trocar, movimento e movimento reduzido).

### Auditoria visual — Onda 3 (identidade unificada)

- **Um app só, seis acentos**: cada modo pinta cabeçalho, aba ativa do menu inferior e ícone na folha de modos/guia com o seu acento (`--modo`/`--modo-texto`); a ação primária continua verde da marca em todos os modos, e a aba ativa também ganha peso, não só cor.
- **Sistema fechado**: escala de tipo única (13/14/15/16/17/20 px), raios únicos (4/8/12/16/pílula — botão e cartão em 12, diálogo/senha/guia/folha em 16), cartão/painel igual em todos os modos e campo igual (fundo, borda, raio e altura) inclusive no Cinematic e no ZIP. Interruptor, barra de progresso e check de seleção em lote com um desenho só; estado vazio do Cinematic com a mesma moldura dos outros modos.
- **Sem cor solta nem alias legado**: CSS e JS usam só os tokens semânticos; páginas geradas (diff e **Meus apps**) na mesma paleta do app.
- **Guia e senha**: a senha é tela própria, sem o guia atrás, e o guia abre do topo mostrando o primeiro modo inteiro.
- Testes: novo `tests/onda-3.test.mjs` guardando acento por modo, escala de tipo/raio, campos/interruptores e guia/senha.

### Auditoria visual — Pacote E (Onda 2 da passada 1 + dados reais AV-035–040)

- **Ordem dos modos**: **Chat livre primeiro, Código em segundo** na folha de modos e no guia inicial (demais na mesma ordem relativa). A abertura do app não mudou: sem modo salvo continua abrindo no Código, e o último modo usado continua valendo.
- **Estado sempre fresco** (AV-035): as boas-vindas citam o repositório e a branch atuais em vez de mandar escolher de novo; trocar de chat/repositório redesenha a conversa e a lista de Chats; **Dados e backup** mostra os chats por lugar (Chat livre e cada repositório). Repositório vazio não mostra tamanho inventado.
- **Senha e guia** (AV-008/009): login curto, sem **Cancelar** sem destino e sem o guia atrás — o detalhe técnico mora recolhido em **Não sei a senha**; o guia só aparece depois de entrar, cada modo é um botão que entra nele (com a cor do modo) e o fechamento virou **Agora não**.
- **Conversa** (AV-013/014/032/034): placeholder curto (**Peça uma alteração…**), código longo com fade na borda indicando que rola, autoverificação sem emoji, conversa vazia com o próximo passo conforme o estado e **Limpar conversa** sem confirmação, com **Desfazer** no aviso por 8 s (apagar todos os chats continua pedindo confirmação).
- **Arquivos** (AV-016/036): **Marcar todos/os da busca**, **Marcar pasta** por pasta, selo de tipo em imagem/áudio/vídeo/binário e rolagem/caixas no tema escuro.
- **Ações destrutivas e branches** (AV-037): escolher repositório não abre mais a folha de branches sozinha; a folha agrupa branch ativa, histórico/revisão e **Cuidado** (desfazer commit e apagar branches em perigo); **Novo chat** e **Apagar todos os chats** desabilitados com motivo quando não fazem sentido.
- **Seletor de repositórios** (AV-038): data de atualização em cada item.
- **Ajustes** (AV-019/020/039): busca nos Ajustes, grupos com ícone de linha, guia/atualizar no fim da lista, modelo sem faixa cinza e resumo em linguagem de uso (estado primeiro; nome do segredo só quando falta ligar).
- **Repositórios e ZIP** (AV-024/025): filtros **Todos/Privados/Públicos/Protegidos**, ordenar por atualização ou nome, link **GitHub** em cada cartão, prévia do ZIP com opções recolhidas e confirmar fixo embaixo; sem menu inferior de aba única.
- **Desktop** (AV-040): coluna útil mais larga e folhas centralizadas sem esticar de ponta a ponta.
- Testes: novo `tests/pacote-e.test.mjs`; e2e atualizado (escolher repositório não abre branches; histórico pela branch no topo).

### Auditoria visual, passada 2 — Pacote D (Cinematic e identidade)

- **Cinematic no sistema comum** (AV-051/052): sem hero de apresentação nem CSS paralelo minificado — mesmos tokens, raios, botões e superfícies do resto do app, com o violeta só como acento do modo (`--mode-cinematic`, barrinha do cabeçalho e selos), primário verde da marca e título compacto; com rascunho, a revisão do roteiro vem primeiro e o formulário vira **Criar outro roteiro**. Tipo de cena em português (**Abertura/Afirmação/Fato/Fechamento**) e textos sem jargão de bastidor.
- **Iconografia consistente** (AV-041): um sistema só de ícones de linha (`js/icones.js`, traço 2, `currentColor`), escala fechada 16/20/24 px; valores de ajuste do Vídeo (trilha, legenda, efeitos, transição, imagens, tema, modelo, direção), arquivos do resultado/kit, narração e Cinematic trocam emoji de interface por ícone + nome. Emoji fica só em conteúdo/expressão (texto da IA/usuário, toast, atalho de prompt).
- **Ícone do app com fonte** (AV-041): `icon.svg` versionado (desenho atual vetorizado: chevrons verdes e ponto índigo sobre o fundo do tema), no manifest e como favicon; `node ferramentas/gerar-icones.mjs` regenera `icon-192.png`, `icon-512.png` e `icon-maskable-512.png` sem dependências. Os PNGs antigos continuam no histórico para voltar.
- **Ajustes alcançável do Cinematic** (AV-058): a aba **Ajustes** de vídeo/mídia aparece também no Cinematic e ganhou a seção **Meus Cinematic**, com atalho para os Ajustes gerais.
- **Pílula do modelo legível** (AV-059): mostra a versão sem repetir o provedor da linha de cima (ex.: **3.1-flash-lite**), nome completo no título e no rótulo acessível.
- **Fontes compactas** (AV-061): cartão com nome + o que cobre; domínio, licença, exemplos e dicas recolhidos em **Detalhes da fonte**.
- **Dois vídeos, diferença dita** (AV-069): folha de modos, guia e topo de cada Criar dizem a diferença prática — Vídeo com dados conferidos e narração × Cinematic com direção cinematográfica.
- Testes: novo `tests/pacote-d.test.mjs`; testes antigos de emoji em opção atualizados para ícone de linha.

### Auditoria visual, passada 2 — Pacote C (criar, esperar e resultado do vídeo)

- **Criar vídeo em camadas** (AV-045): tipo, tema e o **Essencial** (Formato, Duração, Voz) visíveis; o resto mora no **Acabamento** recolhido, com o resumo dos padrões atuais na cara (“A IA escolhe · trilha sem trilha · legenda animada”) e **Ajustar** para abrir — nenhum ajuste sumiu nem mudou de padrão. O botão de gerar fica **fixo embaixo**, alcançável sem rolar tudo, com o motivo colado quando está desabilitado.
- **Espera legível** (AV-048/066): **Gerando seu vídeo** (sem “GitHub Actions” no título) com barra de progresso por etapa, tempo decorrido andando, estimativa rotulada (“faltam ~3 min 22 s (estimativa)”; se passar, diz que passou e continua), etapa atual com indicador animado discreto (desliga com movimento reduzido) e estados em texto (pronta/agora/aguardando), linha dizendo que pode sair da tela e o app retoma o acompanhamento, e **Cancelar a geração** discreto em perigo, sem cara de ação principal. Mesmo tratamento na montagem do roteiro (avisando para não fechar o app) e na narração da Mídia.
- **Resultado em camadas** (AV-049): assistir → **Kit para postar** → **Arquivos para baixar (N)** recolhido (a narração separada mora lá, uma vez só) → **Refazer ou trocar a voz** recolhido → **Novo vídeo** → **Excluir** discreto em perigo no fim.
- **Player de áudio no tema** (AV-054): `color-scheme: dark` global e player escuro; duração carregada antes do play (`preload="metadata"`); título da narração quebra inteiro.
- **Imagem com estado** (AV-055): esqueleto do tamanho do resultado com “Gerando sua imagem…” e destino na Galeria, botão desabilitado com motivo e erro que fica na tela com **Tentar de novo**, preservando a descrição.
- **Galeria por tipo** (AV-056): filtro **Tudo/Imagens/Narrações** com contagem, um primário só no vazio total e erro das narrações em linguagem de uso com **Tentar de novo** (erro bruto só como detalhe).
- **“Testar todos” com relatório** (AV-063): progresso dentro da folha (sem toast cobrindo a tela por minutos; pode fechar e o teste continua) e **🧾 Último teste: X responderam · Y falharam** persistente na lista de modelos, abrindo o relatório de quem respondeu, quem ficou sem cota/sem plano grátis e o erro de cada um que falhou.
- **Apagar vários de uma vez** (AV-064): **Selecionar vários** na lista de Vídeos, na Galeria e nos vídeos do Cinematic, com checks visíveis, barra fixa **Excluir N** e uma confirmação só dizendo o que sai (na Galeria, inclusive a cópia do GitHub) e que não dá para desfazer; resumo honesto se parte falhar.
- **Estado sem só-cor** (AV-067): chip e aba ativos com check, peso e contorno; o botão “＋” virou **＋ Mais opções** / **✕ Fechar opções** em Vídeo, Mídia e Ajustes de voz.
- Testes: novo `tests/pacote-c.test.mjs`; e2e atualizado para abrir o Acabamento e o **Refazer** recolhidos.

### Correção da revisão do roteiro (print do Lucas no S24)

- **Topo fixo sem cobrir as cenas**: o resumo da revisão vai de ponta a ponta e cobre o respiro da área rolável (nada de texto de cena vazando por cima ou pelas laterais) e **encolhe ao rolar** para uma faixa baixa com título, estado e resumo em uma linha; no início da página o resumo completo continua visível. Selo de estado curto (**✓ Pronto para gerar** / **⚠ N problema(s)**) ao lado do título, sem repetir “Pronto para gerar.” embaixo do **Aprovar** (o motivo de estar travado continua colado no botão).
- **Cancelar na revisão** (era **Recomeçar**): confirma dizendo que as cenas são descartadas, nenhum vídeo é gerado e **o tema digitado continua** na tela de criar. O **Recomeçar do zero** da tela de erro e o **Recomeçar** do storyboard continuam como estavam.

### Auditoria visual, passada 2 — Pacote A + Pacote B (Vídeo, Mídia, Cinematic)

- **Revisão do roteiro redesenhada** (AV-042/043): topo fixo com resumo e estado de aprovação (**✓ Pronto para gerar** / **⚠ N problema(s) impedem aprovar**), problemas primeiro com **ver onde** para a cena/dado e **Corrigir com a IA** ali, cenas compactas expansíveis com a narração visível, **Dados**/**Texto para postar**/**Ajustes deste vídeo** recolhidos e motivo colado no **Aprovar**.
- **Dados em linguagem humana** (AV-044): dado sem rótulo não aparece como “c1” (fica em **Dados internos** recolhido), selo vira **⚠ sem fonte — confira ou remova**, **calculado dos outros dados** e números marcados **confere com os dados** / **sem dado que confira**.
- **Erro não apaga o tema** (AV-047): tela de erro com **Tentar de novo** e **Trocar de modelo e tentar** mantendo tema e ajustes, **Recomeçar do zero** nomeado e com confirmação; cartão de erro velho sai ao voltar; tema do Cinematic também preservado.
- **Cinematic descarta de verdade** (AV-050): **Descartar roteiro** em perigo com confirmação dizendo o que some, **Limpar tema** nomeado e texto honesto (“rascunho guardado neste aparelho até você descartar ou renderizar”).
- **Valores que se explicam** (AV-046): **Modelo: A IA escolhe** (era “Livre escolha”), **Direção do roteiro: Padrão do app**, com a consequência ao abrir a seção.
- **Voz por extenso** (AV-053/062): **Fish · Júlia** / **Microsoft · Antonio** no lugar do selo F/M, jargão de infraestrutura fora da Mídia e **Voz padrão** dos Ajustes com o mesmo seletor em dois níveis do Criar/Mídia.
- **Ícones** (AV-057): **Fontes** vira livro e **Criar** do Cinematic vira claquete.
- **Lista sem erro cru** (AV-060): Vídeos e Cinematic mostram causa em linguagem de uso com **Tentar de novo** (e **Abrir Ajustes do vídeo**), erro bruto só como detalhe pequeno.
- **Textos curtos** (AV-065/068): vazios da Mídia sem repetir a ação visível; kit com **Capa/Texto para postar** (nome do arquivo como detalhe) e **Abrir no GitHub (Release)**.
- Testes: novo `tests/pacote-a-b.test.mjs`; unitários e e2e atualizados para os textos novos.

### Auditoria visual, Onda 0 + Onda 1 (consistência e organização)

- **Perigo de verdade ao apagar repositório** (AV-002): o botão final é vermelho e fica **desabilitado de verdade** até digitar o nome completo exato (`exato` em `js/dialogos.js`), com o motivo visível; primário comum de diálogo virou verde da marca.
- **Toast fora do título** (AV-005): embaixo, acima do menu inferior; trocar de modo não mostra toast; erro de nome do ZIP fica só inline; tocar em qualquer lugar fecha o aviso curto (progresso longo só no ✕).
- **Olho da prévia com tamanho** (AV-001), **folha com alça/✕/arrastar para fechar** (AV-007) e **folha de Modos igual ao guia** — ícone SVG, mesma descrição, ativo com selo e cor do modo (AV-010).
- **Cabeçalho** (AV-003/011): repositório sem dono (nome completo no título acessível), em Repositórios só o nome do ativo, provedor discreto sem "COM CHAVE", pílula com borda neutra, botão de modo fixo (camadas) com a cor do modo, selo do contexto muda com o contexto.
- **Como o agente trabalha fora dos atalhos** (AV-004): Até terminar/Missão/Equipe em barra própria visível, com ⓘ explicando cada um; atalhos de texto ficam na fileira rolável.
- **Um primário por card** de entrega (AV-006): commit/PR/merge; Ver prévia e Ver mudanças secundárias.
- **Status só com problema** (AV-012) e contexto como botão com ícone/contagem; nomes com verbo+objeto (AV-033): **Limpar conversa**, **Limpar seleção**, **Apagar todos os chats**, **Ver site**, aba **Conversa**.
- **Arquivos agrupados por pasta** recolhível (AV-015), nome relativo, tamanho em B/KB/MB, linha inteira marcável (AV-031) e aviso de contexto compacto com barra de uso.
- **Chats** (AV-017/018): busca por nome e mensagem, título em fonte normal com selos **Aberto/Fixado**, apagar todos no fim da lista em vermelho, menu agrupado em "Este chat" × "Projeto".
- **Folha de repositórios** (AV-021): nome sem dono, ativo com selo, subtítulo só com visibilidade/protegido/branch fora do padrão, instrução no filtro. **Anexar agrupado** por intenção com ícones (AV-022). **Cartão de repositório compacto** (AV-023): nome sem dono, motivo da proteção só ao tocar no selo, "Não pode excluir" como texto, contagem curta.
- **Portas principais** (AV-028): criar/gerenciar repositório na aba Repositórios (folha do topo aponta para lá); **Skills deste chat** × **Gerenciar skills**; gerar imagem pelo + diz que fica na Galeria da Mídia.
- **Cor/tipo/tokens** (AV-026/027/029): dicionário de cor em `docs/design.md`, mono só código/caminho/modelo, apoio mínimo 13 px, hex repetidos viraram tokens e raios consolidados.
- Testes: novo `tests/onda-0-1.test.mjs`; unitários, `tsc` e e2e atualizados para os comportamentos novos.

### Modo Repositórios: criar repositório inteiro de um ZIP e apagar repositórios (com protegidos)

- **Nova aba/modo 🗂️ Repositórios** (`js/repositorios.js`, `js/modos.js`, `index.html`, `css/style.css`): ao lado de Código, Chat livre, Vídeo, Mídia e Meus Cinematic, com view própria, menu de baixo próprio, modo lembrado ao reabrir e guia de início atualizado para os 6 modos. Lista os repositórios do usuário (busca por nome, público/privado, descrição, linguagem, tamanho, última atualização, branch padrão) com **Abrir no Código** em cada item e, no topo, **Criar a partir de ZIP** e **Novo repositório vazio** (fluxo `newRepo` existente, que agora devolve o nome criado).
- **Criar de ZIP sem biblioteca** (`js/zip-importacao.js`): parser próprio do diretório central (store e deflate via `DecompressionStream('deflate-raw')`, nomes UTF-8 e CP437, ZIP64; método não suportado ou arquivo criptografado gera erro nomeando o arquivo, sem criar nada). Prévia antes de criar: nome sugerido do ZIP (editável e validado), público/privado, descrição, contagem e tamanho; pasta raiz única removida por padrão, `.git/`/`__MACOSX/`/`.DS_Store` sempre fora, `node_modules/` e sensíveis (`.env` exceto `.env.example`, `*.pem`, `*.key`, `id_rsa*`, credenciais) fora por padrão com opção explícita de incluir; `../`, caminho absoluto e duplicado abortam; link simbólico pulado com aviso; trava anti zip-bomba. Limites: ZIP até 200 MB, 2.000 arquivos, 50 MB por arquivo.
- **Importação em um commit só**: cria com commit inicial (`auto_init: true` — sem ele o GitHub recusa os blobs com 409 “Git Repository is empty.”, bug da primeira importação de verdade, `muse-design` em 2026-12-12), envia blob por blob (um arquivo por vez na memória, até 3 envios simultâneos, progresso X de Y e cancelar entre arquivos), uma tree só com o conteúdo do ZIP (o README automático não sobra se o ZIP não tiver um), um commit de importação filho do inicial e avanço da branch sem `force`. Nome já existente é tratado antes de enviar arquivo: se o repositório existente estiver **vazio**, o app oferece importar para dentro dele (inicializando pela Contents API, sem sobrar arquivo temporário na tree final); se não estiver vazio, recusa e pede outro nome, sem sobrescrever nada. Falha/cancelamento depois de criado oferece tentar de novo no mesmo repositório (sem reenviar blobs prontos; se ele ainda estiver vazio, a retomada inicializa antes dos blobs), apagar o recém-criado ou manter. Sucesso abre no modo Código e oferece GitHub Pages se for público com `index.html`. O GitHub falso dos testes passou a emular o 409 de repositório vazio, com regressão unitária e e2e (criação nova, vazio já existente e recusa de não vazio).
- **Nome com espaço e “Importar ZIP aqui”** (correção de 2026-12-12, segunda importação de verdade do `muse-design`): o nome digitado na prévia é normalizado igual ao resto do app — espaços viram hífen (`muse design` → `muse-design`, `normalizaNomeRepo` em `js/zip-importacao.js`), com a dica visível na prévia e o campo mostrando o nome já normalizado; antes, a validação rejeitava o espaço e o fluxo nunca chegava ao diálogo de reaproveitar o repositório vazio, sem erro evidente. Erro de nome inválido agora aparece em destaque na prévia (`role=alert`, perto do botão), com toast e foco no campo. E o cartão de um repositório **vazio não protegido** na lista ganhou o botão **Importar ZIP aqui**: abre o seletor já mirando naquele repositório, prévia com nome fixo no destino e sem diálogo de reaproveitamento, revalidando no GitHub que ele continua vazio antes de enviar qualquer arquivo (se ganhou conteúdo, recusa sem sobrescrever). Protegidos e não vazios não ganham o botão. Testes: unitário da normalização e e2e do nome com espaço chegando ao diálogo do vazio, do erro de nome visível e do botão no cartão vazio (GitHub falso passou a listar vazio com tamanho 0).
- **Apagar repositório com confirmação digitada** (nome completo `dono/nome`), avisando que é irreversível. **Os 6 repositórios que já existiam estão protegidos** (`js/repos-protegidos.js`): selo **Protegido**, sem botão de excluir na tela e recusa 403 no proxy mesmo chamando direto (`REPOS_PROTEGIDOS_PROXY` em `functions/_proxy/github.js`, cópia da lista com teste de igualdade). Só repositórios criados depois podem ser apagados pelo app. Desbloquear exige editar as listas no código; pelo site do GitHub continua podendo apagar. O bloqueio é só do `DELETE repos/dono/nome` exato: apagar arquivos/pastas, branches, releases e tags dentro dos protegidos continua como sempre (com testes de regressão). O proxy ainda exige confirmação no corpo igual ao dono/nome e dono igual ao usuário do token. Excluir exige a permissão **Administration** (leitura e escrita) no token; o erro diz qual falta e onde ligar. Se o excluído era o ativo, a seleção é limpa.
- Testes: novo `tests/repositorios-zip.test.mjs` (17 testes: parser store/deflate/CRC, pasta raiz, exclusões, sensíveis, traversal/duplicado, método não suportado/criptografado/link, limites e zip-bomba, nome do repo, protegidos por nome/id e listas iguais, proxy recusando protegido/sem confirmação/dono diferente e aceitando o válido, regressão de apagar conteúdo/branch/release/tag dentro de protegidos, presença da aba) e 1 novo no navegador (`tests/navegador/app.e2e.mjs`, com o GitHub falso ganhando criar/apagar repositório): lista com protegido sem Excluir em 390 px sem overflow, criação do ZIP com `.env`/`node_modules` fora e exclusão do não protegido com nome digitado.

### Sons de ambiente escolhidos pelo ranking, com juiz de IA (Fase 1 do áudio híbrido)

- **Não pega mais o primeiro resultado** (`js/video-sons-ranking.js`, `js/video-sons-juiz.js`, `js/video-sons.js`): igual às fotos, a escolha automática do som de ambiente julga só metadados — fração das palavras do termo em título/tags (descrição apoia com peso menor, nome próprio pesa mais que palavra genérica), bônus para CC0, duração que cobre a cena ou loopável (8–30 s) e avaliação/downloads, e penalidade forte para voz/fala, música/canção/melodia e efeito pontual (slam, beep, notification, cartoon) disfarçados de ambiente, além de som curto demais. O mesmo som não se repete em outra cena (mesmo autor perde um pouco) e som abaixo da nota mínima não entra: cena sem ambiente é melhor que som errado. A grade da busca manual usa o mesmo ranking, sem esconder nenhum resultado.
- **Juiz de IA de texto** (`js/video-sons-juiz.js`): depois das buscas, se alguma cena tiver dúvida real (nota da 1ª abaixo de 0,85, empate técnico ou penalidade), uma única chamada extra por vídeo ao mesmo modelo de texto do roteiro julga as até 6 melhores candidatas contra a narração. Vencedora óbvia em toda cena não gasta chamada; falha, demora (60 s) ou resposta inválida = vale o ranking.
- **Proxy traz os metadados** (`functions/_proxy/sons.js`): a busca do Freesound passa a pedir `tags`, `description`, `avg_rating` e `num_downloads`, devolvidos normalizados/limitados como `tags`, `descricao`, `avaliacao` e `downloads`. As regras (`somValido`, espelho no motor) validam os campos novos quando presentes; som antigo, sem eles, continua válido. `MAX_SONS` continua 3.
- **Motor** (`meus-videos/motor/scripts/juntar.py`): o ambiente é normalizado com loudnorm (-20 LUFS) antes do ganho escolhido, fica em estéreo (não vira mais mono), entra em loop com crossfade quando é mais curto que a cena e abaixa leve sob a voz (sidechain ratio 2,5, como trilha/efeitos abaixam forte).
- Testes: novo `tests/video-sons-ranking.test.mjs` (chuva de verdade ganha de voz/música/som curto, penalidade não dispara quando o termo pede aquilo, CC0/duração, descrição apoiando, repetição, grade ordenada, juiz só na dúvida/troca válida/fallback) e 2 novos em `tests/sons-proxy.test.mjs` (metadados normalizados e campos pedidos ao Freesound); no motor, 3 novos em `motor/tests/juntar.test.mjs` (loudnorm/estéreo/ducking, loop com crossfade, dois ambientes com lados próprios).

### Brave como motor principal de imagens, com Safe Search ligável/desligável

- **Brave primeiro** (`functions/_proxy/fotos.js`, `js/video-fotos.js`, `js/video-fotos-fallback.js`, `js/video.js`): a busca de fotos das cenas (automática e manual) usa o Brave Search como motor principal, com o segredo `BRAVE_API_KEY` no Cloudflare (a chave nunca vai para o app; o `/api/config` só diz `brave: true`). Wikimedia Commons, Pixabay e NASA continuam existindo como **fallback**: se o Brave falhar, não retornar nada ou nada combinar com a cena (ou a chave não estiver configurada), o app cai sozinho para eles, nessa ordem — na busca manual, com um aviso de onde vieram os resultados.
- **Botão Safe Search** na tela de busca da cena: ligado é o padrão (`safesearch=strict` na API do Brave), desligado manda `safesearch=off`; a escolha fica guardada no aparelho (`prefs.safeSearch`) e vale também para a busca automática.
- **Qualquer imagem dos resultados dá para usar**: o resultado guarda a imagem original, a miniatura do Brave (`imgs.search.brave.com`, liberada no CSP), a página de origem e o site como autor. O aviso de conferir a licença fica só na tela de busca do app: a `licenca` vai vazia e o crédito no vídeo é só "Foto: <site> · Brave" (pedidos antigos, com a frase no campo, também não mostram a frase na renderização — motor `meus-videos` ajustado igual). O download da original passa pelo `/api/foto` com uma assinatura do servidor (HMAC; sem ela nenhum endereço fora da lista liberada é buscado); se a original falhar, o app tenta a miniatura do Brave, e miniatura que não carrega some da grade sem travar a busca.
- **Regras do pedido** (`fotoValida`, js/video-regras.js): aceita também a foto do Brave (site público https, página de origem, licença vazia ou a frase antiga). A cópia do motor (`meus-videos/motor/scripts/regras.mjs`) foi atualizada igual, como pede o teste `tests/regras-copia.test.mjs`.
- **Busca de fotos menor** (`js/video.js`, `css/style.css`): a janela de busca da cena virou uma folha ancorada embaixo da tela (máx. 58% da altura, grade de 3 colunas, rolagem própria), com alça para arrastar para baixo e fechar (Esc e o botão Fechar continuam valendo).
- **Sem o teto de 6 fotos** (`MAX_FOTOS` em js/video-regras.js, espelho no motor): o limite de 6 fotos por vídeo (da época das fotos do Wikimedia, v1.9.0) virou uma foto por cena (`MAX_CENAS` = 24), igual para a busca automática/manual, para a IA sugerir foto e para o upload de imagens próprias (`MINHAS_MAX` 10 → 24). Imagem de fundo **gerada** continua até 6, pela cota do gerador.
- Testes: novo `tests/brave-fotos.test.mjs` (sem chave 501, chave só no cabeçalho e nunca na resposta, Safe Search ligado/desligado, página 2 sem offset, download original só com assinatura, miniatura como plano B) e 3 novos em `tests/video-fotos-fallback.test.mjs` (Brave principal, fallback na ordem Wikimedia → Pixabay → NASA, ordem antiga sem a chave).
- **Escolha automática mais esperta, sem visão** (`js/video-fotos-fallback.js`): a nota da candidata não é mais só "quantas palavras do termo estão no título". Nome próprio pesa mais que palavra genérica (aerial/beach/city), radical simples combina (praias≈praia), autor/site/página/endereço apoiam quando o título é genérico, e há penalidade para site de stock com marca d'água (magnific/freepik, shutterstock, dreamstime, alamy, 123rf, depositphotos, istockphoto...), logo/brasão/mapa/screenshot/banner/ilustração/vetor, foto pequena e proporção longe do formato do vídeo. A mesma imagem não se repete em outra cena (mesmo site repetido perde um pouco) e a posição original só desempata. A busca só para cedo com nota alta **e** sem penalidade grande: stock com título espelho do termo não encerra a procura — o português e o fallback ainda competem (foi assim que um magnific.com ganhou da foto certa do Commons num vídeo de Acaraú). A grade da busca manual usa o mesmo ranking, sem esconder nenhum resultado, e o prompt do termo pede nome próprio exato + cidade/estado/país para evitar homônimo.
- **Juiz de IA de texto** (`js/video-fotos-juiz.js`): depois das buscas, se alguma cena tiver dúvida real (nota da 1ª abaixo de 0,85, empate técnico ou penalidade), **uma única chamada extra por vídeo** ao mesmo modelo de texto do roteiro (mesma chave, nenhum provedor novo, nenhuma visão) julga as até 6 melhores candidatas de cada cena contra a narração e devolve o índice escolhido. Vencedora óbvia em toda cena não gasta chamada; falha, demora (60 s) ou resposta inválida = vale a escolha do ranking, sem quebrar a montagem.
- Testes do ranking/juiz: caso Acaraú (stock perde, busca não para cedo), palavra rara, radical, proporção/resolução, duplicata entre cenas, grade manual ordenada sem esconder (`tests/video-fotos-fallback.test.mjs`) e juiz com IA mockada — escolha válida, uma chamada para todas as cenas, inválida/falha/demora caindo para o ranking, vencedora óbvia sem chamada (`tests/video-fotos-juiz.test.mjs`).

### Fixar conversa no topo da lista de chats (PR aberta, sem merge)

- **Fixar/desafixar** (`ordenaChats`, js/chats-lista.js): no menu ⋯ de um chat, **Fixar no topo** (vira **Desafixar**) marca o chat com `pin` (a hora em que foi fixado) no índice guardado no aparelho (`chats:<dono>`); a lista mostra os fixados primeiro, na ordem em que foram fixados, com a marca **· fixado** ao lado do nome, e depois os demais na ordem normal. Desafixar volta para a ordem normal. A busca nas mensagens também mostra os fixados primeiro. Nada muda no chat aberto, no backup (o `pin` viaja junto com o índice) nem no Limpar todos.
- **Renomear já existia**: o menu ⋯ já tinha **Renomear** (pede o nome novo, salva no índice e o nome novo aparece na lista e no topo da conversa via `chatName()`), então não foi recriado — só o fixar é novo nesta PR.
- Testes locais: 303/303 na suíte completa (1 novo no fim de tests/app.test.mjs: fixados primeiro na ordem em que foram fixados, sem fixado só a ordem da lista, lista vazia); `node --check` em todos os js, `tsc` verde, `js/chats-lista.js` no formato do Prettier (tests/app.test.mjs segue com os avisos de formatação que já existiam). O item do menu em si não tem teste unitário: depende do `sheet` (DOM), então só é coberto por `node --check`, `tsc` e pelo teste no celular.

### Seletor de voz em dois níveis (F/M)

- **Provedores primeiro** (`escolhaVoz`, video.js; `telaVoz`, midia.js): tocar em Voz mostra primeiro os provedores — **F Fish Audio** (7 vozes) e **M Microsoft** (5 vozes) — e tocar num provedor mostra só as vozes dele, com botão "← Provedores" para voltar. A voz escolhida leva o selo do provedor ("F Júlia", "M Antonio"), inclusive no resumo da seção Voz da gaveta; a voz por omissão continua M (Antonio). Os menus "Gerar de novo com outra voz" e "Trocar só a narração" e a lista "Voz padrão" dos ajustes também mostram o selo. Nada muda no disparo (Fish continua com `provedorVoz`/`vozFish` e Edge de fallback; Microsoft continua só com a voz do Edge) nem no motor.
- **Escolher a voz recolhe o seletor**: ao clicar numa voz, o menu fecha e fica só a voz escolhida com o selo ("F Júlia") e o ＋. Na gaveta do Vídeo esse comportamento já existia (o clique zerava `V.maisVoz` e fechava `V.mais`); no Mídia não — a lista de vozes ficava aberta e `M.voz.prov` nem era zerado — então o Mídia ganhou o mesmo estado recolhido (`M.voz.aberto`, por omissão fechado, com o botão `data-m="vozmais"` igual ao ＋ da gaveta). Reabrir volta ao nível dos provedores, com o provedor da voz corrente marcado como atual. Nada muda no disparo nem na voz por omissão.
- Testes locais: 302/302 na suíte completa (2 novos no fim de tests/app.test.mjs — selos e provedores puros; `escolhaVoz` renderiza os provedores primeiro e só as vozes do provedor depois, com o selo na voz atual — e 1 novo em tests/redesign.test.mjs, estrutura em dois níveis na gaveta e no Mídia; mais 2 novos de recolhimento em tests/app.test.mjs — escolher a voz deixa só o chip com o selo na gaveta e no Mídia, e reabrir no Mídia volta aos provedores com o atual marcado — e o teste de tests/redesign.test.mjs estendido com o recolhimento nos dois sítios); `node --check` e `tsc` verdes. Smoke test no navegador (Chromium, tela de celular): clicar na Júlia recolhe o seletor nos dois sítios e reabrir volta aos provedores, sem erro de JavaScript.

### Voz do Fish Audio no modo Mídia

- **Aba Voz mostra o Edge de fallback**: quando a voz escolhida é do Fish Audio, aparece "Se o Fish Audio falhar, a narração sai com Antonio (Edge)." — o fallback é a voz do Edge salva nos ajustes, senão o Antonio. O seletor de voz e o pedido com `provedorVoz`/`vozFish` já existiam no Mídia; o motor passa a ter testes para o caminho `so_voz` (Fish funciona, voz inválida e erro 502 caem no Edge com o motivo no `notas.md`).

### Trocar só a narração (PR aberto, ainda sem merge)

- **Botão novo na tela do vídeo pronto** (`trocaNarracao`, video.js): **Trocar só a narração** (com o ícone `ic('atualizar')`, igual ao botão de gerar de novo — o 🔁 não pode ir no rótulo: o teste `lote-completo` de tests/redesign.test.mjs proíbe emoji pictórico em botão/título), com o aviso "Mesmas cenas, só a voz muda — mais rápido que gerar tudo de novo." Aparece quando o Release tem `video.mp4` e `video-sem-audio.mp4` (sem ele a troca é impossível — vídeos muito antigos não mostram o botão) e a tag é de um vídeo do app. Também aparece ao abrir o vídeo pela lista de vídeos, onde o pedido é `null`: o handler carrega o roteiro a pedido (`V.relPedido` da tela, `V.pedido`/`V.enviado`, ou `lePedido(nome)` do repositório) e, se a pasta foi apagada, avisa ("Não achei o roteiro deste vídeo no repositório — ele pode ter sido apagado; gera o vídeo de novo.") em vez de disparar. O botão atual **Gerar de novo com outra voz** continua como está — são duas opções diferentes: re-render completo ou só a narração.
- **Reaproveita o seletor de voz existente** (`VOZES_TELA`, Fish + Edge, menos a voz atual) com o título "Trocar só a narração — com qual voz?". Ao escolher, dispara `gerar(..., true, 'video', { modo: 'trocar-narracao', origem: tag })`: o caminho `repete` regrava o `pedido.json` com a voz nova e o motor reutiliza o `video-sem-audio.mp4` do Release original, sem redesenhar as cenas. `gerar()` agora passa `modo` e `origem` ao `dispara()` quando `op` os traz (o caminho normal continua sem mandar `modo` — o padrão do workflow já é `video`).
- **Partes puras extraídas e testadas** (`vozAtualDe`, `pedidoComVoz`, video.js): a voz atual no formato da lista e o pedido com a voz nova (Fish leva `provedorVoz`/`vozFish` e o voz Edge de fallback; ao voltar para Edge, os campos do Fish somem). O `trocaVoz` existente passou a usá-las sem mudar o comportamento (o `gerar()` já apagava os campos do Fish no caminho `repete`).
- **Validação** (video-regras.js): pedido `tipo: 'trocar-narracao'` exige uma duração por cena (2 a 180 s cada), a `origem` (a tag do Release do vídeo original, `video-<nome>-<número>`) e `fontesSeg` (0 a 60 s). Bloco byte-idêntico ao do `motor/scripts/regras.mjs`.
- **Depende do PR do motor** (meus-videos): o modo `trocar-narracao` tem de existir no motor e a mudança no `video.yml` (nova opção `modo` e entrada `origem`) tem de ser aplicada pelo Lucas no navegador. Sem isso, o GitHub recusa o disparo (`modo` é `choice` com só `video` e `storyboard` por enquanto). O teste `tests/regras-copia.test.mjs` compara com a `main` do motor, então fica vermelho até o PR do motor entrar na `main` — conferido à mão que o bloco é idêntico ao do motor (precedente: foi o que aconteceu com o PR do Fish).
- Testes locais: 296 no total (294/294 na main + 2 novos no fim de tests/app.test.mjs: `vozAtualDe`/`pedidoComVoz` — Fish com id, Fish padrão, Edge, Edge quando o pedido tinha Fish antes, sem mudar o original — e `validaPedido` com pedido de troca válido e inválido: sem `duracoes`, tamanho errado, duração inválida, `origem` mal formada ou em falta, `fontesSeg` em falta ou fora do intervalo; pedido normal continua a passar); 295 passam e só o `tests/regras-copia.test.mjs` fica vermelho, pelo motivo acima. `tsc` verde. O botão em si e o handler (carregar o pedido, `sheet`, disparo) não têm teste unitário: dependem do DOM e do GitHub, então só são cobertos por `node --check`, `tsc` e pelo teste no celular.

### Modelos favoritos (PR aberto, ainda sem merge)

- **Favoritar o modelo em uso** (`prefs.fav`, `modelos-ia.js`): no menu de modelos, a linha **☆ Favoritar …** (vira **⭐ Desfavoritar …**) marca o modelo em uso como favorito do provedor; ele fica fixo no topo do menu (etiqueta **⭐ favorito**, logo depois do modelo em uso), mesmo que não venha na lista do provedor (`/models`) — é o caso do `glm-4.5-flash` da Z.AI, que funciona mas não aparece na lista dela. Favorito não é escondido por ser antigo ou versão com data, e entra no **✅ Testar todos** junto com os demais.
- Testes locais: 286/286 unitários (3 novos no fim de tests/app.test.mjs: favorito sem vir na lista fica no topo, favorito escondido continua visível, etiqueta ⭐ e `alternaFav` marca/desmarca) e `tsc` verde. A linha de favoritar no menu em si não tem teste unitário: o menu depende do `sheet` (DOM), então só é coberta por `node --check`, `tsc` e pelo teste no celular.

### Seletor de voz do Fish Audio na gaveta (PR aberto, ainda sem merge)

- **Vozes do Fish Audio na gaveta do vídeo** (`VOZES_TELA`, video.js): as 7 vozes Fish ficam primeiro na lista — Padrão do Fish (`fish:`, sem `reference_id`) e 6 vozes pt-BR fixadas por `reference_id` (Narrador de Histórias e Ciências, Adam, Curiosidades, Narrador Profissional, Voz Profissional Clara e Júlia) — e as 5 do Edge continuam depois, com Antonio primeiro. O padrão da v1 continua Edge/Antonio.
- **Campos novos no pedido** (`provedorVoz: "fish" | "edge"`, `vozFish` com o `reference_id`): `opcoes()` deriva os dois de `V.o.voz` (`vozFishDe`, testável); `completa()` (video-ia.js) só os põe quando o provedor é Fish; o `voz` continua sendo o nome Edge de fallback. O pedido tipo `voz` da Mídia (midia.js) leva os mesmos campos, com a mesma lista de vozes na tela. Pedidos antigos sem os campos continuam válidos (Edge).
- **Validação** (video-regras.js): espelho exato do `motor/scripts/regras.mjs` da branch `fish-voz` do meus-videos (PR #5) — `provedorVoz` só aceita `"fish"`/`"edge"`, `vozFish` tem de casar `/^[A-Za-z0-9_-]{8,64}$/` e só vale com `provedorVoz: "fish"`.
- **"Gerar de novo com outra voz"** oferece a lista unificada (Fish + Edge) e troca a escolha inteira, com o prefixo; a tela **Voz padrão** dos ajustes usa a mesma lista. Sem prévia de áudio na v1.
- **Depende, nesta ordem, do PR #61 (proxy `/api/tts`) e do PR #5 do meus-videos (motor)**: sem o proxy no ar, a voz Fish cai no Edge. O teste `tests/regras-copia.test.mjs` compara com a `main` do motor, então fica vermelho até o PR #5 entrar na `main` — conferido à mão contra a branch `fish-voz` (idêntico).
- Testes locais: 259/259 unitários e `tsc` verde.

### Sons de ambiente com retry (PR aberto, ainda sem merge)

- **Download do som tenta 3 vezes** (`baixaSom`, js/video-sons.js): o Freesound às vezes demora ou responde 429, e com uma só tentativa a cena ficava sem som. Agora tenta de novo com espera de ~2 s e ~5 s, e espera mais após 429 (até 20 s, respeitando o `Retry-After` que o proxy devolve). 400/403/413 não tentam de novo (endereço recusado ou som grande demais). O erro de tempo esgotado vira a mesma mensagem do proxy ("O Freesound demorou demais para mandar o som.").
- **Timeout do proxy de 15 s para 30 s** (`TEMPO`, functions/_proxy/sons.js, exportado para o teste): alinhado com os 30 s do app — antes o proxy abortava primeiro e o som caía. 429 do Freesound agora volta com `retryAfter` em segundos (do cabeçalho, ou 10 s).
- **Toast mostra o motivo** (`comSons`, js/video.js): além da contagem, mostra o motivo da primeira falha, por exemplo "3 som(ns) de ambiente não baixaram (O Freesound respondeu 429 (muitas requisições).); essas cenas ficam sem som." O motivo já estava em Ajustes → Últimos erros ("som do vídeo").
- Testes locais: 283/283 unitários (8 novos em tests/sons-proxy.test.mjs: TEMPO 30 s, som válido, 429 com e sem `retry-after`, timeout, endereço recusado, não-MP3 e som grande demais) e `tsc` verde. O retry do `baixaSom` em si não tem teste unitário: o módulo depende do `base.js` (DOM), então só é coberto por `node --check`, `tsc` e pelo teste no celular.

### IA personalizada sem autenticação (PR aberto, ainda sem merge)

- **Autenticação "Sem autenticação"** (`none`): para APIs abertas que funcionam sem chave. A faixa anônima grátis da OVH (`https://oai.endpoints.kepler.ai.cloud.ovh.net/v1`, ex.: `gpt-oss-120b`) recusava qualquer chave com 403 "authentication failed" — e nem a lista de modelos carregava — então o proxy agora aceita `a=none` e não envia nenhum cabeçalho de autorização: `pickProv` dispensa o segredo `CUSTOM_*_KEY` (e ignora o nome dele, mesmo perigoso), `hdrs` omite o `Authorization`, e `/api/models` e `/api/chat` não exigem a chave. O domínio continua precisando estar liberado (lista padrão ou `CUSTOM_HOSTS`). Com chave, nada muda: o segredo continua obrigatório no formato `CUSTOM_*_KEY`.
- **Cadastro no app** (`AUTENTICACOES_IA`, `addAI2`/`addAI3`): a opção aparece na escolha de autenticação ("Autenticação da API"); sem chave não há segredo para criar nem novo deploy para fazer. A IA conta como configurada (`syncCustom`) e o cartão mostra "Sem autenticação" em vez de "Falta o segredo"; ao remover, a confirmação não fala de segredo. A contagem do grupo virou "N de M prontas" e a IA ativa sem chave mostra "· sem autenticação" em vez de "· com chave".
- Testes locais: 291/291 unitários (7 novos em tests/ia-sem-autenticacao.test.mjs: `pickProv` com e sem chave, `hdrs` com e sem chave, `/api/models` e `/api/chat` sem chave e com chave sem segredo; 1 novo no harness de tests/app.test.mjs: `syncCustom` marca a IA sem autenticação como configurada) e `tsc` verde.

## 1.40.0 — 05/12/2026

> Correções da validação ao vivo da 1.39.0 (PR #53) e Central de APIs, Passos 1 a 4 (PRs #54 a #57). Versão visível do app atualizada para 1.40.0.

### Correções da validação ao vivo da 1.39.0 (PR #53, merge `2c78303`)

- **Toast no topo**: saiu do rodapé e foi para o topo, abaixo do cabeçalho, com a posição medida a partir da altura real do `header` — o `bottom: 184px` do PR #48 não bastou porque o rodapé muda de altura por modo. Um só toast, mesma posição, duração e variantes `ok`/`erro`/`aviso`.
- **Atalhos sem corte**: snap obrigatório alinha o início do botão e `scroll-padding` faz o último botão entrar inteiro; o fade continua.
- **Campo de mensagem sem barra vazio**: `#ta` com `overflow-y: hidden`; o campo cresce com o texto e só liga a rolagem acima de 140 px.
- **Enviar e "Gerar narração" sem verde com o campo vazio**: usam a superfície `--disabled` com seta/rótulo `--muted` e só ficam verdes com texto, como v0, Replit e Perplexity. O `.btn-motivo` continua para os outros motivos.
- **Toast de troca de modo nos 4 modos**: na verdade nenhum modo avisava — `trocaModo()` nunca chamava `toast()`; agora há uma só chamada, igual nos 4 modos, mesma duração (~4 s).
- **Token `--disabled` próprio** (superfície + texto `--muted`, cf. Claude) em vez de só `opacity` por cima da cor da marca.
- **Referências**: repositório `VoltAgent/awesome-design-md` (134 `DESIGN.md` de marcas populares), que confirmou a direção da Opção B e deu o padrão para os achados (botão desbotado com campo vazio, toast padronizado, snap alinhado).
- Testes locais: 229/229 unitários e 35/35 no navegador.

### "Gerar imagem" só verde com prompt (commit direto na `main`, `e074b16`)

- O mesmo padrão do PR #53 aplicado ao botão "Gerar imagem" (Mídia), que ficava verde com o prompt vazio e só avisava com toast ao tocar. Com o campo vazio ele fica apagado e continua avisando com o toast se for tocado.
- Testes locais: 230/230 unitários e 35/35 no navegador.

### Central de APIs, Passo 1: adaptador Freesound somente privado (PR #54, merge `0093367`)

- **Freesound como segundo adaptador do catálogo** (`buscar`, somente leitura, `publico: false`): busca de prévias de áudio reutilizando a rota `/api/sons` e a chave `FREESOUND_API_KEY` que já vive no servidor; a rota pública recusa a operação. Sem ela, o servidor responde 501. A chave nunca sai do servidor.
- Testes locais: 234/234 unitários e 35/35 no navegador.

### Central de APIs, Passo 2: limitação pública atômica com Durable Object (PR #55, merge `cf727fb`)

- **Novo Worker `do-limite/`** (classe `LimiteConectores`, um objeto por projeto): verificação e incremento do contador numa só operação, sem a condição de corrida do KV. Cotas inalteradas (20 por projeto/hora e 10 por IP/hora). Sem o binding, o gateway continua no limite por KV (melhor esforço); falha do DO falha fechada com 503.
- **Binding `LIMITE_CONECTORES`** criado no projeto `pocket-code-ai` (Production e Preview) via conector Cloudflare, sem precisar do painel; o Worker `pocket-code-limite` foi publicado antes do merge. Ajustes → Central de APIs mostra "limite atômico ativo" quando o binding está valendo.
- Testes locais: 240/240 unitários e 35/35 no navegador, incluindo rajada concorrente de 30 execuções paralelas (exatamente 20 OK e 10 com 429).

### Central de APIs, Passo 3: identidade de visitante por token de projeto (PR #56, merge `7138a87`)

- **Token de visitante por projeto**: a aprovação pública gera um token (`pk_...`, 32 bytes aleatórios), guardado só como hash SHA-256 na concessão e devolvido uma única vez. O projeto publicado envia o token no cabeçalho `X-PocketCode-Token`; o gateway confere token + origem exata + cota atômica (20 por projeto/hora e 10 por IP/hora, sem mudança). Token inválido não consome cota.
- **Rotação e revogação na tela de gestão** (Ajustes → Central de APIs → Gerenciar aprovações → Gerar ou rotacionar token; rota privada `POST /api/conectores/token`): girar o token invalida o anterior e o novo aparece uma só vez; revogar a concessão revoga o token junto. Reaprovar um projeto público preserva o token; aprovar como privado limpa o token.
- **Decisão registrada**: token por projeto em vez de Cloudflare Turnstile — o Turnstile prova navegador real, mas não amarra a chamada ao projeto, não dá revogação por projeto e exige widget e segredo novo; o token identifica o projeto, é revogável e não precisa de serviço externo nem muda a experiência do projeto publicado. O token fica no código do projeto publicado, então não é segredo de API: só vale com origem exata e cota.
- **Compatibilidade**: concessões públicas aprovadas antes deste passo não têm token e continuam funcionando só com origem e cota, até o dono gerar um; a tela Ver aprovações mostra quais estão sem token.
- Testes locais: 249/249 unitários e 35/35 no navegador.

### Central de APIs, Passo 4: segundo adaptador público, Wikipédia (PR #57, merge `e08045d`)

- **Wikipédia como segundo adaptador público** (`resumo`, somente leitura, sem chave): resumo de artigo da Wikipédia em português (`pt.wikipedia.org/api/rest_v1/page/summary/`), host fixo, GET, timeout de 8 s, resposta limitada a 100 KB e normalizada para `{ titulo, descricao, resumo, url, miniatura, desambiguacao }` — a API redireciona o título para a forma canônica e o adaptador segue no máximo um redirecionamento para o mesmo host e caminho fixo. Artigo inexistente responde 404. O gateway público confere token + origem exata + cota atômica, como no Open-Meteo.
- **Documentação atualizada** para o novo catálogo (Open-Meteo e Wikipédia públicos, Freesound privado) em `docs/apis-conectores.md`, `docs/proxy.md`, `docs/README.md`, `docs/continuar.md`, `docs/guia-de-uso.md`, `GUIA-COMPLETO.md`, `ARQUITETURA.md` e `CHATGPT-LEIAME.md`.
- Testes locais: 251/251 unitários e 35/35 no navegador.

## 1.39.0 — 05/12/2026

> Lote completo do PR #50, prints do Até terminar no README e no Guia (PR #51) e documentação atualizada pelo Lucas direto na `main`.

### Lote completo (PR #50, merge `e772fae`)
- **Contador da narração** (Mídia > Voz): mostra `X / 3.000 letras` ao lado do campo, atualizando ao digitar; amarelo quando faltam 300 letras e vermelho com "limite atingido" no teto (o campo já travava em 3.000).
- **Tela guiada do primeiro acesso**: primeira tela com os 4 modos (Código, Chat livre, Vídeo, Mídia) e o básico para começar, com botão "Começar a usar". Aparece uma vez, depois da senha; fechar grava `prefs.guiaVista` e não mostra de novo; reabre em Ajustes ("Ver guia de início").
- **Ícones unificados em SVG**: 33 ícones monocromáticos no mesmo traço do nav (`js/icones.js`); emoji fica só onde faz parte do nome do conteúdo (nomes de opções, atalhos de prompt, skills, toasts e hints).
- **Motivos e estados vazios**: "Encerrar todos os outros" ganha motivo quando não há outra sessão; ações do PR do Até terminar e do GitHub Actions mostram o motivo enquanto a IA responde; estados vazios sem título passam ao padrão `.em`.
- **Correção do CI na mesma branch** (commit `6ca2acf`): a tela guiada cobria a interface após o login e travava os testes de navegador (18 falhas de ~30 s cada, trabalho cancelado aos 10 minutos); o `entra()` dos testes agora fecha a guia, e 3 textos de teste usavam emojis que os ícones SVG substituíram. Testes locais: 226/226 unitários e 34/34 no navegador.

### README e Guia com prints (PR #51, merge `0ac5b9e7`)
- Nova seção "Até terminar" no README, com 2 prints, e 3 prints inline no GUIA-COMPLETO (chip ligado, tarefas ao vivo e card final do PR).
- `tests/navegador/capturas.mjs` com 3 cenas novas do Até terminar (repo e IA falsos, nada real) e regeneração dos 4 prints existentes com o visual atual (Opção B + PR #50).

### Documentação corrigida pelo Lucas direto na `main` (`13d694a`, `81e4276`)
- README e GUIA-COMPLETO passaram a documentar funcionalidades que já existiam e faltavam na documentação: Modo Missão, Equipe híbrida de agentes, Histórico de commits, Inspetor visual da prévia, anexos e edição sem IA, guia de início, conforto no celular e dados e acesso.
- Registrado o destino fixo de jogos em `cslucas106/meus-apps` (constante `REPO_JOGOS`, `js/projetos-destino.js`): jogos reconhecidos nunca são gravados no repositório selecionado, de propósito; em fork, troque a constante pelo próprio repositório.
- Registrada a rota `GET /api/uso` (neurons do Workers AI gastos hoje) e os segredos `CF_ACCOUNT_ID` e `CF_ANALYTICS_TOKEN`, e o KV `CONNECTORS` nos bindings da Central de APIs.
- Testes locais: 226/226 passaram; TypeScript sem erros; `node --check` em todos os `js/*.js`.

## 1.38.0 — 05/12/2026

> Redesign visual publicado na `main` (PR #46, merge `b2baf05`). Versão visível do app atualizada para 1.38.0.

### Identidade visual — Opção B, Estúdio criativo (Etapas 2 e 3)
- Novos tokens em `css/style.css`: fundo azulado `#0b1220`, superfície `#131a2a`, verde-água `#10b981` como marca com texto escuro, índigo como apoio, semânticas nomeadas e cores discretas por modo; aliases legados (`--c`, `--b`, `--t`, `--m`, `--g`, `--g2`, `--i`, `--r`) mantidos para compatibilidade.
- Tipografia com escala 12/13/15/17/20 px, sem textos abaixo de 12 px e sem meios-pixels; título de seção com 17 px.
- Alvos de toque com mínimo de 44 px, resposta visual ao toque, foco visível nunca anulado, `prefers-reduced-motion` desligando todas as animações e largura máxima de 720 px no desktop.
- Toast com variantes de sucesso/erro/aviso e posição acima do compositor; estado vazio padronizado; botão desabilitado sempre com o motivo visível; estilos de tabela, `select` e `:invalid`.

### Telas (Etapa 4)
- Código e Chat livre: título "Chats" sem "de" vazio, botão Site com nome acessível, diálogo de senha com explicação, toast "De volta ao repositório" só com nome.
- Vídeo: gaveta agrupada em Conteúdo, Visual e som e Publicação; "Sem imagens" sem vermelho; botão principal desabilitado com motivo.
- Mídia: voz padrão única (Antonio, `VOZ_PADRAO`) nas telas de Vídeo e Mídia; botão de narração desabilitado com motivo.
- Ajustes: plural de chats corrigido ("1 chat" / "2 chats"); botão "Pedir proteção" fora do parágrafo.

### Testes e documentação (Etapas 6 e 7)
- Novos testes em `tests/redesign.test.mjs` cobrindo tokens, tipografia, toque, foco, toast e as correções acima.
- Guia visual em `docs/design.md`; `ARQUITETURA.md` e `docs/README.md` atualizados.
- Correção pré-existente: o teste "Projeto 2 Parte 5" falhava na `main` porque a reescrita do `CHATGPT-LEIAME.md` tinha apagado o status do Projeto 2; a seção foi restaurada com o estado real (5 partes concluídas), sem mudar o teste.
- Testes locais: 214/214 passaram (205 existentes + 9 do redesign); TypeScript sem erros; `node --check` em todos os `js/*.js`.

## 1.37.0 — 04/12/2026

### Projeto 2 — Parte 5: documentação e acabamento
- Consolidado o manual da Central Inteligente de APIs: fluxo de aprovação, chamadas privadas e públicas, contratos, exemplos, respostas e códigos de erro.
- Corrigidos contratos e instruções para refletir o comportamento real das rotas, incluindo a revogação por projeto + conector.
- Atualizados arquitetura, guia completo, guia de uso, índice de documentação, mapa de continuidade e README.
- Registrada a conclusão da Parte 4: 204 testes automatizados aprovados, TypeScript/sintaxe/formatação aprovados e Playwright aprovado no workflow #417.
- Atualizada a versão visível do app para 1.37.0.

### Escopo e limites preservados
- O catálogo executável continua restrito ao Open-Meteo, somente leitura e sem chave; a documentação não anuncia conectores ainda não implementados.
- A IA pode recomendar, mas não aprova nem conecta APIs. Concessões continuam exigindo confirmação humana.
- O KV `CONNECTORS` continua separado de `LOCK`; commits não criam nem associam bindings no painel do Cloudflare.
- As cotas públicas em Workers KV continuam sendo de melhor esforço (20 por projeto/hora e 10 por IP/hora), não atômicas.

## 1.36.0 — 04/12/2026

### Qualidade e segurança — Projeto 2, Parte 4 (em andamento)
- Ampliada a cobertura simulada do gateway para autenticação, permissões, entrada inválida, falhas externas, respostas grandes e limites por projeto/IP.
- O adaptador agora interrompe a leitura assim que a resposta externa ultrapassa 100 KB; a verificação de cotas evita consumir um contador quando o outro já está esgotado.
- Alinhada a cota por IP a 10 consultas por hora. As cotas seguem sendo de melhor esforço, pois KV não oferece incremento atômico neste fluxo.

### Novidades
- **Projeto 2, Parte 3 — primeira entrega do gateway de conectores:** aprovações e revogações por projeto guardadas em KV separado (`CONNECTORS`), execução privada autenticada e rota pública para projetos publicados.
- Primeiro adaptador disponível no servidor: Open-Meteo, somente leitura, com host fixo, validação de coordenadas, timeout, limite de resposta e redirecionamento manual.

### Segurança e limites
- O gateway público exige aprovação explícita, origem HTTPS exata e operação marcada como pública no catálogo; nesta versão só Open-Meteo pode ser público.
- O KV `CONNECTORS` é opcional para o restante do app; sem ele a Central responde 503. A gestão visual para listar, aprovar e revogar concessões já está disponível em Ajustes → Central de APIs; outros adaptadores e configuração segura de credenciais ainda estão pendentes.

## 1.35.0 — 04/12/2026

### Novidades
- **Projeto 2, Parte 2 — Descoberta assistida de APIs:** a IA no Modo Código identifica necessidades reais de integração e compara opções com base no contexto do projeto e no inventário de conectores já existentes.
- Propostas estruturadas são validadas e exibidas em um cartão com capacidades, autenticação, custos, limites, dados, permissões, riscos, pendências e nível de confiança.
- Links informados precisam usar HTTPS; fontes não consultadas são marcadas como não verificadas.

### Segurança e limites
- Esta etapa não tem busca web em tempo real e não conecta serviços, executa chamadas, solicita credenciais ou concede permissões.
- A revisão humana continua obrigatória; configuração e execução ficam para a Parte 3.
## Projeto 2, Parte 1 — Catálogo e arquitetura de conectores

- Define o modelo declarativo do catálogo de APIs e a separação entre catálogo, adaptadores e registro/roteador.
- Estabelece contratos de entrada/saída, permissões mínimas, aprovação humana, proteção de credenciais, hosts permitidos, limites, custos, erros e requisitos de testes.
- Documenta as integrações de dados e mídia já existentes como inventário a avaliar, sem alterar seu comportamento.
- Etapa documental: nenhum conector foi ativado, nenhuma credencial foi criada e nenhuma rota existente foi modificada.

## 1.34.0 — Publicação automática de jogos em meus-apps

- Jogos reconhecidos no Modo Código passam a ser publicados em pastas exclusivas de `cslucas106/meus-apps`, sem gravar seus arquivos no repositório do PocketCode AI.
- A publicação copia os arquivos gerados e os recursos binários encontrados na pasta do jogo na origem.
- A opção Branch + PR cria uma PR no repositório de destino; o commit direto atualiza a branch principal de `meus-apps`.
- A operação é interrompida se as árvores estiverem incompletas ou os recursos excederem os limites, sem fallback para o repositório principal.
- O token do GitHub precisa de acesso de escrita no repositório de destino.

# O que mudou

## 1.33.0 — 04/12/2026

### Novidades
- **Projeto 1, Parte 6 — acabamento e documentação Phaser:** exemplos de pedidos para plataforma, RPG, corrida, estratégia e puzzle, com orientações distintas para Chat livre e Modo Código.
- O guia de uso agora explica seleção automática do Phaser, revisão, prévia, autoverificação e publicação no GitHub Pages.
- README e arquitetura atualizados para refletir a versão 1.32.0/1.33.0 e os limites reais da publicação.

### Qualidade
- Corrige a orientação antiga que dizia que a prévia não carregava imagens e sons; agora documenta a busca de recursos estáticos existentes na branch e os limites aplicáveis.
- Explicita que a análise de dependências é estática e que a transferência automática entre repositórios diferentes não está implementada.

## 1.32.0 — 04/12/2026

### Novidades
- **Projeto 1, Parte 5 — publicação no GitHub Pages:** após enviar um jogo Phaser, o PocketCode reúne o HTML principal e suas dependências locais conhecidas e confere referências estáticas de CSS, JavaScript, imagens, áudio e dados.
- O status do card orienta quando aceitar o PR, qual branch precisa ser publicada e como conferir o jogo no site real.

### Qualidade
- Testes unitários para a identificação de arquivos locais ausentes e testes de integração estática do fluxo de publicação.
- A verificação não tenta executar caminhos dinâmicos nem substitui a conferência manual do jogo publicado.

## 1.31.0 — 04/12/2026

### Novidades
- **Projeto 1, Parte 4 — testes e autoverificação Phaser:** o contrato declarativo agora simula toque no canvas e teclado e verifica inicialização, cena ativa, dados de jogo, entidades, corpos Arcade Physics e posição de objetos.
- Falhas nesses cenários retornam ao fluxo existente de correção automática da IA, sem executar JavaScript arbitrário do contrato.

### Qualidade
- Testes unitários para validar limites e formatos do novo contrato.
- Teste E2E do runner Phaser dentro do iframe isolado.
- Os sinais observados não substituem revisão humana nem validam critérios subjetivos de qualidade do jogo.

## 1.30.0 — 04/12/2026

### Novidades
- **Projeto 1, Parte 3 — capacidade de criação da IA:** a Skill Phaser agora orienta a criação de jogos de plataforma, RPG/exploração, corrida, estratégia/defesa, ação/sobrevivência e puzzles.
- A orientação cobre ciclo principal, menus, fases, personagens, física, colisões, animações, controles, HUD e progressão conforme o gênero, priorizando uma primeira versão pequena e jogável.
- A mesma Skill continua sendo usada no Chat livre e no Modo Código; páginas e experiências que não são jogos permanecem fora do fluxo Phaser.

### Qualidade
- Teste unitário para garantir que a Skill mantenha a cobertura dos gêneros e sistemas definidos para esta parte.
- A Parte 3 não declara jogabilidade validada; a verificação funcional específica permanece na Parte 4.

## 1.29.0 — 04/12/2026

### Novidades
- **Projeto 1, Parte 2 — execução e prévia Phaser:** a seleção do motor e a Skill passam a ser compartilhadas entre Chat livre e Modo Código.
- A prévia isolada resolve recursos estáticos locais de jogos Phaser encontrados na branch ativa (imagens, áudio, spritesheets, mapas e URLs CSS/HTML), com limites de quantidade e tamanho para proteger o uso no celular.
- Os dados binários passam pelo proxy autenticado e os URLs blob são criados dentro do iframe sandbox; o token do GitHub não é enviado ao jogo.
- A autoverificação escondida reutiliza o mesmo carregamento de recursos da prévia visível.

### Qualidade
- Testes para referências relativas de recursos e para a inclusão do Phaser no prompt do Modo Código.

## 1.28.0 — 04/12/2026

### Novidades
- **Projeto 1, Parte 1 — fundação do Phaser:** jogos no Chat livre usam Phaser 3.90.0 como padrão quando nenhum outro motor é indicado. Pedidos de páginas e experiências que não sejam jogos continuam sem Phaser obrigatório.
- Registro inicial de adaptadores, Skill de Phaser e regras explícitas para tecnologias alternativas e motores ainda não integrados. A prévia mantém seus limites atuais para recursos locais; a integração completa será tratada nas próximas partes.

### Qualidade
- Testes unitários para motor padrão, tecnologias explicitamente solicitadas e motores ainda não integrados.


## 1.27.0 — 03/12/2026

### Novidades
- **🧠 Central inteligente de APIs e modelos (modo híbrido):** mantém o provedor escolhido manualmente como principal e ordena as reservas por histórico local de sucesso, velocidade do primeiro texto, testes aprovados e janela de contexto.
- Em falha temporária antes de começar a resposta, tenta as alternativas disponíveis em sequência; modelos marcados sem cota são excluídos. Se já chegou texto ou raciocínio, não reinicia a resposta.
- Ajustes mostra a reserva recomendada e a base da recomendação. A telemetria permanece local, sem enviar conteúdo do chat ou chaves.

### Qualidade
- Testes unitários da ordenação, exclusão de provedores indisponíveis, modelos sem cota e preservação da seleção manual.


## Infraestrutura de CI — 04/12/2026

- Evita execuções duplicadas: pushes em branches de trabalho deixam a validação para o Pull Request destinado à `main`; pushes na `main` continuam executando testes e deploy.
- Reaproveita o cache do pacote Playwright e do Chromium entre execuções. As dependências de sistema do navegador continuam sendo preparadas em cada runner, e nenhuma etapa de teste ou cobertura foi removida.
- A simulação da IA nos testes E2E não adiciona mais espera artificial entre blocos por padrão; o teste dedicado a streaming mantém atraso explícito para continuar verificando a chegada gradual do texto.

## 1.26.0 — 04/12/2026

### Novidades
- **🤝 Equipe híbrida de agentes:** o PocketCode consulta a IA para sugerir especialistas, permite ajustar a seleção e chama cada papel separadamente antes do agente principal.
- Os papéis disponíveis são Arquiteto, Desenvolvedor, Revisor, Testador e Segurança. Os relatórios são tratados como dados de apoio; a entrega, os commits e os PRs continuam sob os fluxos existentes.
- A equipe também participa das rodadas seguintes do modo Até terminar e da execução de missões aprovadas.

### Qualidade
- Jornada E2E móvel cobrindo sugestão, ajuste manual e chamadas independentes.
- O workflow de CI existente valida sintaxe, testes unitários, tipos e a jornada E2E móvel; a conclusão da etapa depende da leitura do resultado final dessas verificações.

## 1.25.0 — 03/12/2026

### Novidades
- **🎯 Modo Missão (primeiro incremento):** a IA prepara um plano estruturado de 2 a 8 etapas sem alterar arquivos. O cartão permite aprovar e iniciar a execução autônoma usando o fluxo existente de branch, commits, revisão e Pull Request, ou cancelar sem executar.
- Os modos 🎯 Missão e 🔁 Até terminar são mutuamente exclusivos; a missão só executa depois da aprovação explícita.

### Qualidade
- Testes unitários do contrato de plano e jornada E2E móvel de planejamento/cancelamento.

## 1.24.0 — 03/12/2026

### Novidades
- **Inspetor visual na prévia:** selecione elementos com toque, consulte identificação, classes e dimensões e experimente cor do texto/fundo, fonte, espaçamento, arredondamento e largura em tempo real. Os ajustes são temporários na prévia; o botão Pedir alteração à IA envia o contexto e os valores para gerar o código definitivo.


## 1.23.0 — 03/12/2026

### Novidades
- **Histórico de commits no PocketCode:** no menu da branch, consulte os 40 commits mais recentes, compare uma versão com a atual e restaure o estado completo de um commit antigo. A restauração cria um novo commit (sem apagar ou reescrever o histórico), confirma o impacto em todos os arquivos e destaca arquivos sensíveis.
- A comparação reutiliza o diff existente e mostra arquivos de texto; arquivos binários também são restaurados, mas não aparecem na comparação textual.

## 1.22.0 — 03/12/2026

### Novidades
- **Testes funcionais na autoverificação:** a IA pode entregar um contrato declarativo com cenários, ações e resultados esperados. O PocketCode executa esses cenários na prévia isolada, registra aprovação/falha e pode pedir correção à IA quando um teste falha. O contrato aceita apenas operações e verificações predefinidas; não executa JavaScript de teste fornecido pela IA.
- Se uma resposta não trouxer cenários funcionais, a verificação informa explicitamente que o comportamento não foi verificado; a abertura sem erros de JavaScript não é apresentada como prova de que os controles funcionam.

A versão em uso aparece em **Ajustes**, ao lado do título (ex.: `v1.0.0 · a1b2c3d`, com o commit publicado).
Regra para quem mexer no app: ao publicar uma mudança que a pessoa vá notar, suba a versão em `js/base.js` (`VERSAO`) e escreva aqui.
Número `maior.menor.correção`: correção = conserto sem novidade; menor = recurso novo; maior = algo que muda o jeito de usar.

## 1.21.0 — 25/11/2026

### Novidades
- **⚡ Comandos num chip só:** acabaram os chips ao lado (um por comando). Fica só **⚡ Comandos**, que abre a lista com filtro. A lista vem em **ordem alfabética** (sem diferenciar acento nem maiúscula).
- **⭐ Favoritos:** toque num comando e escolha **⭐ Favoritar** (ou **☆ Tirar dos favoritos**). Os favoritos aparecem **na frente**, também em ordem alfabética, e a lista reabre já na nova ordem. Os comandos que você já tinha continuam como estavam. Digitar `/nome` na caixa funciona como antes.
- **Boas-vindas mais curtas** no chat (com repositório e no Chat livre).

## 1.20.1 — 25/11/2026

### Novidades
- **🗑 Limpar todos** na aba **Chats** (ao lado de *+ Novo chat*): apaga todos os chats do repositório (ou do Chat livre) e já cria um **Chat 1** vazio, aberto. Pede confirmação; não funciona com a IA respondendo.

## 1.20.0 — 25/11/2026

### Novidades (modo Vídeo)
- **🚀 Sem conferência:** novo **Tipo de vídeo** ao lado de *Com dados públicos* e *Roteiro livre*. A IA escreve livre, com números, datas e fatos que ela conhece, e o app não trava por falta de fonte, de data, de link nem por número fora da tabela. A tabela de dados é opcional (só para cenas de gráfico, número, ícones e mapa). A estrutura do roteiro (cenas, formato, tamanhos) continua conferida.
- O aviso **"texto escrito com IA, sem fonte conferida"** no fim do vídeo continua ligado por padrão (desligue em *Final do vídeo*). A tela de fontes vem desligada nesse tipo.
- O pedido ganha o campo `semConferencia: true`. **Atenção:** a regra vale nas duas cópias (`js/video-regras.js` e `motor/scripts/regras.mjs` do `meus-videos`). Atualize primeiro o `meus-videos`; senão o teste `regras-copia` fica vermelho e o GitHub Actions recusa o pedido.

## 1.19.0 — 25/11/2026

### Novidades (modo Vídeo)
- **🖼️ Usar minha imagem:** na revisão do roteiro, cada cena ganha o botão **Usar minha imagem** (galeria ou câmera do celular), em qualquer opção de Imagens (inclusive *Sem imagens*). Até 10 por vídeo. O app reduz a imagem no aparelho (lado maior 1600 px, JPEG) antes de enviar, então o commit e o GitHub Actions ficam leves. A sua imagem vale mais que a foto real e que a gerada da mesma cena (e a cena com imagem sua não gasta cota de imagem gerada). Ela vai para `videos/<nome>/fundos/foto-N.jpg`, o mesmo nome que o motor já aceita, então o `meus-videos` não muda.
- Sem crédito de autor na cena para as suas imagens (são suas).
- Limite: a imagem fica só na memória do app até gerar o vídeo; se você fechar o app antes de aprovar, escolha de novo (o app avisa).

## 1.18.1 — 24/11/2026

### Correções
- **Skills com erro de YAML no GitHub:** uma descrição com dois-pontos ("Estilo viral: gancho forte") fazia o GitHub mostrar "Error in user YAML" no arquivo. Agora o app põe a descrição entre aspas ao salvar qualquer skill (escrita à mão ou entregue pela IA) e tira as aspas ao ler. As skills que vêm com o app, e as que já estavam no `minhas-skills` e no `meus-videos`, foram corrigidas.

## 1.18.0 — 24/11/2026

### Novidades
- **Jogos em Phaser:** o app percebe quando o projeto usa Phaser (pelo CDN, pelo `import` ou por `new Phaser.Game`). A prévia mostra o aviso **🎮 Jogo Phaser**, porque nela as imagens e os sons do repositório não carregam, e traz o link **Abrir no GitHub Pages**. Depois do commit, se o Pages estiver desligado, o app pergunta se quer ativar. Se o Pages publica outra branch, ele avisa. No modo Até terminar ele não pergunta nada, só deixa a dica.

## 1.17.3 — 24/11/2026

### Correções
- O nome da permissão do token para **criar repositórios** estava errado na documentação e no aviso de erro: o certo é **Repository creation** (leitura e escrita), não Administration.

### Qualidade
- Teste novo (`tests/regras-copia.test.mjs`): confere se as regras do vídeo do app são iguais às do `meus-videos`. Se alguém mudar só uma das cópias, o teste fica vermelho e o app não é publicado.

## 1.17.2 — 24/11/2026

### Documentação
- **README** e **ARQUITETURA** reescritos: visão geral, recursos por modo, diagramas de arquitetura e dos fluxos do agente e do vídeo, repositórios do ecossistema, segredos, segurança em camadas, limitações e qualidade (testes, tipos e publicação).
- **[Guia de uso](docs/guia-de-uso.md)** novo: cada parte do app passo a passo, tabelas de solução de problemas (acesso, IA, GitHub, código, vídeo, dados no aparelho), onde achar a causa de um erro e como pedir ajuda a uma IA, inclusive a modelos gratuitos.
- Capturas de tela atualizadas, com uma da gaveta do modo Vídeo.

### Correções
- **Erros do GitHub em português**: "Bad credentials", "Resource not accessible" e "rate limit" agora vêm com a explicação e o que fazer.
- **Kit para postar** ficava em "Carregando o texto do post…" para sempre quando o pedido do vídeo não podia ser lido (pasta apagada, sem rede).
- Textos com informação antiga: a mensagem de boas-vindas dizia que a senha ficava no celular (ela fica só no Cloudflare); o aviso de app bloqueado citava um botão "Definir senha" que não existe (é **Entrar**); o Chat livre ensinava a voltar por um item que saiu do menu; o erro de criar repositório apontava para uma seção que saiu do README.

## 1.17.1 — 24/11/2026

### Correções
- **IA personalizada**: se o endereço digitado for o do site (ex.: `openai.com`, `chatgpt.com`, `claude.ai`, `deepseek.com`), o app troca sozinho pelo endereço da API (`https://api.openai.com/v1`…). Antes dava "Domínio openai.com não liberado". Endereço sem `https://` também é corrigido.

## 1.17.0 — 24/11/2026

### Novidades
- **📚 Criar pasta e adicionar skill** no menu de skills (botão 📚 Skill e Ajustes): **➕ Adicionar skill** (escolhe a pasta), **📁 Criar pasta** (nome da área nova + a primeira skill dela) e, dentro de cada pasta, **➕ Adicionar skill aqui**. Você escreve a skill na hora (nome, descrição e instruções numa caixa de várias linhas) ou deixa a IA escrever: o pedido já vai pronto para a caixa de mensagem.
- **🔊 Volume dos sons de ambiente** (Vídeo > Sons de ambiente), em %, como o da trilha. O ▶ da revisão toca no volume escolhido.

## 1.16.0 — 24/11/2026

### Novidades (modo Vídeo)
- **🔊 Sons de ambiente** (Freesound; precisa do segredo `FREESOUND_API_KEY` no Cloudflare): na gaveta, **Sons de ambiente → 🤖 IA escolhe**. A IA marca até 3 cenas que falam de algo com som (chuva, mar, multidão, trânsito…) e o app acha um som curto com licença CC0 ou CC BY. Na revisão, cada cena mostra o som com **▶** para ouvir, **🔎 Trocar som** (busca com termo editável) e **✖ Sem som**; cenas sem som ganham **🔊 Pôr som de ambiente**.
- No vídeo, o som toca **baixinho por baixo da voz**, só durante a cena, entrando e saindo devagar. Os efeitos de transição continuam separados.
- O crédito dos sons (autor e licença) aparece no fim do vídeo, nas notas do Release e no post.

## 1.15.0 — 24/11/2026

### Novidades (modo Vídeo)
- **🔎 Busca de fotos de verdade** em cada cena do roteiro: **Trocar foto** (ou **Procurar foto**, em qualquer cena) abre um campo que você edita (Enter busca), a escolha da fonte **Wikimedia · Pixabay · NASA** e uma grade com as fotos. Toque numa para usar; **Mais resultados** traz a próxima página. Antes, "Outra foto" só alternava entre os resultados do mesmo termo e um termo errado não tinha conserto.
- **Pixabay** (precisa do segredo `PIXABAY_API_KEY` no Cloudflare) e **NASA** (sem chave; ficam de fora as fotos de terceiros). A busca automática do roteiro tenta o Commons e, sem nada, o Pixabay.
- O crédito de cada foto (autor, licença e fonte) aparece na cena, na tela de fontes, nas notas do Release e no post.

## 1.14.0 — 24/11/2026

### Novidades (modo Vídeo)
- **Gaveta nova**: cada menu (Modelo, Formato, Duração, Voz, Trilha, Legenda, Imagens, Tema, Efeitos, Direção, Datas, Final do vídeo, Cenas animadas, Antes do vídeo) vem **recolhido**, com a escolha atual no título. Toque para abrir. Nos menus de escolha aparece só a opção atual e um **＋**, que abre as outras em cartões; a escolhida troca de lugar com a anterior.
- **Padrões novos**: voz Antonio, sem trilha, sem imagens, tema 🤖 *IA decide*, sem efeitos, direção padrão, sem datas exatas e gerar sem storyboard.
- **🎵 5 trilhas novas** (todas geradas na hora, sem direito autoral): Lo-fi, Épica, Suspense, Alegre e Eletrônica.
- **Volume da trilha** em %, com **▶ Testar com a voz** (um trecho da trilha com a narração do seu último vídeo). A trilha também ficou mais alta: 50% já fica bem mais audível que antes, e ela abaixa menos quando a voz fala.
- **Legenda**: *Sem legenda* ou *Com legenda*, com 4 estilos: Animada, Simples (faixa de TV), Grande (uma palavra por vez) e Caixa.
- **Efeitos sonoros**: *Sem efeitos* ou *Com efeitos*, com os estilos Completo, Suave, Só transições, Arcade e 🤖 IA decide.
- **Tema visual 🤖 IA decide**: a IA escolhe o visual que combina com o assunto e com o estilo de direção; a revisão mostra o que ela escolheu.
- **Final do vídeo**: interruptores para **mostrar a tela de fontes**, **falar as fontes** (a voz lê as instituições no fim), **aviso de texto escrito com IA** (roteiro livre) e **post e hashtags**. Sem fontes e sem aviso, o vídeo termina na última cena.
- **Duração ~120 s**.
- O aviso do roteiro livre agora diz *"Só as datas e os números foram conferidos"* quando há datas da Wikipédia (antes dizia "sem fonte conferida" mesmo com elas).

## 1.13.0 — 24/11/2026

### Novidades
- **📚 Você escolhe as skills que a IA lê**: quando a IA pede para ler skills, abre uma janela com uma caixinha para cada uma (vêm marcadas). Toque em **Enviar marcadas**, desmarque as que não quer ou toque em **🚫 Não enviar nenhuma** (a IA continua sem elas). Para não ser perguntado de novo, marque *Sempre enviar sem perguntar* ou ligue **📚 Enviar skills sem perguntar** em Ajustes > Como o agente trabalha.
- **🎙️ Narração separada** na tela do vídeo pronto: player e botão **⬇️ Baixar narração (MP3)** logo abaixo do vídeo. A trilha sozinha (MP3) também aparece na lista de arquivos.

### Mudanças
- **Menu de repositórios** sem o item *Chat livre*: o Chat livre tem o próprio modo (botão de modos, no começo do cabeçalho). Escolher um repositório estando no Chat livre volta para o modo Código.
- **Bloco de código**: ⬇️ Baixar e Copiar ficam em cima e **👁 Abrir prévia** vai para o pé do bloco. Resposta que é quase só código não mostra mais o 📋 Copiar da mensagem (o do bloco basta).

### Correções
- **Fotos do Wikimedia Commons não apareciam no vídeo**: a Wikimedia responde 429 (excesso de acessos) aos servidores do GitHub. Agora o app baixa cada foto pelo Cloudflare (rota nova `/api/foto`) e grava junto com o pedido, em `fundos/foto-N.jpg`; o GitHub só tenta baixar as que faltarem, esperando mais quando recebe 429.

## 1.12.0 — 24/11/2026

### Novidades
- **🧪 Cenas animadas pela IA** (modo Vídeo, opção *Cenas animadas pela IA → Pode criar*; vem desligada): em até 2 cenas, a IA escreve o código de uma animação que as cenas prontas não fazem, como um copo enchendo até a porcentagem, moedas empilhando ou uma barra subindo com o número.
  - **Segurança:** o código só pode usar um pedaço pequeno e seguro do JavaScript (sem laços, sem acesso à página, à internet ou ao repositório) e roda num teste isolado antes do vídeo. Todo número que aparece na tela é conferido com a tabela, como na narração.
  - **Se der errado**, a cena vira um texto com o título, o vídeo sai do mesmo jeito e o storyboard avisa o motivo.
  - Na revisão do roteiro, **🧪 Código da animação** mostra o código de cada uma.

## 1.11.0 — 24/11/2026

### Novidades
- **📚 Minhas skills**: um repositório só para as suas skills (`minhas-skills`, privado), com uma pasta por área (jogos, vídeos, sites, design…), que vale em **todos os modos**, inclusive o Chat livre. Se ele ainda não existe, o app cria e já põe skills de Three.js, jogo 2D, controles de toque, dois estilos de vídeo, landing page e paleta de cores.
- **Botão 📚 Skill** (em cima da caixa de mensagem): escolha a área e a skill para **fixar** no chat. Ela aparece como etiqueta (`📚 threejs-3d ✕`) e vale em todas as mensagens daquele chat até você tocar no ✕. Sem fixar nada, a IA vê a lista e lê sozinha a skill que precisar.
- **Criar skill pelo chat**: "crie uma skill de jogos de plataforma" traz um card **💾 Salvar em minhas-skills**, que grava direto na pasta certa.
- **🎬 Estilo de direção** (modo Vídeo): as skills da pasta `videos/` viram estilos para escolher (ex.: documentário, TikTok).

## 1.10.0 — 23/11/2026

### Novidades
- **🎞️ Storyboard antes do vídeo** (modo Vídeo > Antes do vídeo, ligado por padrão): ao aprovar o roteiro, o GitHub tira em 1 a 2 minutos uma foto de cada cena e grava a narração. Você vê as fotos com a narração de cada uma, toca **▶ Ouvir esta cena** e só então escolhe **✅ Ficou bom: gerar o vídeo** (sem refazer nada) ou **✏️ Mudar o roteiro**. Quer pular? Escolha **Gerar direto**. Storyboards que não viraram vídeo somem sozinhos depois de 3 dias.
- **🗺️ Mapa de municípios**: a cena de mapa agora também pinta as cidades de um estado pelo valor (até 30, ex. "as 10 cidades mais populosas do Ceará"), com o contorno das malhas do IBGE e o crédito no fim do vídeo.

## 1.9.0 — 23/11/2026

### Novidades
- **📷 Fotos reais** (modo Vídeo > Imagens de fundo, ao lado de *Sem imagens* e *🎨 Geradas (FLUX)*): a IA sugere o que procurar em cada cena e o app busca fotos com licença livre no **Wikimedia Commons** (até 6 por vídeo). Na revisão, cada cena mostra a foto com **Outra foto**, **Procurar outra coisa** e **Tirar foto**. O crédito (autor e licença) aparece embaixo da cena, na tela final de fontes, no `LEIAME.md` e no texto do post.
- **🎨 Tema visual**: Escuro, Neon, Jornal (claro), Natureza e Pop, cada um com cores e fonte próprias. Com imagens geradas (FLUX), o estilo do tema também vai no pedido da imagem.
- **🔊 Efeitos sonoros** (ligado por padrão): whoosh nas trocas de cena, pop a cada item da lista ou da linha do tempo, tique-taque no número subindo e um plim no fim. Ficam baixinhos, por baixo da narração e da trilha.

## 1.8.0 — 23/11/2026

### Novidades
- **✍️ Roteiro livre** (modo Vídeo > Tipo de vídeo): para curiosidades, dicas e histórias sem estatística. A IA escreve sem buscar fontes; número só entra se você informar (✍️ Eu tenho esse dado). Com **📖 Conferir na Wikipédia** ligado, o app lê os artigos do assunto e só deixa passar os anos que aparecem neles. O fim do vídeo avisa: "texto escrito com IA, sem fonte conferida".
  - Pediu um tema sem números (filosofia, história…) no vídeo com dados? Em vez de só dar erro, aparece **✍️ Fazer como roteiro livre**.
- **🗓️ Cena linha do tempo**: acontecimentos em ordem, com o ano e o que aconteceu, sem gráfico. E a **cena lista**: dicas, curiosidades ou um Top 5 em texto, item por item.
- **Modelos prontos**: 🏆 Top 5, ↔️ Antes e depois, 💡 Você sabia? e 🗓️ Linha do tempo (ou ✨ Livre escolha).
- **📣 Kit para postar**: cada vídeo sai com **capa** (foto da abertura, sem legenda) e **texto do post** (2 a 3 frases, as fontes e as hashtags), conferido como o resto do roteiro. Aparece na tela do vídeo pronto, com **📋 Copiar texto do post**, e vai no Release (`capa.jpg` e `post.txt`).
- **➕ Adicionar fonte** (aba Fontes do Vídeo): cadastre uma fonte pública (nome, domínio, o que tem, exemplo de endereço). Ela entra no catálogo da IA quando o domínio estiver no segredo `DADOS_HOSTS` do Cloudflare; o app avisa o que falta e copia o valor pronto.

### Correções
- **Ano sem ponto**: 1904, e não 1.904. Ano também não pode mais virar valor de gráfico (linha, barras, comparação): vai na linha do tempo.

## 1.7.2 — 23/11/2026

### Novidades
- **🗑 Excluir esta narração** na própria tela da narração pronta (modo Mídia > Voz).
- **↻ Atualizar app** também nos Ajustes do Vídeo e da Mídia (antes só nos Ajustes do Código e do Chat livre).

## 1.7.1 — 23/11/2026

### Correções
- **🎬🎙️ "Failed to fetch" ao minimizar o app.** Com o app minimizado (ou sem internet) o celular congela a página, e o acompanhamento do vídeo ou da narração dava erro, mesmo com o GitHub trabalhando normalmente. Agora ele espera o app voltar à tela e continua sozinho; só desiste depois de uns 3 minutos seguidos sem internet com o app aberto. Se mesmo assim der erro, aparece **Continuar acompanhando**.
- **Narração travada na instalação.** No repositório dos vídeos, a instalação das ferramentas (ffmpeg, vozes) agora tem tempo máximo e repete até 3 vezes quando os servidores do GitHub demoram (uma narração ficou mais de 8 minutos parada ali).

## 1.7.0 — 23/11/2026

### Novidades
- **🗑 Excluir vídeos, narrações e imagens pelo app.** Na aba **Vídeos** (e na tela do vídeo pronto) e na **Galeria**, cada item tem 🗑. Com confirmação, apaga do GitHub o Release com os arquivos, a tag e a pasta do item. Se o mesmo vídeo tiver outra versão (gerado de novo com outra voz), a pasta fica e só aquela versão sai.
- **☁️ Imagens no GitHub.** Na **Galeria**, toque numa imagem para **⬇️ Baixar**, **☁️ Salvar no GitHub** (vai para `imagens/<nome>/` do repositório dos vídeos, com um LEIAME.md com a descrição) ou **🗑 Excluir** (do aparelho e, se quiser, do GitHub). As já salvas ganham ☁️, e as que só estão no GitHub aparecem numa lista própria.
- **Repositório dos vídeos organizado por item.** Cada vídeo fica em `videos/<nome>/` (pedido, imagens de fundo e um `LEIAME.md` com título, fontes e os links dos Releases, escrito pelo próprio GitHub Actions), cada narração em `audios/<nome>/` e cada imagem em `imagens/<nome>/`. Os pedidos antigos foram mudados para essas pastas.

### Segurança
- O proxy só deixa apagar Releases e tags de vídeo/narração (`video-*` e `voz-*`) e só no repositório dos vídeos (`meus-videos`, ou o do segredo `VIDEOS_REPO`). Antes de apagar um Release, ele confere no GitHub de quem é a tag.

## 1.6.0 — 23/11/2026

### Novidades
- **📋 Copiar e ✏️ Editar mensagens.** Toda mensagem do chat (da IA e sua) tem **📋 Copiar**, que leva o texto inteiro (o da IA em Markdown). Nas suas, **✏️ Editar e reenviar** devolve o texto para o campo: a mensagem e o que veio depois saem do chat, você muda e envia de novo.
- **Blocos de código longos recolhidos.** Código com mais de 8 linhas aparece recolhido, com **Mostrar tudo** / **Recolher**. **Copiar** e **👁 Prévia** ficam sempre no topo do bloco e, no Chat livre, também **⬇️ Baixar** (salva com o nome e a extensão certos, ex. `codigo-1.html`).
- **🎬 Vídeo: escolha a abertura.** A IA propõe 3 começos (uma pergunta, um número forte e uma curiosidade) e você toca no que prende mais. O que tiver número fora da tabela aparece marcado.
- **Modelos de IA mais fáceis de escolher.** No menu de modelos (canto de cima), uma linha explica os nomes (flash/mini = rápido, pro = mais inteligente, número maior = mais novo). O **Testar todos** agora mede o tempo de resposta: os que responderam aparecem do mais rápido ao mais lento, com **⚡** nos 3 mais rápidos.

### Correções
- **🎬 Vídeo: "[object Object]".** Quando a IA mandava o dado inteiro no lugar do id numa cena, o app usa só o id; se ainda vier errado, a conferência explica o que fazer.
- **🎬 Vídeo: números que não são dado** deixaram de ser barrados: "século 19", ordinais (1º, 2ª) e décadas ("anos 90", "anos 1990", "década de 80"). Idade, temperatura e ano solto continuam sendo conferidos.
- **🎙️ Voz sem emoção.** As vozes do Edge não interpretam tom: indicações entre colchetes, como `[raivoso]`, eram lidas em voz alta. Agora saem do texto antes de narrar (na tela de Voz e na narração dos vídeos), com um aviso na tela de Voz.

## 1.5.0 — 23/11/2026

### Novidades
- **🎬 Vídeos com ritmo de vídeo, não de slide.** A IA agora trabalha como "diretora": uma ideia por cena (2 a 4 segundos), tipos de cena variados e transição em cada uma.
  - **Legenda animada:** a palavra falada acende na hora certa (tempo de cada palavra vindo da voz do Edge).
  - **Números junto com a voz:** a contagem, as barras e as linhas começam quando a narração fala o número.
  - **Cenas novas:** comparação (A x B), ranking (do último ao primeiro), mapa do Brasil com estados acesos e 100 bonequinhos para porcentagem.
  - **Transições:** corte, zoom, deslizar e subir; e um fundo que se mexe devagar.
  - **Imagens de fundo** geradas pelo FLUX (até 6 por vídeo), com movimento de câmera lento.
  - **Trilha** animada ou calma, criada nota por nota (sem direito autoral), que abaixa sozinha quando a voz fala. Sai também separada (`trilha.mp3`).
- Na tela de criar: escolha de **trilha**, **legenda** e **imagens de fundo**. "Gerar de novo com outra voz" reaproveita o roteiro e as imagens.

## 1.4.1 — 23/11/2026

### Correções
- **🎬 Vídeo: números falados em partes.** "2 milhões e 500 mil" agora é conferido como 2.500.000, e não como "2 milhões" + "500 mil".
- **"Mais de", "menos de", "quase" e "cerca de"** são entendidos: o número precisa ser verdade e perto do valor da tabela (para 2.428.708, "mais de 2 milhões e 400 mil" passa; "mais de 2 milhões e 500 mil" é barrado, porque é falso).

## 1.4.0 — 23/11/2026

### Novidades
- **🎬 Vídeo: informar um dado que a IA não achou.** No aviso "Não achei" cada item tem **✍️ Eu tenho esse dado**, e a tabela tem **➕ Adicionar um dado meu**. Você preenche o que é, o valor, a fonte e a data (link opcional), e a IA ajusta o roteiro com ele.
  - O dado ganha o selo **✍️ informado por você** e não trava a aprovação; no vídeo, a tela de fontes mostra "informado por quem fez o vídeo".
  - A IA não consegue mudar o valor, a fonte ou a data do que você digitou, nem marcar um número dela como "informado por você".

## 1.3.0 — 23/11/2026

### Novidades
- **Modos**: o botão quadrado no começo do cabeçalho troca entre **🧑‍💻 Código**, **💬 Chat livre**, **🎬 Vídeo** e **🎨 Mídia**. Cada modo tem o próprio menu de baixo.
- **🎬 Modo Vídeo**: você descreve o vídeo; a IA busca os números nas **fontes públicas liberadas** (IBGE, Banco Central, BrasilAPI, Câmara, Senado, Banco Mundial, Open-Meteo, Wikipédia) e escreve o roteiro. O app mostra a tabela de dados com fonte e data, e marca cada número da narração como "na tabela" ou "fora da tabela".
  - **Nada é inventado**: cada valor precisa aparecer na resposta da fonte que o app buscou; número fora da tabela trava o botão de aprovar; o que não foi achado aparece num aviso "Não achei" (seguir sem isso ou procurar em outra fonte).
  - Aprovado, o pedido vai para o repositório público **meus-videos**, e o GitHub Actions faz a narração (vozes do Edge, sincronizada com as cenas), desenha as cenas com o **Remotion** e publica um Release com **vídeo com narração, vídeo sem áudio, narracao.mp3 e legendas.srt**.
  - Abas **Vídeos** (os prontos), **Fontes** (o que a IA pode usar) e **Ajustes** (repositório, voz e velocidade).
- **🎨 Modo Mídia**: **Imagem** (Cloudflare FLUX ou Gemini) e **Voz** (texto vira narração em mp3 + legendas, pelo GitHub Actions). A **Galeria** mostra as imagens guardadas no aparelho e as narrações.

### Segurança
- Rota nova `/api/dados` no proxy: só GET, só https, só os domínios da lista `FONTES_HOSTS`, redirecionamento só para a mesma lista, até 2 MB lidos e 400 KB devolvidos. Não leva nenhuma chave.
- O repositório dos vídeos não guarda segredo nenhum: a voz do Edge não pede chave e o Release usa o token automático do Actions.

## 1.2.0 — 23/11/2026

### Novidades
- **📚 Skills**: manuais em Markdown na pasta `.pocketcode/skills/` do repositório. A IA recebe só a lista (nome e para que serve) e lê o manual com o bloco `ler` quando o pedido tem a ver. Peça "crie uma skill que…" no chat, ou veja e edite em **Ajustes → Como o agente trabalha → 📚 Skills**.
- **Menu de modelos mais limpo**: atrás de "Mostrar todos" ficam também as gerações antigas, as versões com data repetidas e os modelos **sem plano grátis** (o teste recebeu "limit: 0").

### Mudanças
- **Imagens**: o Cloudflare (FLUX) volta a ser o padrão; o Gemini só se escolhido, e se ele recusar por cota a imagem sai pelo Cloudflare com um aviso.
- O botão dos cards virou **🔀 Branch + PR** (cabe numa linha).

## 1.1.0 — 23/11/2026

Os itens que faltavam da avaliação profissional e os recursos sugeridos nela.

### Novidades
- **🎤 Ditado por voz**: botão ao lado da caixa de mensagem (aparece quando o navegador tem reconhecimento de voz). Fala em português e o texto entra no campo, sem enviar.
- **Compartilhar para o PocketCode**: com o app instalado, ele aparece em "Compartilhar" dos outros apps; texto, link ou mensagem de erro chegam no campo de mensagem.
- **🔍 Busca nas mensagens** (aba Chats): acha um texto em todos os chats do repositório, sem ligar para acento nem maiúscula, com o trecho marcado.
- **🧾 Console na prévia**: o que o app gerado escreve com `console.log`, avisos e erros aparece no botão 🧾 da prévia.
- **📊 Gasto por chat**: a lista de chats mostra quantos tokens (aproximados) cada chat já usou; o ⋯ do chat separa enviados e recebidos.
- **🎨 Imagens pelo Gemini** ("Nano Banana", `gemini-3.1-flash-image`), com a mesma `GEMINI_API_KEY`; o Cloudflare continua como opção (Ajustes → Como o agente trabalha → Gerador de imagens).
- **Card de arquivo compacto**: o código mostra ~6 linhas e os botões ficam lado a lado.

### Segurança
- Todo HTML do app passa por `html```, que escapa por padrão (texto da IA ou do GitHub nunca vira HTML), com um teste que barra HTML montado à mão.
- O token do GitHub só vai para o `api.github.com` nos redirecionamentos (o log do Actions vai a outro domínio sem ele).
- Limite de senha mais forte: o bloqueio cresce se o endereço insistir (15 min → 1 h → 4 h → 16 h → 24 h) e o IPv6 conta pelo bloco `/64`. Ajustes avisa se a `APP_PASSWORD` tiver menos de 16 caracteres.

### Qualidade (por dentro)
- Proxy dividido por assunto em `functions/_proxy/` (sessão, GitHub, IA) e o 🔁 Até terminar em três arquivos.
- Checagem de `null` ligada no TypeScript (`strictNullChecks`).

## 1.0.0 — 23/11/2026

Primeira versão numerada. Reúne a avaliação profissional do projeto e tudo o que veio dela.

### Novidades
- **🔐 Aparelhos conectados** (Ajustes → Avançado): lista cada aparelho que entrou, com país e último uso, e encerra um ou todos os outros sem trocar a senha. Precisa do KV `LOCK`.
- **Limite de contexto por modelo:** cada arquivo vai à IA com até ~35% da janela que o provedor informa (de 12 mil a 240 mil caracteres), em vez de 40 mil para todos. A aba Arquivos e o menu de modelos mostram a janela.
- **🔁 Até terminar:** a IA trabalha em rodadas numa branch própria, com lista de tarefas ao vivo, revisão obrigatória antes de concluir e PR no fim.
- **🔍 Busca no código** (bloco `buscar`), **⚡ comandos seus** (`/nome`) e **resumo automático** de conversa longa.
- **💭 Pensando / ✍️ Escrevendo** no lugar de código cru enquanto a resposta chega.
- **Menu de modelos** com etiquetas livre/pago, motivo de quem não respondeu e janela de contexto.
- **Aba Ajustes redesenhada**, **📐 Tamanho dos apps**, prévia em **⛶ tela cheia** e **apagar várias branches** de uma vez.
- **Versão visível** em Ajustes e este CHANGELOG.

### Segurança e dados
- Só a sessão por cookie entra (saíram o cabeçalho antigo `X-App-Password` e o `ALLOWED_EMAIL`); o bloqueio de `force` lê o corpo como JSON; a branch principal (qualquer nome) não é apagada.
- O aviso de arquivo sensível no merge confere **todos** os arquivos do PR (antes, só os 100 primeiros).
- Chats no **IndexedDB** (sem o limite de ~5 MB) e pedido de armazenamento persistente ao navegador.
- **Janelas próprias** no lugar de `confirm()`, `prompt()` e `alert()`.

### Repositórios grandes
- Repositórios, branches, PRs e arquivos de PR vêm **paginados** (antes paravam em 100).
- Quando o GitHub manda a lista de arquivos incompleta, o app avisa e a IA ainda lê pastas e arquivos fora dela.

### Qualidade (por dentro)
- **Deploy só depois dos testes:** o GitHub Actions publica a `main` no Cloudflare apenas se tudo passar.
- **Testes no navegador** (Playwright, Chrome de celular): login, menus, chat, commit e desfazer, PR e merge, prévia, arquivo sensível, erro da IA e aparelhos conectados.
- **Checagem de tipos** (TypeScript sobre o JavaScript, sem build) a cada commit.
- Código em **módulos ES**, **formatado com Prettier** e com **nomes descritivos** (ex.: `pf` → `prefs`, `ai` → `pedeIa`); prompts e HTML longos em partes.
- Documentação técnica dividida por assunto em [`docs/`](docs/README.md); capturas de tela no README.

## Antes de 1.0.0

Até 22/11/2026 o app foi construído sem número de versão: chat com várias IAs e troca automática, cards de commit e PR, patch, leitura automática de arquivos, autoverificação, verificação por GitHub Actions, memória do projeto (`PROJETO.md`), vários chats por repositório, geração de imagens, prévia isolada e aviso de arquivos sensíveis.

