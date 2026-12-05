# CHATGPT-LEIAME.md — Guia geral do PocketCode AI

> **Leia este arquivo no início de qualquer sessão de trabalho neste repositório.**
>
> Este documento apresenta o aplicativo, sua arquitetura em linhas gerais e as regras permanentes para qualquer IA ou pessoa que vá analisá-lo ou modificá-lo. Ele não substitui a inspeção do código nem a documentação técnica específica.

## 1. Identificação e objetivo

- **Aplicativo:** PocketCode AI
- **Repositório:** `cslucas106/Pocket-code-AI`
- **Branch principal:** `main`
- **Idioma de comunicação:** português do Brasil.
- **Público:** pessoas que podem estar começando a programar e usando o aplicativo pelo celular.
- **Objetivo:** oferecer um ambiente móvel para conversar com provedores de IA, trabalhar com projetos e repositórios, gerar e pré-visualizar experiências, além de organizar fluxos de vídeo e mídia.

Explique termos técnicos quando aparecerem pela primeira vez. Prefira orientações claras e executáveis pelo navegador do celular. Não pressuponha que a pessoa tenha computador, terminal ou experiência avançada com Git.

## 2. Como se informar antes de trabalhar

O conteúdo do GitHub é a fonte de verdade. Não confie apenas na memória de conversas, em resumos antigos ou neste documento.

Antes de qualquer análise ou alteração:

1. Leia este arquivo por inteiro.
2. Consulte a branch principal, o último commit, branches de trabalho, Pull Requests abertos e o estado atual do GitHub Actions.
3. Leia `README.md`, `GUIA-COMPLETO.md`, `ARQUITETURA.md` e `docs/continuar.md`.
4. Consulte o índice em `docs/README.md` e leia os documentos específicos do recurso que será estudado.
5. Inspecione os arquivos reais, seus importadores, consumidores, rotas, dados, telas e testes. Os mapas de arquivos são atalhos, não substitutos da leitura do código.
6. Procure implementações parciais e alterações em andamento para não duplicar ou sobrescrever trabalho.
7. Identifique os comportamentos que podem ser afetados e como serão testados.
8. Só então apresente um plano curto e execute o trabalho autorizado.

Se não conseguir consultar o repositório ou os arquivos necessários, não invente o estado do projeto nem faça alterações às cegas. Informe exatamente o que não conseguiu verificar.

## 3. Visão geral do aplicativo

O PocketCode AI é um aplicativo web/PWA hospedado no Cloudflare Pages e projetado com prioridade para telas móveis.

Seus espaços funcionais incluem:

- **Modo Código:** trabalhar com repositórios GitHub, arquivos, chats, alterações de código, prévias, commits e Pull Requests.
- **Chat livre:** conversar sem depender de um repositório selecionado e criar páginas, experiências e jogos em uma prévia isolada.
- **Vídeo:** organizar e produzir projetos de vídeo com o fluxo e os serviços externos existentes.
- **Mídia:** recursos de geração e organização de imagens, narrações e galeria.

Há também recursos transversais, como provedores de IA configuráveis, streaming, recuperação por provedores alternativos, múltiplos chats, memória de projeto por `PROJETO.md`, busca e leitura de arquivos, prévia isolada, autoverificação, histórico, backup, skills, autenticação e integrações.

Esta lista é introdutória, não uma garantia de que cada detalhe esteja implementado exatamente como descrito. Confirme o comportamento no código antes de depender dele ou alterá-lo.

## 4. Arquitetura técnica resumida

- **Interface:** `index.html`, estilos em `css/` e módulos JavaScript ES em `js/`.
- **Backend/proxy:** Cloudflare Functions em `functions/api/[[path]].js` e módulos em `functions/_proxy/`.
- **Hospedagem:** Cloudflare Pages.
- **Persistência local:** IndexedDB e localStorage no navegador, conforme o tipo de dado.
- **Integração com GitHub:** realizada pelo proxy e pelos fluxos do aplicativo.
- **Testes:** testes automatizados em `tests/`, testes de navegador em `tests/navegador/` e workflow em `.github/workflows/testes.yml`.
- **Documentação:** `README.md`, `GUIA-COMPLETO.md`, `ARQUITETURA.md` e a pasta `docs/`.

O repositório não ter um processo convencional de build ou um `package.json` pode ser intencional. Não introduza build, dependências ou serviços novos sem demonstrar necessidade e avaliar o impacto.

## 5. Regras permanentes de preservação e segurança

1. Não reescreva do zero módulos ou fluxos existentes.
2. Faça mudanças localizadas, compatíveis com os padrões atuais e proporcionais ao objetivo.
3. Antes de alterar funções compartilhadas, contratos de dados ou rotas, descubra todos os usos e efeitos colaterais.
4. Não remova funcionalidades, opções, compatibilidade ou testes para simplificar uma implementação.
5. Não exponha chaves de API, tokens, senhas ou outros segredos no navegador, em arquivos públicos, logs, testes ou documentação.
6. Não contorne autenticação, sessões, listas permitidas, políticas de segurança ou isolamento da prévia.
7. Não introduza permissões, domínios, rotas, variáveis, bindings ou serviços externos sem necessidade demonstrada.
8. Não use operações Git destrutivas, force-push ou reescrita de histórico.
9. Ações que alterem ou apaguem dados devem ter confirmação clara, aviso proporcional e tratamento de cancelamento.
10. Não use `confirm()`, `prompt()` ou `alert()`. Utilize os diálogos assíncronos já existentes em `js/dialogos.js`.
11. Monte HTML com os utilitários seguros existentes, como a tag `html` e `juntaHtml`. Nunca injete conteúdo de IA, GitHub, usuário ou erros como HTML bruto.
12. Preserve acessibilidade: nomes acessíveis em botões e campos, foco visível, controles semânticos, contraste e suporte a teclado e toque.
13. Preserve a experiência em telas estreitas e dispositivos modestos.
14. Não misture correções não relacionadas à tarefa sem registrar o motivo e o impacto.
15. Nunca declare algo concluído apenas porque o código foi escrito. Diferencie implementação, testes, integração na `main` e publicação.

