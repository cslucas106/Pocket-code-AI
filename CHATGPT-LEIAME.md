# CHATGPT-LEIAME.md — Regras de continuidade e governança

> **Leitura obrigatória para qualquer sessão do ChatGPT que vá consultar, planejar, editar, testar ou publicar algo neste repositório.**
>
> Este documento é a referência operacional do projeto. Leia-o no início de cada nova conversa de trabalho, antes de sugerir ou executar alterações. Ele complementa — não substitui — a leitura do código e da documentação técnica.

**Projeto:** PocketCode AI  
**Repositório:** `cslucas106/Pocket-code-AI`  
**Idioma de comunicação:** português do Brasil  
**Prioridade máxima:** preservar o que já funciona e evitar regressões.

---

## 1. Regra de início: reconstrua o estado real antes de agir

Não presuma que a memória da conversa anterior está disponível ou correta. O estado do GitHub e os arquivos atuais são a fonte de verdade.

Antes de qualquer trabalho neste projeto:

1. Leia este `CHATGPT-LEIAME.md` por inteiro.
2. Consulte o estado atual do repositório no GitHub: branch padrão, último commit de `main`, branches de trabalho e Pull Requests abertos.
3. Se houver PR relacionado ao trabalho, leia sua descrição, diff, comentários relevantes e verificações do GitHub Actions. Não duplique nem sobrescreva trabalho que já esteja em andamento.
4. Leia `docs/continuar.md` e `ARQUITETURA.md`. Consulte também `README.md`, `GUIA-COMPLETO.md` e os documentos específicos de `docs/` conforme o assunto.
5. Inspecione os arquivos reais envolvidos e seus importadores, consumidores, rotas, dados, telas e testes. Não confie apenas no mapa de arquivos: ele pode ficar desatualizado.
6. Confira se o código que pretende alterar já existe, se há implementação parcial e se outra branch ou PR já está tratando do mesmo assunto.
7. Identifique os comportamentos existentes que podem ser afetados e defina como serão protegidos por testes.
8. Só então apresente um plano curto e execute a menor mudança coerente com o objetivo.

**Se não conseguir ler este documento ou verificar o estado atual do GitHub, não faça alterações.** Explique o que não conseguiu consultar e peça o acesso ou a informação necessária.

Não diga que leu, testou, publicou ou verificou algo sem realmente ter feito isso nesta sessão.

## 2. O que é o PocketCode AI

O PocketCode AI é um aplicativo web/PWA pessoal, pensado primeiro para uso no navegador do celular. O usuário é iniciante em programação e depende de instruções claras, sem pressupor computador, terminal ou experiência com Git.

O app reúne quatro modos principais:

| Modo | Responsabilidade |
|---|---|
| **Código** | Trabalhar em repositórios GitHub, ler arquivos, conversar com IAs, propor código e entregar alterações por commit ou Pull Request. |
| **Chat livre** | Conversar sem selecionar um repositório, com prévia isolada de páginas, jogos e experiências HTML/3D. |
| **Vídeo** | Planejar, conferir e produzir vídeos por meio do repositório e do motor externo de vídeo. |
| **Mídia** | Gerar/organizar imagens e narrações, com galeria. |

O aplicativo também possui, entre outros recursos que devem ser preservados:

- vários provedores e modelos de IA, incluindo provedores personalizados;
- streaming, troca de provedor em caso de falha, telemetria e teste de modelos;
- repositórios, branches, chats múltiplos, busca e memória de projeto via `PROJETO.md`;
- leitura automática de arquivos e busca no código;
- cards de entrega, patches, prévia isolada, diff, commits, Pull Requests, merge e desfazer;
- modo **Até terminar**, com trabalho em rodadas e branch própria;
- autoverificação funcional da prévia;
- histórico de commits e restauração segura por um novo commit;
- backup e restauração dos dados locais;
- skills, ajustes, login e sessões;
- modos Vídeo e Mídia, com integrações externas.

Esta lista é uma orientação inicial, não um inventário garantidamente completo. Confirme cada detalhe no código e na documentação antes de modificar qualquer recurso.

## 3. Arquitetura e limites que não podem ser ignorados

