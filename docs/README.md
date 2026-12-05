# Documentação técnica do PocketCode AI

Como o PocketCode funciona por dentro, dividido por assunto. Para instalar e configurar, veja o [README](../README.md) e o [GUIA-COMPLETO](../GUIA-COMPLETO.md); a visão de arquitetura está no [ARQUITETURA.md](../ARQUITETURA.md).

| Arquivo | Leia quando quiser saber… |
|---|---|
| [CHATGPT-LEIAME.md](../CHATGPT-LEIAME.md) | **leitura obrigatória no início de cada sessão do ChatGPT**: continuidade, regras de segurança, fluxo GitHub, testes e plano de evolução |
| [continuar.md](continuar.md) | **por onde começar** a mexer no projeto (pessoa ou IA): regras de trabalho, glossário e o **mapa rápido** de assunto → arquivo |
| [agente.md](agente.md) | como funciona a conversa com a IA: cards, commit e PR, patch, leitura automática, busca, 🔁 Até terminar, autoverificação, limite de contexto |
| [telas.md](telas.md) | Chat livre, gerar imagem, repositórios e branches, aba Arquivos, site (GitHub Pages), IA e modelos, aba Ajustes |
| [motores-jogos.md](motores-jogos.md) | seleção do Phaser, tecnologias alternativas e contrato dos futuros adaptadores de jogos |
| [exemplos-phaser.md](exemplos-phaser.md) | exemplos de pedidos prontos para Chat livre e Modo Código, prévia, testes e publicação de jogos Phaser |
| [codigo.md](codigo.md) | o que há em cada arquivo e pasta, como os módulos se ligam, convenções de nomes, tipos e formatação |
| [design.md](design.md) | a identidade visual: tokens, tipografia, componentes e convenções do Redesign |
| [proxy.md](proxy.md) | as rotas do servidor (`/api/*`), login, sessões e aparelhos conectados |
| [apis-conectores.md](apis-conectores.md) | catálogo, descoberta assistida, aprovação, execução, segurança, limites e exemplos práticos da Central Inteligente de APIs |
| [guia-de-uso.md](guia-de-uso.md) | o uso do app passo a passo, a solução de problemas e como pedir ajuda a uma IA |

## Estado atual da Central de APIs

As cinco partes do Projeto 2 foram concluídas no escopo incremental documentado. O adaptador público disponível é Open-Meteo, somente leitura e sem chave; o Freesound é o segundo adaptador executável, somente privado e com chave no servidor. Outros conectores, armazenamento de credenciais, autenticação de visitantes e limitação atômica exigem implementação e revisão próprias; não são capacidades implícitas desta entrega.

O que mudou em cada versão está no [CHANGELOG](../CHANGELOG.md).