## 6. Cuidados específicos com a estrutura do front-end

- Os módulos de `js/` são carregados na ordem definida em `index.html`; `js/iniciar.js` deve permanecer por último.
- O estado compartilhado e utilitários centrais ficam em `js/base.js`. Respeite os pontos de integração existentes e evite ciclos de importação.
- Não introduza scripts inline ou manipuladores inline no HTML principal.
- Não coloque aplicações geradas na mesma origem ou no mesmo contexto de confiança do PocketCode. Preserve a prévia isolada.
- Antes de alterar estilos globais, avalie o impacto em todas as telas e estados, inclusive diálogos, menus, prévia e áreas de edição.

## 7. Testes e critérios de qualidade

Use a infraestrutura já existente. Consulte `.github/workflows/testes.yml` para conhecer os comandos e a sequência atuais.

Para cada alteração:

1. Acrescente ou ajuste testes no nível adequado: unidade, integração ou navegador.
2. Cubra sucesso, erro, cancelamento, estados vazios e limites relevantes.
3. Verifique também os fluxos existentes que compartilham os mesmos módulos.
4. Aguarde todos os jobs do GitHub Actions terminarem.
5. Investigue falhas reais; nunca apague, enfraqueça ou pule testes apenas para obter um resultado verde.
6. Faça validação visual em viewport móvel e desktop quando houver alteração de interface.
7. Informe o que foi testado, o que passou, o que falhou e o que não foi possível verificar.

## 8. Documentação e histórico

Quando a alteração for relevante:

- atualize o documento técnico do assunto em `docs/`;
- atualize `ARQUITETURA.md` ou `docs/continuar.md` se arquitetura, estrutura ou estado do trabalho mudar;
- atualize `CHANGELOG.md`;
- atualize `README.md` ou `GUIA-COMPLETO.md` se mudar a experiência, instalação, configuração, segurança ou limitações;
- atualize a versão visível do aplicativo somente quando a mudança justificar uma nova versão, seguindo as convenções existentes.

Documentação deve refletir o que realmente está no código e publicado. Não marque como concluído algo que ainda esteja apenas em uma branch ou PR.

## 9. GitHub, revisão e publicação

- Verifique sempre a branch padrão e o estado atual antes de escrever.
- Prefira uma branch específica por tarefa e commits pequenos, com mensagens claras.
- Confira se já existe PR ou branch para o mesmo objetivo.
- Não sobrescreva alterações de outras pessoas nem descarte trabalho para resolver conflitos.
- Abra PR com escopo, arquivos, riscos e testes quando o fluxo de revisão for aplicável.
- Faça merge ou publicação somente quando houver autorização explícita do responsável pelo repositório.
- Um commit em uma branch de trabalho não significa que a produção foi atualizada.
- Considere publicado somente depois de confirmar o workflow da branch principal e o resultado do deploy.

## 10. Situação dos trabalhos anteriores e próximo documento

Os dois projetos de desenvolvimento anteriores foram concluídos:

- **Integração Phaser:** concluída. Para jogos, o Phaser é o motor padrão quando nenhum motor é especificado; respeite outro motor apenas quando houver suporte real. Jogos do Modo Código têm como destino o repositório `cslucas106/meus-apps`, em pastas próprias, e não o repositório principal do PocketCode.
- **Central inteligente de APIs:** concluída no escopo incremental documentado em `docs/apis-conectores.md`. Os adaptadores executáveis disponíveis são Open-Meteo (`previsao`) e Wikipédia (`resumo`), sem chave e somente leitura, e Freesound (`buscar`), somente privado e com chave no servidor. A IA pode analisar e recomendar APIs, mas não conecta serviços nem concede permissões sem confirmação humana. Consulte a documentação para conhecer limites e recursos ainda não implementados.
- **Projeto 2 — Central inteligente de APIs:** concluído em 5 partes (detalhes em `docs/apis-conectores.md`): 1. **Contrato — concluída**, 2. **Descoberta assistida — concluída**, 3. **Integração e execução — concluída**, 4. **Testes e validação — concluída**, 5. **Documentação e acabamento — concluída**.

O próximo trabalho planejado é o **redesign visual do aplicativo**, descrito separadamente em `peppin-leiame.md`. Leia esse documento quando a tarefa envolver a reformulação visual. Ele é um plano de trabalho, não autorização automática para alterar todas as telas.

---

**Regra final:** preserve o que funciona, confira o estado real, explique decisões importantes, teste os fluxos afetados e seja transparente sobre o que foi ou não concluído.