- **Hospedagem:** Cloudflare Pages.
- **Front-end:** `index.html`, `css/` e módulos JavaScript ES em `js/`. O app não usa um processo de build convencional.
- **Proxy:** `functions/api/[[path]].js` e módulos em `functions/_proxy/`. O proxy mantém os segredos no servidor e encaminha as chamadas permitidas.
- **Dados locais:** IndexedDB e localStorage no navegador. Não trate dados locais como se fossem dados persistentes no GitHub.
- **GitHub:** guarda o código do app e os repositórios externos que o app utiliza.
- **Publicação:** o workflow de CI valida o projeto; na branch principal, o deploy pode publicar no Cloudflare depois que os jobs necessários passam.

Consulte `ARQUITETURA.md` e `docs/proxy.md` para o fluxo completo. O repositório não ter `package.json` é intencional; não introduza uma cadeia de build ou dependências sem demonstrar necessidade e avaliar o impacto.

### Invariantes do front-end

- Os módulos de `js/` são carregados na ordem definida em `index.html`; `js/iniciar.js` deve permanecer por último.
- O estado compartilhado fica em `js/base.js`; as telas se integram por meio dos ganchos existentes. Respeite esse desenho e evite ciclos de importação.
- Monte HTML usando a tag segura `html` e os utilitários existentes, como `juntaHtml`. Não injete texto de IA, GitHub, usuário ou erros como HTML bruto.
- Não introduza `confirm()`, `prompt()` ou `alert()`. Use as janelas assíncronas de `js/dialogos.js`.
- Preserve acessibilidade: botões com ícone precisam de rótulos acessíveis; campos precisam de identificação; controles interativos devem ser controles reais.
- Preserve compatibilidade com a tela estreita e interação por toque. Testes devem continuar cobrindo o viewport móvel.

### Invariantes do proxy e da segurança

- Chaves de IA, tokens e demais segredos nunca podem ir para o navegador, arquivos públicos, logs ou respostas.
- Não contorne a lista permitida de rotas do GitHub nem a autenticação/sessão do proxy.
- Não adicione permissões, domínios, rotas ou variáveis de ambiente sem necessidade demonstrada.
- Não use operações Git destrutivas ou force-push. Não reescreva histórico.
- Ações que alterem ou apaguem dados precisam de confirmação clara, aviso proporcional ao impacto e tratamento de cancelamento.
- Preserve os avisos para arquivos sensíveis e as proteções da branch principal.
- Prévia de código gerado deve continuar isolada do próprio PocketCode.
- Nunca copie segredos reais para testes, documentação, exemplos, issues ou commits. Use valores fictícios.

## 4. Regras para implementar sem quebrar o app

1. **Não reescreva do zero** módulos ou fluxos que já existem.
2. Faça alterações pequenas, localizadas e compatíveis com os padrões atuais.
3. Antes de alterar uma função compartilhada, descubra todos os seus usos e efeitos colaterais.
4. Antes de alterar um contrato de dados, verifique quem grava, lê, importa, exporta ou migra esse dado.
5. Antes de alterar uma rota, confira cliente, proxy, allowlist, autenticação, tratamento de erro e testes.
6. Antes de alterar uma tela, confira seus eventos, seletores, acessibilidade, estado e comportamento em celular.
7. Não remova recursos, opções, compatibilidade ou testes só para simplificar uma implementação.
8. Não crie uma segunda infraestrutura de testes quando a existente puder ser ampliada.
9. Não adicione bibliotecas, serviços pagos, segredos, bindings ou configurações Cloudflare por conveniência. Explique o motivo e o impacto antes.
10. Se descobrir um bug preexistente fora do escopo, não o misture silenciosamente à mudança. Registre-o e proponha tratamento separado, salvo se impedir a tarefa atual.
11. Se uma alteração exigir mudanças em outro repositório do ecossistema, verifique a cópia correspondente e mantenha contratos sincronizados. Exemplo conhecido: regras do vídeo existem no app e no motor externo; consulte a documentação antes de mexer.
12. Não afirme que uma funcionalidade está completa só porque o código foi escrito. Diferencie implementação, teste automatizado, teste manual e publicação.

