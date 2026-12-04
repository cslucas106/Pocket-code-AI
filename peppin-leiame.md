# Redesign visual do PocketCode AI

> Documento de planejamento para a IA ou pessoa que assumir a reformulação visual do aplicativo.
>
> Leia primeiro `CHATGPT-LEIAME.md`, depois este arquivo e, em seguida, os documentos técnicos e o código das telas que serão trabalhadas.

## Objetivo

Renovar a identidade visual e a experiência de uso do PocketCode AI para que o aplicativo pareça mais moderno, consistente, bem acabado e fácil de navegar. A experiência móvel deve continuar sendo prioridade, sem perder funcionalidades, segurança, acessibilidade ou desempenho.

Este trabalho é chamado simplesmente de **Redesign**. Ele não deve receber um número de projeto. As etapas abaixo são numeradas para facilitar o acompanhamento.

## Resultado esperado

- Uma identidade visual reconhecível e consistente em todo o aplicativo.
- Hierarquia visual clara: a pessoa deve entender rapidamente onde está, o que pode fazer e qual é a ação principal.
- Interface agradável e funcional em celulares, sem deixar a experiência desktop de lado.
- Componentes reutilizáveis em vez de estilos improvisados em cada tela.
- Estados de carregamento, sucesso, erro, vazio, seleção e desativação com aparência coerente.
- A aparência nova deve respeitar a estrutura e os fluxos existentes, sem remover ferramentas ou simplificar recursos por acidente.

## Etapas

### 1. Auditoria visual e entendimento do aplicativo

1. Leia `CHATGPT-LEIAME.md`, este documento, `README.md`, `GUIA-COMPLETO.md`, `ARQUITETURA.md` e os documentos técnicos relevantes.
2. Inspecione o aplicativo atual em execução e percorra seus principais modos: Código, Chat livre, Vídeo e Mídia.
3. Mapeie telas, menus, abas, painéis, diálogos, cartões, campos, botões, indicadores, prévia e estados de erro.
4. Leia os arquivos de CSS e identifique estilos globais, variáveis, padrões repetidos, exceções e possíveis conflitos.
5. Registre problemas de hierarquia, densidade, alinhamento, legibilidade, consistência, navegação e uso por toque.
6. Diferencie problemas puramente visuais de problemas funcionais. Não altere lógica de negócio nesta etapa.
7. Apresente um diagnóstico curto com evidências do código e da interface, além de uma proposta de direção visual.

**Entrega da etapa:** inventário das áreas, problemas encontrados, riscos e proposta visual inicial. Não comece uma substituição ampla de estilos antes de compreender o conjunto.

### 2. Definição da identidade visual

1. Proponha uma direção visual coerente com a finalidade do PocketCode AI: ferramenta criativa e técnica, mas acessível a iniciantes.
2. Defina paleta principal, cores de apoio, cores semânticas, fundos, superfícies, bordas e estados interativos.
3. Defina tipografia, escala de tamanhos, pesos, alturas de linha e regras de legibilidade.
4. Defina espaçamentos, raios, sombras, elevação, ícones e linguagem de ilustração, se aplicável.
5. Defina comportamento de temas claro/escuro e respeito às preferências já existentes.
6. Mostre exemplos de aplicação em algumas telas representativas antes de espalhar o padrão pelo app.
7. Registre decisões para que toda a interface siga a mesma linguagem.

**Entrega da etapa:** guia visual conciso, tokens propostos e exemplos de componentes/telas. Mudanças amplas devem seguir uma direção validada pelo responsável pelo aplicativo.

### 3. Construção do sistema de componentes

1. Organize tokens reutilizáveis de cor, tipografia, espaçamento, bordas, sombras, camadas e movimento.
2. Padronize botões primários, secundários, discretos, destrutivos e seus estados.
3. Padronize campos, seletores, menus, abas, cartões, etiquetas, diálogos, notificações e indicadores de progresso.
4. Defina padrões para listas, áreas de código, prévias, painéis laterais e barras de ferramentas.
5. Evite criar múltiplos componentes que resolvam o mesmo problema visual.
6. Preserve nomes, seletores, eventos e contratos funcionais existentes sempre que possível.
7. Documente o uso dos componentes e mantenha CSS organizado, sem regras duplicadas ou sobrescritas desnecessárias.

**Entrega da etapa:** fundação visual reutilizável e componentes básicos consistentes, sem regressões nos fluxos atuais.

### 4. Redesign progressivo das telas

