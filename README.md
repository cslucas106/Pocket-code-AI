# PocketCode AI 

**Um agente de código, chat e estúdio de vídeos que cabem no navegador do celular.**
Você conversa com diferentes IAs, trabalha em repositórios do GitHub, cria imagens e narrações e monta vídeos. No modo Código, as alterações são revisadas e entregues por commit ou Pull Request; no modo Vídeo, você escolhe entre dados públicos conferidos, roteiro livre e roteiro sem conferência. O app é instalável e pode ser usado pelo celular, sem computador.

<sub>Documentação revisada para a versão 1.40.0.</sub>

<p align="center">
  <img src="docs/img/chat.png" width="230" alt="Agente: pedido, resposta com o arquivo e os botões de prévia, mudanças, commit e PR">
  <img src="docs/img/video.png" width="230" alt="Modo Vídeo: a gaveta de opções com as seções recolhidas e as trilhas em cartões">
  <img src="docs/img/ajustes.png" width="230" alt="Aba Ajustes: conexão, GitHub, IA ativa e os grupos de configuração">
</p>
<p align="center"><sub>Agente · Vídeo · Ajustes (dados de exemplo; imagens geradas por <code>tests/navegador/capturas.mjs</code>)</sub></p>

---

## Sumário

- [Visão geral](#visão-geral)
- [Recursos](#recursos)
- [Até terminar](#até-terminar)
- [Arquitetura](#arquitetura)
- [Repositórios do ecossistema](#repositórios-do-ecossistema)
- [Instalação](#instalação)
- [Configuração (segredos do Cloudflare)](#configuração-segredos-do-cloudflare)
- [Segurança](#segurança)
- [Limitações](#limitações)
- [Documentação](#documentação)
- [Desenvolvimento e testes](#desenvolvimento-e-testes)
- [Licença](#licença)

## Visão geral

O PocketCode AI é um aplicativo web instalável (PWA) hospedado no **Cloudflare Pages**. A interface roda no navegador; um **proxy** em Cloudflare Pages Functions guarda todas as chaves (IAs, GitHub, bancos de imagens e sons) e fala com os serviços externos no lugar do navegador. Nada é enviado ao GitHub sem você aprovar.

O app tem seis **modos**, trocados pelo primeiro botão do cabeçalho:

| Modo | Para quê |
|---|---|
| 🧑‍💻 **Código** | Agente de código num repositório do GitHub: lê os arquivos, propõe mudanças e entrega por commit ou Pull Request. |
| 💬 **Chat livre** | Conversa com a IA sem GitHub, com prévia de páginas, jogos e cenas 3D em HTML. |
| 🎬 **Vídeo** | Vídeos curtos com dados públicos conferidos (ou roteiro livre), renderizados de graça no GitHub Actions. |
| 🎨 **Mídia** | Imagens geradas por IA e narrações em MP3, com galeria. |
| 🎞️ **Meus Cinematic** | Vídeos com direção visual elaborada com IA. |
| 🗂️ **Repositórios** | Criar um repositório inteiro a partir de um ZIP do celular, abrir um no Código e apagar os que não usa mais. |

## Recursos

### Agente de código
- **Várias IAs**: Gemini, Groq e OpenRouter embutidos, mais qualquer IA nos formatos OpenAI, Anthropic, Gemini ou Cohere. Troca automática de provedor quando um falha.
- **Entrega revisável**: cards de arquivo com 👁 prévia isolada, 🔍 ver mudanças (diff), commit direto, Pull Request, aceitar (merge) e ↩ desfazer.
- **Alterações em trechos (patch)** com diagnóstico do motivo quando o trecho não encaixa e novas tentativas guiadas.
- **Leitura e busca automáticas**: a IA recebe a lista de arquivos e pede os que precisa, ou busca um texto no código.
- **Central inteligente de APIs (em descoberta)**: identifica necessidades de integração e apresenta propostas comparando opções, autenticação, custos, limites, permissões, riscos e pendências. A proposta não conecta serviços nem concede acesso.
- **🎯 Modo Missão**: a IA planeja em etapas, aguarda aprovação e só então executa numa branch própria, com revisão e Pull Request.
- **🤝 Equipe híbrida de agentes**: a IA sugere especialistas, você ajusta a equipe e Arquiteto, Desenvolvedor, Revisor, Testador e Segurança fazem análises independentes antes da resposta principal.
- **🔁 Até terminar**: a IA trabalha sozinha em rodadas numa branch própria e entrega um Pull Request no fim.
- **Autoverificação:** confere a inicialização da prévia e executa testes funcionais declarativos (ações e resultados esperados) na própria prévia isolada. Falhas podem voltar à IA para correção; o GitHub Actions complementa com sintaxe, tipos e testes de ponta a ponta do PocketCode.
- **Memória do projeto** (`PROJETO.md`), vários chats por repositório, resumo automático de conversa longa, comandos próprios (`/nome`) com favoritos, limpeza de todos os chats, ditado por voz e compartilhar para o app.
- **📚 Skills**: manuais que ensinam a IA a trabalhar do seu jeito, num repositório central (`minhas-skills`) que vale em todos os modos.
- **Site**: GitHub Pages com página inicial dos apps e apps instaláveis (PWA com modo offline).
- **Jogos com Phaser 3.90.0**: motor padrão para pedidos de jogos sem motor especificado, com geração no Chat livre e Modo Código, prévia isolada, autoverificação declarativa e conferência de dependências para publicação no GitHub Pages.
- **Histórico de commits**: no menu da branch, **🕘 Histórico de commits** lista os 40 mais recentes; cada versão pode ser aberta no GitHub, comparada com a branch atual ou restaurada (a restauração cria um novo commit, sem apagar nada).
- **🔍 Inspetor visual da prévia**: toque num elemento da página gerada, ajuste cor, fonte, espaçamento, arredondamento e largura só na prévia, e use **Pedir alteração à IA** para ela aplicar nos arquivos. Nada é enviado ao GitHub automaticamente.
- **🗂️ Modo Repositórios**: lista os seus repositórios (busca por nome, público/privado, linguagem, tamanho, última atualização) com **Abrir no Código**; **cria um repositório inteiro a partir de um ZIP** do celular (até 200 MB, 2.000 arquivos, 50 MB por arquivo; prévia com nome/visibilidade, pasta raiz única removida, `.git`/`node_modules`/arquivos sensíveis fora por padrão, um único commit inicial e progresso com cancelamento) e **apaga repositórios** com confirmação digitada do nome completo. Os repositórios que já existiam quando a função nasceu são **protegidos**: não podem ser excluídos pelo app (só pelo site do GitHub, ou editando a lista no código) — o bloqueio é só do repositório inteiro e não afeta apagar arquivos, pastas, branches, releases ou tags dentro deles. Apagar pelo app exige a permissão **Administration** (leitura e escrita) no token do GitHub.
- **Edição sem IA e anexos**: **editar arquivo na mão**, renomear e apagar arquivos; pelo **＋**, mandar imagem para a IA ver, escolher os arquivos que ela lê, **enviar arquivo do celular para o repositório** e gerar imagem.
- **Conforto no celular**: botão **📐 Tamanho** dos apps (Celular, Tela cheia, Retrato 9:16, Paisagem 16:9 ou Livre), prévia em **⛶ tela cheia**, **🧾 console** do app gerado, busca nas mensagens, **📊 gasto por chat** (tokens aproximados) e tela de **guia de início** no primeiro acesso (reaberta em *Ajustes → Ver guia de início*).
- **Dados e acesso**: backup dos chats com lembrete, **painel de teste das IAs** (tempo, erros e cortes por modelo, só no aparelho), **🔐 aparelhos conectados** (encerrar um ou todos os outros, com o KV `LOCK`) e **uso do Workers AI** do dia em *Ajustes → Avançado*.

### Estúdio de vídeo
- **Com dados públicos**: a IA busca somente em fontes liberadas (IBGE, Banco Central, Banco Mundial, Câmara, Senado, Open-Meteo, Wikipédia…); os números precisam aparecer nas respostas das fontes e na tabela, com origem e data.
- **Roteiro livre**: para curiosidades e histórias; pode usar dados informados pela pessoa e datas verificadas na Wikipédia, com aviso de texto escrito com IA (opcional).
- **Sem conferência**: roteiro livre com números e fatos sem validação de fontes. A estrutura do pedido, os formatos e os limites das cenas continuam sendo verificados. O aviso de conteúdo não conferido aparece por padrão.
- **Cenas prontas**: título, número, barras, linha, ranking, comparação, mapa do Brasil e de municípios, bonequinhos (%), linha do tempo, lista e texto; e, opcionalmente, cenas animadas escritas pela IA com regras de segurança.
- **Imagens**: busca de imagens do **Brave** como motor principal (com botão de Safe Search; se o Brave falhar ou não retornar nada, cai para **Wikimedia Commons**, **Pixabay** e **NASA**), imagens geradas (FLUX) e imagens escolhidas pela própria pessoa na galeria ou câmera do celular.
- **Som**: vozes neurais grátis (Edge TTS), 7 trilhas geradas na hora (sem direito autoral) com controle de volume, efeitos sonoros em 4 estilos e **sons de ambiente do Freesound** (CC0 e CC BY) por cena.
- **Legendas** em 4 estilos, 5 temas visuais (ou escolha da IA), storyboard antes do vídeo, kit para postar (capa, texto e hashtags), créditos automáticos e sons de ambiente por cena.

## Até terminar

Ligue o chip **🔁 Até terminar** acima da caixa de texto e peça a tarefa: a IA trabalha sozinha em rodadas numa branch própria (`ai/tarefa-…`), com a lista de tarefas ao vivo, e no fim entrega um Pull Request — nada entra na sua branch sem você aceitar.

<p align="center">
  <img src="docs/img/ate-chip.png" width="230" alt="Chip Até terminar ligado acima da caixa de texto">
  <img src="docs/img/ate-pr.png" width="230" alt="Card final do modo Até terminar: Pull Request com Ver prévia, Aceitar (merge) e Fechar sem aceitar">
</p>
<p align="center"><sub>O chip ligado · o Pull Request no fim (dados de exemplo; imagens geradas por <code>tests/navegador/capturas.mjs</code>)</sub></p>

O passo a passo completo está no [GUIA-COMPLETO.md](GUIA-COMPLETO.md#o-que-o-app-faz).

## Arquitetura

```mermaid
flowchart LR
  subgraph Celular
    A[PocketCode AI<br/>PWA no navegador]
  end
  subgraph Cloudflare
    P[Proxy /api/*<br/>Pages Functions<br/>guarda os segredos]
  end
  A -- cookie de sessão --> P
  P --> G[GitHub API]
  P --> IA[APIs de IA]
  P --> D[Fontes de dados públicos]
  P --> M[Brave · Wikimedia · Pixabay · NASA · Freesound]
  G --> R1[(meus-apps<br/>seus apps + GitHub Pages)]
  G --> R2[(meus-videos<br/>pedidos + Actions + Releases)]
  G --> R3[(minhas-skills)]
```

- **Front-end** (`index.html`, `css/`, `js/`): JavaScript em módulos, sem build. Chats no IndexedDB, preferências no `localStorage`.
- **Proxy** (`functions/api/[[path]].js` + `functions/_proxy/`): login e sessões, lista fechada de rotas do GitHub, provedores de IA, fontes de dados e mídia.
- **Render de vídeo**: o app grava o pedido aprovado no repositório `meus-videos` e dispara o workflow; o Remotion desenha as cenas, o Python narra e mistura o áudio, e o resultado sai num Release.

Detalhes em [ARQUITETURA.md](ARQUITETURA.md).

## Repositórios do ecossistema

| Repositório | Papel |
|---|---|
| `pocket-code-ai` (este) | O app e o proxy. Cada commit na `main` publica no Cloudflare (depois dos testes). |
| `meus-apps` | Destino dos apps criados pelo agente, com a página inicial publicada pelo GitHub Pages. |
| `meus-videos` | Motor de vídeo (`motor/`) e os pedidos (`videos/`, `audios/`, `imagens/`); os arquivos prontos ficam nos Releases. Precisa ser **público** (Actions grátis). |
| `minhas-skills` | Skills pessoais, uma pasta por área. Pode ser privado. |

## Instalação

1. Faça um fork ou cópia deste repositório e conecte-o ao **Cloudflare Pages** (*Workers & Pages → Create → Pages → Connect to Git*). Framework: nenhum. Build command: vazio. Output directory: `/`.
2. Em **Settings → Variables and Secrets**, cadastre como *Secret* ao menos `APP_PASSWORD`, `SESSION_SECRET`, `GITHUB_TOKEN` e uma chave de IA (ex.: `GEMINI_API_KEY`).
3. Faça um novo deploy (*Deployments → ⋯ → Retry deployment*), abra o endereço `*.pages.dev` no celular, digite a senha e instale pelo menu do navegador (*Instalar app*).

O passo a passo completo, as permissões do token e os recursos opcionais estão no [GUIA-COMPLETO.md](GUIA-COMPLETO.md). Para aprender a usar o app e resolver problemas, veja o [Guia de uso](docs/guia-de-uso.md).

## Configuração (segredos do Cloudflare)

| Nome | Obrigatório | Para quê |
|---|---|---|
| `APP_PASSWORD` | sim | Senha do app (frase longa, 16+ caracteres). |
| `SESSION_SECRET` | recomendado | 32+ caracteres aleatórios que assinam o cookie de sessão. |
| `GITHUB_TOKEN` | sim | Token *fine-grained* com Contents, Pull requests, Pages, Actions e Workflows. |
| `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY` | ao menos uma IA | Provedores embutidos. |
| `CUSTOM_<NOME>_KEY` | opcional | Chave de uma IA cadastrada em *Ajustes → ➕ Adicionar outra IA*. |
| `BRAVE_API_KEY` | opcional | Busca de imagens do Brave, motor principal (modo Vídeo). |
| `PIXABAY_API_KEY` | opcional | Busca de fotos no Pixabay, fallback (modo Vídeo). |
| `FREESOUND_API_KEY` | opcional | Sons de ambiente (modo Vídeo). |
| `CUSTOM_HOSTS`, `DADOS_HOSTS`, `VIDEOS_REPO` | se precisar | Domínios extras de IA, fontes de dados extras e outro repositório de vídeos (tipo *Texto*). |
| KV `LOCK`, KV `CONNECTORS`, Workers AI `AI` | recomendado | *Bindings*: `LOCK` = limite de tentativas de senha e aparelhos conectados; `CONNECTORS` (namespace separado) = aprovações da Central de APIs (sem ele a Central responde 503); `AI` = geração de imagens. |
| `CF_ACCOUNT_ID`, `CF_ANALYTICS_TOKEN` | opcional | Mostram em *Ajustes → Avançado* quantos neurons do Workers AI você gastou hoje. O token precisa da permissão *Account Analytics: Read* (não serve o token do Pages nem o da IA). |

Depois de criar ou trocar um segredo, faça **Retry deployment**: o valor novo só vale numa publicação nova.

## Segurança

- **Chaves fora do aparelho**: tokens e chaves ficam só no Cloudflare; o navegador nunca os vê.
- **Login por sessão**: a senha é enviada uma vez; o servidor devolve um cookie `HttpOnly`, `Secure`, `SameSite=Strict`, assinado com HMAC. Com o KV `LOCK`, há limite progressivo de tentativas e lista de aparelhos conectados com encerramento remoto.
- **Proxy restritivo**: só as rotas do GitHub que o app usa (sem `force`, sem apagar a branch principal; apagar repositório só com confirmação digitada, só do dono do token e nunca os protegidos); as chaves de IA só vão para domínios liberados; fontes de dados e mídia por listas fechadas de domínios (proteção contra SSRF).
- **Content-Security-Policy** estrita na página principal; os apps gerados rodam num quadro isolado (`sandbox`).
- **Revisão humana**: nada é publicado sem aprovação; mudanças em arquivos sensíveis (workflows, `package.json`, `functions/`, segredos) recebem aviso, inclusive na confirmação do merge.

Detalhes e ameaças consideradas: [GUIA-COMPLETO.md → Segurança](GUIA-COMPLETO.md#segurança).

## Limitações

- Depende das cotas gratuitas de cada provedor; quando acabam, a IA responde com erro de cota até o dia virar ou até você trocar de modelo.
- Os testes funcionais dependem de a IA fornecer um contrato válido e de seletores CSS que identifiquem os controles. Eles cobrem somente os cenários declarados; não provam que todos os fluxos funcionam, não avaliam se o visual corresponde ao pedido e não substituem testes manuais ou testes específicos mais completos. Sem contrato, o app informa que o comportamento não foi verificado.
- O render de vídeo leva de 3 a 6 minutos no GitHub Actions e exige o repositório `meus-videos` público.
- **Jogos vão sempre para o `meus-apps`**: de propósito, jogos reconhecidos pelo app (Phaser, ou Canvas 2D/Three.js com código de jogo) nunca são gravados no repositório selecionado, para que um jogo não caia por acidente no repositório do próprio PocketCode. O destino é fixo em `REPO_JOGOS` (`js/projetos-destino.js`, hoje `cslucas106/meus-apps`). Quem fizer fork deve trocar essa constante pelo próprio `dono/meus-apps`; senão o envio falha por falta de acesso.
- Imagens geradas, chats e preferências ficam no navegador: limpar os dados do site apaga tudo que não estiver no backup.

Lista completa: [GUIA-COMPLETO.md → Limitações conhecidas](GUIA-COMPLETO.md#limitações-conhecidas).

## Documentação

| Documento | Conteúdo |
|---|---|
| [CHATGPT-LEIAME.md](CHATGPT-LEIAME.md) | **Leitura obrigatória para sessões do ChatGPT**: regras de continuidade, proteção do que já funciona, GitHub, testes e etapas do projeto. |
| [Guia de uso](docs/guia-de-uso.md) | Passo a passo de cada parte do app, solução de problemas e como pedir ajuda a outra IA. |
| [GUIA-COMPLETO.md](GUIA-COMPLETO.md) | Instalação detalhada, permissões, segurança e limitações. |
| [ARQUITETURA.md](ARQUITETURA.md) | Componentes, fluxos, módulos e decisões de projeto. |
| [Exemplos Phaser](docs/exemplos-phaser.md) | Pedidos prontos e checklist para criar, testar e publicar jogos. |
| [docs/](docs/README.md) | Documentação técnica por assunto e o guia para quem for continuar o projeto. |
| [CHANGELOG.md](CHANGELOG.md) | O que mudou em cada versão (a versão em uso aparece em *Ajustes*). |

## Desenvolvimento e testes

O projeto não tem etapa de build. A cada commit, o GitHub Actions (`.github/workflows/testes.yml`) roda:

1. `node --check` em todo JavaScript;
2. os testes unitários (`node --experimental-vm-modules --test`, Node 22);
3. a checagem de tipos (`tsc -p jsconfig.json`, sobre o JavaScript com JSDoc e `tipos/app.d.ts`);
4. os testes de ponta a ponta num Chrome com tela de celular (`tests/navegador/`, Playwright), com o proxy de verdade e GitHub/IA simulados;
5. o deploy no Cloudflare, **só se tudo passar**.

Regras de continuidade do ChatGPT: [CHATGPT-LEIAME.md](CHATGPT-LEIAME.md). Regras técnicas, glossário e mapa do código: [docs/continuar.md](docs/continuar.md).

## Licença

[MIT](LICENSE)