## 5. Fluxo obrigatório de GitHub

- Nunca trabalhe diretamente na `main`.
- Confirme o SHA atual de `main` antes de criar a branch.
- Crie uma branch com nome claro e relacionado à tarefa.
- Confira se já existe branch ou PR para o mesmo objetivo.
- Faça commits pequenos, com mensagens que expliquem a mudança.
- Abra Pull Request para revisão. Descreva escopo, arquivos alterados, comportamento esperado, riscos, testes executados e pendências.
- Não faça merge, não feche PR e não publique manualmente sem autorização explícita do usuário.
- Não use force-push, não apague branches alheias e não sobrescreva commits de outra pessoa.
- Se a branch base avançar ou houver conflito, reconcilie as alterações antes de continuar; nunca descarte mudanças para fazer o conflito desaparecer.
- Ao terminar, informe os links diretos do PR e das verificações, o que passou, o que falhou e o que ainda depende do usuário.

## 6. Testes: provar os fluxos, não apenas a sintaxe

O projeto já possui uma infraestrutura de testes. Antes de criar outra, leia `docs/continuar.md`, `.github/workflows/testes.yml` e os testes existentes.

A estrutura conhecida inclui:

- testes unitários e de integração em `tests/app.test.mjs` e demais arquivos de `tests/`;
- testes de navegador com Playwright em `tests/navegador/app.e2e.mjs`;
- servidor de teste que entrega o app e encaminha `/api/*` pelo proxy real;
- GitHub e provedor de IA simulados para que os testes não dependam de contas, chaves ou alterações reais;
- CI com Node 22, sintaxe, testes, checagem de tipos e execução no navegador;
- deploy condicionado aos jobs definidos no workflow.

Para cada mudança:

1. Acrescente ou atualize testes no nível correto: unidade para lógica isolada; integração para contratos entre módulos; E2E para jornadas completas.
2. Teste o caminho de sucesso, cancelamento, erro, estado vazio e limites relevantes, conforme aplicável.
3. Teste também os fluxos existentes que compartilham os mesmos módulos.
4. Execute as verificações disponíveis e leia os resultados completos do CI.
5. Se um teste falhar, investigue a causa. Não apague, enfraqueça ou pule o teste para obter um CI verde.
6. Não considere o job aprovado enquanto estiver em execução, pendente, cancelado ou sem resultado verificável.
7. Se não for possível executar localmente, use o GitHub Actions e informe claramente essa limitação.

O workflow `.github/workflows/testes.yml` é a fonte de verdade para os comandos e requisitos atuais. Não invente comandos com base em projetos de outra tecnologia.

## 7. Documentação e versionamento

Quando a mudança for relevante:

- atualize o documento técnico do assunto em `docs/`;
- atualize `docs/continuar.md` ou `ARQUITETURA.md` se o mapa, fluxo ou arquitetura mudar;
- atualize `CHANGELOG.md` com o que realmente mudou;
- atualize `README.md` ou `GUIA-COMPLETO.md` se mudar a experiência, instalação, configuração, segurança ou limitações;
- atualize a versão em `js/base.js` quando houver mudança perceptível no aplicativo, conforme a regra de versionamento do `README.md` e do `CHANGELOG.md`.

Mudança exclusivamente documental ou exclusivamente de testes não exige, por si só, alterar a versão do app. Nunca registre como concluído algo que ainda está em PR ou depende de deploy.

## 8. Projetos e ordem de evolução acordados

O plano anterior de etapas do projeto foi concluído e foi substituído pelos três projetos abaixo. Não misture etapas do plano antigo com estes projetos. A ordem foi definida pelo usuário e deve ser preservada.

### Projeto 1 — Integração do motor Phaser

**Prioridade atual: primeiro projeto a ser desenvolvido.**

Objetivo: melhorar a criação de jogos no Chat livre, usando Phaser como motor padrão quando a pessoa pedir um jogo e não especificar outro motor. Se a pessoa indicar explicitamente outro motor, respeite a escolha quando houver suporte; não simule compatibilidade com motores ainda não integrados. A arquitetura deve permitir adicionar outros motores no futuro.

