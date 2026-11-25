/* /api/uso: quanto do Workers AI você já gastou hoje (em neurons), lido da API de análises da Cloudflare (GraphQL).
   Precisa de dois segredos no Cloudflare: CF_ACCOUNT_ID (o ID da conta) e CF_ANALYTICS_TOKEN (token com a permissão
   "Account Analytics: Read"; o token da IA, que só tem Workers AI, não consegue ler isto). Só leitura; não gasta neurons.
   Usado pelo roteador functions/api/[[path]].js. */
import { J } from './resposta.js';

const LIMITE_GRATIS = 10000,
  TEMPO = 15000;

/** O dia da cota é o dia UTC: de 00:00 UTC até agora */
const inicioDoDia = (agora = new Date()) => agora.toISOString().slice(0, 10) + 'T00:00:00Z';

const CONSULTA = `query($conta: String!, $ini: Time!, $fim: Time!) {
  viewer { accounts(filter: { accountTag: $conta }) {
    aiInferenceAdaptiveGroups(limit: 100, filter: { datetime_geq: $ini, datetime_leq: $fim }) {
      count
      dimensions { modelId }
      sum { totalNeurons totalInputTokens totalOutputTokens }
    }
  } }
}`;

/** Resposta do GraphQL → {neurons, chamadas, modelos:[{modelo, neurons, chamadas}]} (modelos do maior para o menor gasto) */
function resumoDoUso(j) {
  const grupos = j?.data?.viewer?.accounts?.[0]?.aiInferenceAdaptiveGroups || [];
  const modelos = grupos
    .map(g => ({
      modelo: String(g?.dimensions?.modelId || '?'),
      neurons: Math.round((Number(g?.sum?.totalNeurons) || 0) * 10) / 10,
      chamadas: Number(g?.count) || 0
    }))
    .sort((a, b) => b.neurons - a.neurons);
  return {
    neurons: Math.round(modelos.reduce((t, m) => t + m.neurons, 0) * 10) / 10,
    chamadas: modelos.reduce((t, m) => t + m.chamadas, 0),
    modelos
  };
}

async function rotaUso(request, env) {
  if (request.method !== 'GET') return J({ error: 'Use GET.' }, 405);
  const conta = String(env.CF_ACCOUNT_ID || '').trim(),
    token = String(env.CF_ANALYTICS_TOKEN || '').trim();
  if (!/^[0-9a-f]{32}$/i.test(conta) || !token)
    return J(
      {
        error:
          'Faltam os segredos CF_ACCOUNT_ID (32 letras/números) e CF_ANALYTICS_TOKEN (permissão Account Analytics: Read) no Cloudflare.'
      },
      501
    );
  const agora = new Date();
  try {
    const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(TEMPO),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: CONSULTA,
        variables: { conta, ini: inicioDoDia(agora), fim: agora.toISOString() }
      })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || (j.errors && j.errors.length)) {
      const m = String(j.errors?.[0]?.message || 'Erro ' + r.status).slice(0, 300);
      return J(
        {
          error:
            r.status === 401 || r.status === 403 || /authoriz|permission/i.test(m)
              ? 'A Cloudflare recusou o token (confira a permissão Account Analytics: Read): ' + m
              : m
        },
        r.ok ? 502 : r.status
      );
    }
    return J(
      { ...resumoDoUso(j), limite: LIMITE_GRATIS, desde: inicioDoDia(agora), em: agora.toISOString() },
      200,
      { 'Cache-Control': 'no-store' }
    );
  } catch (e) {
    return J({ error: 'Não consegui falar com a Cloudflare: ' + String((e && e.message) || e) }, 502);
  }
}

export { LIMITE_GRATIS, inicioDoDia, resumoDoUso, rotaUso };
