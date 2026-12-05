# Worker do limite atômico da Central de APIs

Durable Object `LimiteConectores` (um por projeto): guarda o contador do projeto e o
contador de cada IP na mesma janela fixa de 1 hora, com incremento atômico. O gateway
público da Central chama este objeto quando o binding `LIMITE_CONECTORES` existe; sem
ele, o gateway continua usando o limite por KV (melhor esforço), como antes.

## Deploy (uma vez só)

1. Entre na pasta e publique o Worker (cria o namespace do Durable Object):
   ```sh
   cd do-limite
   npx wrangler login
   npx wrangler deploy
   ```
2. No painel do Cloudflare, ligue o objeto ao projeto Pages:
   **Workers & Pages → pocket-code-ai → Settings → Bindings → Add → Durable Object**,
   **Variable name** exatamente `LIMITE_CONECTORES`, **Durable Object namespace**:
   o namespace do Worker `pocket-code-limite` / classe `LimiteConectores`.
   Repita para **Production** e **Preview**.
3. Faça um novo deploy do Pages (ou aguarde o próximo push na `main`).
   Sem o passo 2, o gateway continua no limite por KV — nada quebra.

## Custo (plano gratuito, conferido em 05/12/2026)

Durable Objects no plano Workers Free: 100.000 requisições/dia, 13.000 GB-s/dia,
5 milhões de leituras de linhas SQLite/dia, 100.000 escritas/dia, 5 GB de dados
SQLite no total. Passou de qualquer limite, as operações falham com erro (o gateway
responde 503, falha fechada) até 00:00 UTC. O uso esperado aqui é mínimo: uma
chamada ao objeto por execução pública, e o objeto só guarda um contador por projeto
— muito abaixo das cotas. Fonte: developers.cloudflare.com/durable-objects/platform/pricing/.