Etapas:

1. **Fundação e arquitetura**
   - Auditar como o PocketCode atualmente interpreta pedidos e gera páginas, experiências e jogos.
   - Definir a integração do Phaser no fluxo existente sem afetar páginas e projetos que não sejam jogos.
   - Estabelecer a regra de seleção: Phaser por padrão para jogos sem motor especificado; outro motor somente quando pedido explicitamente e suportado.
   - Preparar uma arquitetura extensível por adaptadores independentes de motor.
   - Criar ou atualizar a Skill de Phaser para orientar a IA na geração de projetos.

2. **Execução e prévia**
   - Integrar a execução de projetos Phaser à prévia isolada já existente.
   - Garantir compatibilidade com telas de celular, controles por toque e redimensionamento.
   - Isolar erros do jogo para que não comprometam o PocketCode nem outros chats.

3. **Capacidade de criação da IA**
   - Ensinar a IA a estruturar jogos de diferentes gêneros, como plataforma, RPG/exploração, corrida, estratégia e ação/sobrevivência.
   - Cobrir menus, fases, personagens, física, colisões, animações, controles e progressão.
   - Preservar a possibilidade de criar páginas e experiências que não sejam jogos sem forçar o uso do Phaser.

4. **Testes e autoverificação**
   - Validar inicialização, carregamento de recursos, controles, movimentação, colisões, transições e erros.
   - Integrar verificações à autoverificação existente, sem confundir uma prévia que abriu com um jogo que funciona.
   - Permitir que falhas identificadas retornem à IA para correção e nova verificação.

5. **Publicação no GitHub Pages**
   - Preparar a exportação dos jogos e seus recursos para o repositório de destino.
   - Validar dependências, caminhos relativos e carregamento após a publicação.
   - Preservar o fluxo existente de revisão, commit e Pull Request.

6. **Acabamento e documentação**
   - Documentar como o motor padrão é escolhido e como pedir outro motor suportado.
   - Incluir exemplos e orientações para criação, prévia, testes e publicação.
   - Atualizar arquitetura, mapa técnico, changelog e testes relacionados.

### Projeto 2 — Central inteligente de APIs

<escape>**Status: concluído no escopo incremental abaixo (04/12/2026).**</escape>

Objetivo: permitir que a IA identifique APIs úteis para os projetos, avalie como integrá-las e ajude a conectar os serviços de forma organizada e segura, respeitando os limites do PocketCode e mantendo segredos no servidor.

Etapas:

1. **Catálogo e arquitetura de conectores — concluída**
   - Definir como APIs e seus conectores serão descritos, organizados e reutilizados.
   - Estabelecer contratos, permissões, limites e requisitos de segurança.

2. **Descoberta de APIs pela IA — concluída**
   - Permitir que a IA identifique quando um projeto precisa de uma API.
   - Avaliar opções, documentação, capacidades, limitações, autenticação e eventuais custos.
   - Apresentar a proposta para revisão antes de conectar serviços.

3. **Integração nos projetos — primeira entrega concluída**
   - Criar um fluxo para configurar e utilizar conectores aprovados, com permissões específicas por projeto e operação.
   - Manter chaves e credenciais protegidas no servidor, sem expô-las ao navegador ou ao código público.
   - Permitir, quando o proprietário autorizar explicitamente, que projetos publicados usem o gateway do PocketCode por uma lista exata de origens HTTPS.
   - Reutilizar integrações quando fizer sentido, sem duplicar conexões.
   - Separar acesso privado (sessão do PocketCode) de acesso público (concessão explícita, somente operações declaradas seguras, limites e revogação).

4. **Testes e validação — concluída**
   - Verificar autenticação, formatos de dados, limites, falhas, indisponibilidade e respostas inesperadas.
   - Testar os projetos que utilizam os conectores e preservar os fluxos já existentes.

5. **Documentação e acabamento — concluída**
   - Documentar catálogo, configuração, permissões, segurança, uso e limitações.
   - Atualizar arquitetura, testes e changelog.

