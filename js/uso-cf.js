/* Uso do Workers AI da Cloudflare (aba Ajustes → Avançado): neurons gastos hoje, lidos de GET /api/uso.
   O dia da cota é o dia UTC (00:00 UTC = 21:00 em Brasília). Precisa dos segredos CF_ACCOUNT_ID e CF_ANALYTICS_TOKEN no Cloudflare. */
import { cabecalhosApp, ganchos, html, juntaHtml } from './base.js';

/** @type {null | {neurons?: number, chamadas?: number, limite?: number, modelos?: {modelo: string, neurons: number, chamadas: number}[], em?: string, erro?: string}} */
let uso = null,
  usoCarregando = false;
async function carregaUso() {
  if (usoCarregando) return;
  usoCarregando = true;
  try {
    const r = await fetch('/api/uso', { headers: cabecalhosApp() });
    const j = await r.json();
    uso = r.ok ? j : { erro: j.error || 'Erro ' + r.status };
  } catch {
    uso = { erro: 'Sem conexão com o servidor.' };
  }
  usoCarregando = false;
  ganchos.desenhaAjustes();
}
function recarregaUso() {
  uso = null;
  ganchos.desenhaAjustes();
}
/** "11:30" no relógio do aparelho */
const horaDe = iso =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
/** miolo da seção "Uso da Cloudflare" (temUso = o Cloudflare tem os dois segredos) */
function usoHtml(temUso) {
  if (!temUso)
    return juntaHtml(
      html`<div class="hint">Para ver quantos neurons você gastou hoje, crie no Cloudflare dois segredos: `,
      html`<code>CF_ACCOUNT_ID</code> (o ID da conta) e <code>CF_ANALYTICS_TOKEN</code> (um token com a permissão `,
      html`<b>Account Analytics: Read</b>) e faça novo deploy. O token da IA não serve: ele só tem Workers AI.</div>`
    );
  if (!uso) {
    carregaUso();
    return html`<div class="hint">Carregando…</div>`;
  }
  if (uso.erro)
    return juntaHtml(
      html`<div class="hint" style="color:var(--danger)">${uso.erro}</div>`,
      botoes()
    );
  const gasto = Number(uso.neurons) || 0,
    lim = uso.limite || 10000,
    pct = Math.min(100, Math.round((gasto / lim) * 100));
  const cor = pct >= 90 ? 'var(--danger)' : pct >= 70 ? 'var(--warning)' : 'var(--brand)';
  const linhas = (Array.isArray(uso.modelos) ? uso.modelos : [])
    .filter(m => m && typeof m === 'object')
    .map(
      m =>
        html`<div class="aj-row"><span class="aj-tt"><b>${m.modelo || '?'}</b><small>${m.chamadas || 0} chamada(s)</small></span><span>${(Number(m.neurons) || 0).toLocaleString('pt-BR')}</span></div>`
    );
  return juntaHtml(
    html`<div class="aj-row"><span class="aj-tt"><b>${gasto.toLocaleString('pt-BR')} de ${lim.toLocaleString('pt-BR')} neurons (${pct}%)</b>`,
    html`<small>${uso.chamadas || 0} chamada(s) hoje · atualizado às ${uso.em ? horaDe(uso.em) : '?'}</small></span></div>`,
    html`<div style="height:8px;border-radius:var(--raio-full);background:var(--surface-2);overflow:hidden;margin:8px 0"><div style="height:100%;width:${pct}%;background:${cor}"></div></div>`,
    linhas.length
      ? juntaHtml(...linhas)
      : html`<div class="hint">Nenhuma chamada hoje (UTC).</div>`,
    botoes(),
    html`<div class="hint">A cota zera às 00:00 UTC (21:00 em Brasília). O número pode atrasar alguns minutos. Quem passa do limite no plano grátis recebe o erro 4006.</div>`
  );
}
const botoes = () =>
  html`<div class="aj-bts"><button class="btn gh2" data-a="usorel">↻ Atualizar</button></div>`;
export { carregaUso, recarregaUso, usoHtml };
