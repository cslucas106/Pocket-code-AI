# Worker do limite atômico da Central de APIs

O Worker mantém dois Durable Objects com a mesma lógica e armazenamentos independentes:

- LimiteConectores: namespace exclusivo da produção.
- LimiteConectoresPreview: namespace exclusivo dos deployments Preview.

Cada objeto guarda os contadores por projeto e por IP na mesma janela fixa de 1 hora, com incremento atômico. Os limites permanecem em 20 consultas por projeto/hora e 10 por IP/hora. O gateway usa o binding LIMITE_CONECTORES; sem ele, usa o limite por KV (melhor esforço).

## Deploy/migração

Na pasta do-limite, publique o Worker após atualizar o código:

    cd do-limite
    npx wrangler login
    npx wrangler deploy

A migração v2 cria o namespace novo LimiteConectoresPreview. A migração não apaga nem renomeia o namespace atual LimiteConectores; os contadores da produção permanecem intactos.

## Bindings do Cloudflare Pages

Em Workers & Pages → pocket-code-ai → Settings → Bindings, configure:

| Ambiente Pages | Nome do binding | Classe/namespace do Worker |
|---|---|---|
| Production | LIMITE_CONECTORES | pocket-code-limite / LimiteConectores |
| Preview | LIMITE_CONECTORES | pocket-code-limite / LimiteConectoresPreview |

O nome do binding continua igual nos dois ambientes. Só muda o namespace de destino. Isso mantém functions/_proxy/conectores.js sem alterações e separa os contadores.

Depois de salvar os bindings, publique um novo deployment do Pages em cada ambiente para que as Functions recebam a configuração atualizada.

A separação do Durable Object não adiciona segredos, KV CONNECTORS, KV LOCK ou APP_PASSWORD ao Preview. Essas ausências permanecem como estavam e podem limitar funcionalidades do app em testes; não copie segredos de produção para o Preview sem uma avaliação específica.

## Verificação

1. Consulte um conector público em produção e confirme que a chamada continua funcionando.
2. Faça uma consulta equivalente em um Preview.
3. Confirme no painel que Production aponta para LimiteConectores e Preview para LimiteConectoresPreview.
4. Confirme que o uso no Preview não altera os contadores da produção.

Não apague o namespace antigo: ele continua sendo o da produção.

## Custo

O Preview passa a ter armazenamento próprio no Durable Object. A quantidade de chamadas depende do uso dos previews; os limites por projeto/IP continuam os mesmos. Consulte os limites e preços vigentes na documentação oficial da Cloudflare:
https://developers.cloudflare.com/durable-objects/platform/pricing/.