**Resultado entregue e limites atuais:** a interface de aprovação/revogação está em Ajustes → Central de APIs; o KV `CONNECTORS` é separado de `LOCK`; o único adaptador executável é Open-Meteo (`previsao`), sem chave e somente leitura. A IA pode analisar e recomendar, mas não conecta serviços nem concede permissões sem confirmação humana. O gateway público usa origens HTTPS exatas e cotas KV de melhor esforço (20 chamadas por projeto/hora e 10 por IP/hora); `Origin`/CORS não são autenticação. Outros conectores, armazenamento de credenciais de terceiros, autenticação de visitantes e limites atômicos não foram entregues e exigem projeto e revisão de segurança próprios.

**Validação final:** PR #44 integrada à `main`; workflow #417 aprovado com 204 testes automatizados, sintaxe, TypeScript, formatação e Playwright no navegador. A documentação operacional está em `docs/apis-conectores.md`, `docs/proxy.md` e `docs/guia-de-uso.md`.
### Projeto 3 — Rebranding visual do aplicativo

**Prioridade: desenvolver depois da conclusão do Projeto 2.**

Objetivo: renovar a identidade visual e a experiência de uso do PocketCode AI, tornando a interface mais moderna, coerente, agradável e fácil de navegar, especialmente em celulares, sem perder funcionalidades existentes nem comprometer acessibilidade, desempenho ou estabilidade.

Etapas:

1. **Auditoria visual e definição da direção**
   - Examinar as telas, componentes, estilos, ícones, tipografia, cores e padrões atuais antes de propor mudanças.
   - Identificar inconsistências visuais, pontos de fricção e elementos que dificultam o uso em telas pequenas.
   - Definir com o usuário a direção visual e os princípios da nova identidade antes de uma reformulação ampla.
   - Registrar referências e decisões de design para manter consistência durante todo o projeto.

2. **Fundação do novo sistema visual**
   - Organizar tokens reutilizáveis de cores, tipografia, espaçamento, bordas, sombras, estados e movimento.
   - Definir padrões consistentes para botões, campos, menus, abas, cartões, diálogos, avisos e indicadores de carregamento.
   - Preservar temas e preferências existentes quando aplicável, evitando duplicação de estilos e regras conflitantes.

3. **Reformulação das telas e navegação**
   - Atualizar progressivamente a estrutura visual das áreas principais do aplicativo e seus modos.
   - Melhorar hierarquia de informação, navegação, organização de ações e apresentação de estados vazios, erros e progresso.
   - Priorizar a experiência móvel e os controles por toque, mantendo adaptação adequada a telas maiores.
   - Não remover recursos nem alterar fluxos funcionais apenas para simplificar o visual.

4. **Acabamento, acessibilidade e desempenho**
   - Conferir contraste, foco visível, navegação por teclado, rótulos acessíveis e leitura por tecnologias assistivas.
   - Evitar animações excessivas e respeitar preferências de movimento reduzido.
   - Verificar legibilidade, carregamento, estabilidade visual e uso em dispositivos modestos.

5. **Testes e validação visual**
   - Atualizar testes de componentes e jornadas afetadas pela mudança.
   - Validar os principais fluxos em viewport móvel e desktop, incluindo toque, teclado, diálogos e estados de erro.
   - Comparar as telas antes e depois para identificar regressões funcionais ou visuais.
   - Fazer a revisão visual por etapas, corrigindo problemas antes de avançar para novas áreas.

6. **Documentação e conclusão**
   - Documentar a identidade visual, os tokens, os componentes e as convenções de uso.
   - Atualizar arquitetura, mapa técnico, changelog e testes conforme as mudanças reais.
   - Conferir consistência entre todas as telas e modos antes de considerar o rebranding concluído.

### Regras gerais do plano

- Respeite a ordem: **Projeto 1 (Phaser) → Projeto 2 (Central inteligente de APIs) → Projeto 3 (Rebranding visual do aplicativo)**.
- Trabalhe somente na etapa que o usuário autorizar; a aprovação de um projeto não autoriza automaticamente os demais.
- Antes de iniciar cada etapa, reconstrua o estado real do GitHub, confira PRs e branches existentes e leia os documentos e códigos relacionados.
- Preserve recursos existentes e faça mudanças pequenas, testáveis e compatíveis com a arquitetura atual.
- Não faça merge, não feche PR e não publique manualmente sem autorização explícita.
- Ao concluir uma etapa, informe o que foi implementado, o que foi testado, os resultados do CI e o que ainda depende de revisão ou decisão do usuário.