1. Comece pela estrutura global: cabeçalho, navegação, áreas principais, menus e organização do espaço.
2. Redesenhe as telas em grupos coerentes, evitando mudar tudo de uma vez.
3. Dê atenção especial ao Modo Código e ao Chat livre, incluindo chat, anexos, cartões de entrega, editor, diff e prévia.
4. Redesenhe também os fluxos de Vídeo, Mídia, Ajustes, provedores, repositórios e autenticação.
5. Melhore a apresentação de estados vazios, carregamentos, erros, avisos, confirmações e resultados.
6. Mantenha as ações importantes fáceis de encontrar e evite esconder ferramentas em excesso de menus.
7. Preserve todos os recursos, permissões, fluxos e comportamentos. Uma mudança estética não autoriza remover nem alterar funcionalidades.
8. Faça a adaptação responsiva de forma deliberada: celular primeiro, depois tablet e desktop.
9. Valide cada grupo de telas antes de avançar para o seguinte.

**Entrega da etapa:** telas reformuladas progressivamente, com navegação e comportamento preservados.

### 5. Acessibilidade, responsividade e acabamento

1. Verifique contraste de texto, ícones, bordas e estados de foco.
2. Garanta nomes acessíveis para botões, campos e controles, inclusive quando exibirem apenas ícones.
3. Confira navegação por teclado, ordem de foco, foco visível e funcionamento de diálogos.
4. Preserve áreas de toque confortáveis e evite controles pequenos ou muito próximos.
5. Respeite preferências de movimento reduzido e evite animações decorativas excessivas.
6. Confira quebra de texto, rolagem, teclado virtual, orientação e larguras estreitas.
7. Verifique legibilidade e estabilidade visual em dispositivos modestos.
8. Não use cor como único meio de comunicar erro, sucesso ou estado.

**Entrega da etapa:** interface consistente, acessível e confortável nos tamanhos de tela suportados.

### 6. Testes e validação visual

1. Atualize os testes existentes para cobrir componentes e jornadas afetadas.
2. Execute os testes automatizados e os testes de navegador definidos no workflow atual.
3. Valide os fluxos principais em viewport móvel e desktop.
4. Confira Código, Chat livre, Vídeo, Mídia, Ajustes, login, diálogos, prévia e publicação de projetos.
5. Compare antes e depois para encontrar regressões visuais e funcionais.
6. Teste estados de erro, carregamento, vazio, cancelamento e sucesso.
7. Não enfraqueça nem remova testes para fazer a validação passar.
8. Corrija os problemas encontrados antes de considerar a etapa concluída.

**Entrega da etapa:** resultados verificáveis de testes e revisão visual, com pendências registradas.

### 7. Documentação e conclusão

1. Documente a identidade visual, tokens, componentes e convenções em um documento técnico apropriado dentro de `docs/`.
2. Atualize `ARQUITETURA.md`, `docs/README.md`, `README.md` ou `GUIA-COMPLETO.md` quando a estrutura ou a experiência documentada mudar.
3. Atualize `CHANGELOG.md` com as mudanças realmente entregues.
4. Confira se todos os modos e telas seguem a mesma linguagem visual.
5. Verifique o estado final das branches, Pull Requests, CI e publicação.
6. Apresente um resumo do que mudou, arquivos afetados, testes executados, limitações e eventuais pendências.

**Critério de conclusão:** o redesign só estará concluído quando a identidade estiver aplicada de forma consistente, os principais fluxos continuarem funcionando, os testes relevantes passarem e a versão publicada tiver sido confirmada.

## Regras de execução

- Este documento define o escopo do redesign, mas não autoriza automaticamente uma reformulação total em uma única entrega.
- Comece pela auditoria. Não invente preferências visuais que o responsável ainda não escolheu; apresente propostas concretas e exemplos para orientar a decisão.
- Faça mudanças pequenas, agrupadas por tela ou componente, para facilitar revisão e reversão.
- Não misture redesign com refatorações funcionais não relacionadas.
- Não introduza bibliotecas de interface, fontes externas, imagens remotas ou serviços pagos sem avaliar necessidade, privacidade, desempenho e impacto.
- Preserve os temas, preferências e dados existentes.
- Siga todas as regras de segurança, testes, GitHub e documentação do `CHATGPT-LEIAME.md`.
- Não considere um commit como publicação. Confirme o workflow da `main` e o deploy.

## Contexto histórico

Os trabalhos anteriores de integração Phaser e Central inteligente de APIs foram concluídos. O redesign é a próxima frente planejada, independente daqueles projetos. Não reabra nem refaça os trabalhos anteriores, a menos que seja identificado um problema concreto que impeça o redesign.
