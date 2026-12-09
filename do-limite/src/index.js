/* Durable Object do limite público da Central de APIs — um objeto por projeto.
   Um só objeto guarda o contador do projeto e o contador de cada IP na mesma janela
   fixa de 1 hora, por isso a verificação das duas cotas e o incremento são uma única
   operação atômica: o objeto executa um pedido por vez, sem a condição de corrida do
   KV (ler os dois contadores, gravar depois). Sem SQL: o armazenamento chave-valor do
   objeto já é transacional por pedido.
   Não importa nada de 'cloudflare:workers': a classe clássica funciona no Workers e
   pode ser testada em Node com um ctx.storage falso.
   Deploy à parte, uma vez só (veja do-limite/README.md): este arquivo NÃO é uma rota
   de Pages Functions e não entra no bundle de functions/. */
const JANELA_MS = 3600_000;
const LIMITE_PROJETO_HORA = 20;
const LIMITE_IP_HORA = 10;
const HASH_OK = /^[0-9a-f]{24}$/;

export class LimiteConectores {
  constructor(ctx) { this.ctx = ctx; }
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== 'POST' || url.pathname !== '/consumir')
      return Response.json({ error: 'rota desconhecida' }, { status: 404 });
    let corpo;
    try { corpo = await request.json(); }
    catch { return Response.json({ error: 'corpo inválido' }, { status: 400 }); }
    const ipHash = typeof corpo?.ipHash === 'string' ? corpo.ipHash : '';
    if (!HASH_OK.test(ipHash)) return Response.json({ error: 'ipHash inválido' }, { status: 400 });
    const agora = Date.now();
    let janela = await this.ctx.storage.get('janela');
    if (!janela || typeof janela.inicio !== 'number' ||
        typeof janela.totalProjeto !== 'number' || typeof janela.porIp !== 'object' ||
        agora - janela.inicio >= JANELA_MS)
      janela = { inicio: agora, totalProjeto: 0, porIp: {} };
    const totalIp = janela.porIp[ipHash] || 0;
    const permitido = janela.totalProjeto < LIMITE_PROJETO_HORA && totalIp < LIMITE_IP_HORA;
    if (permitido) {
      janela.totalProjeto += 1;
      janela.porIp[ipHash] = totalIp + 1;
      await this.ctx.storage.put('janela', janela);
    }
    return Response.json({
      permitido, totalProjeto: janela.totalProjeto,
      totalIp: janela.porIp[ipHash] || 0, reiniciaEm: janela.inicio + JANELA_MS
    });
  }
}

/* Classe separada para Preview: mesma regra, namespace e armazenamento independentes. */
export class LimiteConectoresPreview extends LimiteConectores {}

export default {
  async fetch() {
    return new Response('pocket-code-limite: Durable Object do limite público da Central de APIs', {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
};