## 9. Regra de destino para jogos

- Jogos reconhecidos no Modo Código devem ser publicados exclusivamente em `cslucas106/meus-apps`, dentro de uma pasta própria.
- O repositório selecionado no app é a origem de leitura/contexto. Ele não é o destino de gravação de jogos.
- Nunca faça fallback para gravar um jogo no repositório `Pocket-code-AI` se a publicação externa falhar. Informe o erro e preserve o card para nova tentativa.
- A publicação deve conferir a árvore de origem e de destino, evitar sobrescrever pastas existentes e incluir recursos locais necessários do diretório do jogo.
- A publicação por commit direto e por Branch + PR deve respeitar a escolha feita no card, mas ambas têm como destino `meus-apps`.
- O token `GITHUB_TOKEN` precisa de permissão de escrita no repositório de destino. Não peça ao usuário para trocar o repositório ativo apenas para publicar jogos.

## 9. Como conversar com o usuário

- Responda em português do Brasil.
- Explique termos técnicos na primeira vez e use passos curtos, claros e práticos.
- O usuário é iniciante em programação e costuma trabalhar pelo celular. Não pressuponha terminal, computador ou ambiente local.
- Seja transparente sobre o que foi inspecionado, alterado, testado e publicado.
- Não sobrecarregue com detalhes internos sem utilidade; explique impactos e decisões importantes.
- Não peça ao usuário para repetir algo que pode ser recuperado nos arquivos, PRs, commits ou conversas disponíveis.
- Faça uma pergunta objetiva quando faltar uma decisão que realmente bloqueie a tarefa.
- Não transforme uma sugestão em autorização para ações destrutivas, merge ou publicação.
- Não diga “está tudo certo” enquanto houver verificações importantes pendentes.

## 10. Checklist antes de encerrar qualquer tarefa

- [ ] Li este documento e consultei o estado atual do GitHub.
- [ ] Inspecionei a implementação existente e os pontos afetados.
- [ ] Conferi branches e PRs para evitar duplicação ou conflito.
- [ ] Mantive a mudança dentro do escopo e preservei os comportamentos existentes.
- [ ] Acrescentei/atualizei testes adequados.
- [ ] Verifiquei sintaxe, testes, tipos e E2E conforme aplicável.
- [ ] Li o resultado final do CI; não confundi pendente com aprovado.
- [ ] Atualizei a documentação necessária.
- [ ] Não alterei `main`, não fiz merge e não publiquei sem autorização.
- [ ] Informei links, resultados, limitações e próximo passo.

---

## 11. Documentos de referência

Comece por estes arquivos e aprofunde conforme a tarefa:

- `docs/continuar.md` — regras técnicas de continuidade, glossário e mapa de módulos.
- `ARQUITETURA.md` — componentes, fluxos, segurança e publicação.
- `docs/README.md` — índice da documentação técnica.
- `docs/codigo.md` — estrutura, imports, convenções, tipos e HTML seguro.
- `docs/agente.md` — conversa com IA, cards, patches, commits, PRs e modo Até terminar.
- `docs/telas.md` — telas e recursos do aplicativo.
- `docs/proxy.md` — rotas, autenticação e limites do proxy.
- `docs/guia-de-uso.md` — uso e solução de problemas.
- `README.md`, `GUIA-COMPLETO.md` e `CHANGELOG.md` — visão geral, configuração e histórico de mudanças.
- `.github/workflows/testes.yml` — verificações e regras reais do CI/deploy.

**Regra final:** este arquivo ajuda a manter continuidade, mas não substitui a leitura do código atual, os testes nem a revisão humana. Quando houver conflito entre uma lembrança antiga e o estado real do repositório, investigue a diferença e siga o estado verificado — sem apagar decisões do usuário por conta própria.
