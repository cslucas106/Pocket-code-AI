# PocketCode AI

Agente de código **feito para o navegador do celular**. Você descreve o que quer, a IA escreve os arquivos e o app os envia ao GitHub, por commit direto ou Pull Request. Tudo se configura pelo celular, sem computador.

<p align="center">
  <img src="docs/img/chat.png" width="250" alt="Agente: pedido, resposta com o arquivo e os botões de prévia, mudanças, commit e PR">
  <img src="docs/img/arquivos.png" width="250" alt="Aba Arquivos: lista da branch com um arquivo marcado e o limite de contexto do modelo">
  <img src="docs/img/ajustes.png" width="250" alt="Aba Ajustes: conexão, GitHub, IA ativa e os grupos de configuração">
</p>
<p align="center"><sub>Agente · Arquivos · Ajustes (dados de exemplo; as imagens são geradas por <code>tests/navegador/capturas.mjs</code>)</sub></p>

## Destaques

- **Chat com várias IAs** (Gemini, Groq, OpenRouter e as que você cadastrar: OpenAI, Anthropic, Gemini ou Cohere), com troca automática se uma falhar.
- **Entrega segura de código:** cards de commit ou Pull Request, ver mudanças (diff), prévia antes de enviar e desfazer.
- **Alterações em trechos (patch)** e leitura automática dos arquivos que a IA precisa.
- **Autoverificação** do código gerado e **verificação por GitHub Actions**.
- **Memória do projeto** (`PROJETO.md`), vários chats por repositório e geração de imagens.
- **Segurança:** chaves e token ficam só no Cloudflare; o app é protegido por senha (login com sessão protegida, a senha não fica no aparelho) e limite de tentativas; o proxy só repassa ao GitHub as chamadas que o app usa.

## Como funciona

```
Celular (index.html)  ──►  Cloudflare Pages Functions (/api/*)  ──►  GitHub API
                                                                 └─►  APIs de IA
```

## Instalação rápida

1. Conecte este repositório ao **Cloudflare Pages** (sem framework, sem build, saída `/`).
2. Cadastre como *Secret*: `APP_PASSWORD` (frase longa, 16 caracteres ou mais), `SESSION_SECRET` (texto aleatório de 32 caracteres ou mais), `GITHUB_TOKEN` e pelo menos uma chave de IA (por exemplo `GEMINI_API_KEY`).
3. Faça um novo deploy, abra o app e digite a senha na janela que aparece (ou na aba **Ajustes**).

Passo a passo completo, permissões do token e recursos opcionais: [GUIA-COMPLETO.md](GUIA-COMPLETO.md).

## Documentação

- [GUIA-COMPLETO.md](GUIA-COMPLETO.md): configuração, segurança e limitações conhecidas.
- [CHANGELOG.md](CHANGELOG.md): o que mudou em cada versão (a versão em uso aparece em **Ajustes**).
- [ARQUITETURA.md](ARQUITETURA.md) e a pasta [docs/](docs/README.md): como o código funciona por dentro e como continuar o projeto.

## Licença

[MIT](LICENSE)
