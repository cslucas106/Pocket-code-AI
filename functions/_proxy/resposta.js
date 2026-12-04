/* Resposta JSON do proxy (usada por todas as partes). */
const J = (o, s = 200, h = {}) =>
  new Response(JSON.stringify(o), {
    status: s,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...h }
  });

export { J };
