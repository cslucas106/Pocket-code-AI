/* Central inteligente de provedores/modelos.
   Módulo puro: não acessa rede, DOM nem armazenamento. Ordena reservas com os dados locais disponíveis. */
const mediana = valores => {
  const a = valores.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return null;
  const n = a.length;
  return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
};
/**
 * Ordena uma opção de reserva por evidências locais. O provedor escolhido pela pessoa
 * continua sendo a primeira opção; esta lista só é usada se ele falhar antes do texto.
 * @param {{provedores: Record<string, Provedor>, disponiveis: Record<string, boolean>, atual: string, prefs: Prefs, telemetria: any[], imagem?: boolean}} op
 */
function candidatosReserva(op) {
  if (op.imagem) return [];
  const { provedores, disponiveis, atual, prefs, telemetria } = op;
  const registros = (Array.isArray(telemetria) ? telemetria : []).filter(
    r => r && typeof r === 'object' && r.k !== 'teste' && r.e !== 'parado'
  );
  const lista = (obj, k) => {
    const v = obj && typeof obj === 'object' ? obj[k] : null;
    return Array.isArray(v) ? v : [];
  };
  const saida = [];
  for (const [k, p] of Object.entries(provedores || {})) {
    if (k === atual || !disponiveis || !disponiveis[k] || !p) continue;
    const historicoProv = registros.filter(r => r.p === p.n);
    const nomes = [
      ...lista(prefs.ok, k),
      (prefs.models || {})[k],
      p.m,
      ...historicoProv.map(r => r.m)
    ].filter((m, i, a) => typeof m === 'string' && m && a.indexOf(m) === i);
    const opcoes = [];
    for (const modelo of nomes) {
      const historico = historicoProv.filter(r => r.m === modelo);
      const n = historico.length;
      const sucesso = historico.filter(r => !r.e && !r.c).length;
      const taxa = n ? sucesso / n : null;
      const t1 = mediana(historico.filter(r => !r.e && Number.isFinite(r.t1)).map(r => r.t1));
      const contexto = +((prefs.ctx || {})[k] || {})[modelo] || 0;
      const testado = lista(prefs.ok, k).includes(modelo);
      const ultimo = historico.reduce(
        (maisNovo, r) => (!maisNovo || (r.ts || 0) > (maisNovo.ts || 0) ? r : maisNovo),
        null
      );
      const semCota =
        lista(prefs.cota, k).includes(modelo) ||
        lista(prefs.zero, k).includes(modelo) ||
        (ultimo && ultimo.e === 'cota');
      if (semCota) continue;
      const falhaConhecida = !!((prefs.falha || {})[k] || {})[modelo];
      let pontuacao = 35 + (testado ? 12 : 0) + (modelo === (prefs.models || {})[k] ? 3 : 0);
      if (taxa !== null) pontuacao += taxa * 40 + Math.min(n, 5) * 2;
      if (t1 !== null) pontuacao -= Math.min(10, t1 / 5000);
      if (contexto) pontuacao += Math.min(6, contexto / 64000);
      if (falhaConhecida) pontuacao -= 12;
      opcoes.push({
        k,
        nome: p.n,
        modelo,
        pontuacao: Math.round(pontuacao * 100) / 100,
        n,
        sucesso: taxa === null ? null : Math.round(taxa * 100),
        primeiroTexto: t1,
        contexto,
        base: n ? 'histórico local' : testado ? 'teste aprovado' : 'modelo configurado'
      });
    }
    opcoes.sort(
      (a, b) =>
        b.pontuacao - a.pontuacao || (a.primeiroTexto ?? Infinity) - (b.primeiroTexto ?? Infinity)
    );
    if (opcoes.length) saida.push(opcoes[0]);
  }
  return saida.sort((a, b) => b.pontuacao - a.pontuacao || a.nome.localeCompare(b.nome));
}
export { candidatosReserva };
