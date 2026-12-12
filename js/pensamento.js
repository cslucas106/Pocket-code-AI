/* Pensamento das IAs: nível escolhido pelo usuário (chip Pensamento, cabecalho-abas.js).
   Módulo puro: não acessa rede, DOM nem armazenamento. A preferência mora em prefs.pensamento
   ('auto' | 'off' | 'low' | 'medium' | 'high'); o proxy traduz o nível para cada provedor. */
const NIVEIS_PENSAMENTO = {
  auto: {
    n: 'Automático',
    s: 'o provedor decide (como sempre foi); no DeepSeek isso é pensamento alto'
  },
  off: {
    n: 'Desligado',
    s: 'responde direto, sem pensar: mais rápido e o limite inteiro sobra para a resposta'
  },
  low: {
    n: 'Low',
    s: 'pensa pouco: rápido e quase sem risco de gastar o limite só pensando'
  },
  medium: {
    n: 'Medium',
    s: 'equilíbrio entre velocidade e qualidade (no DeepSeek vira High)'
  },
  high: {
    n: 'High',
    s: 'pensa fundo, para problema difícil; demora mais e pode gastar o limite pensando'
  }
};
/** nível válido guardado nas preferências (sem escolha ou valor desconhecido = Automático) */
const pensamentoAtual = prefs =>
  prefs && NIVEIS_PENSAMENTO[prefs.pensamento] ? prefs.pensamento : 'auto';
/** nome do nível para a tela */
const nomePensamento = nivel => (NIVEIS_PENSAMENTO[nivel] || NIVEIS_PENSAMENTO.auto).n;
/* A escolha vale para os pedidos de conversa (chat, correção, continuar, leitura, até terminar,
   agentes, vídeo e cinematic). Chamadas internas curtas ficam no automático para não gastar à toa:
   teste de modelo (sem meta ou k='teste'), resumo automático e a sugestão de equipe (JSON curto). */
const INTERNAS = ['teste', 'resumo', 'equipe'];
const aplicaPensamento = meta => !!meta && !INTERNAS.includes(meta.k);
/* Descida automática quando a resposta vem vazia depois de pensar: desce direto para Low e depois
   Desligado (repetir no mesmo nível gastaria o limite pensando de novo). Já desligado: sem descida. */
const sequenciaDescida = nivel =>
  nivel === 'off' ? [] : nivel === 'low' ? ['off'] : ['low', 'off'];
export { NIVEIS_PENSAMENTO, pensamentoAtual, nomePensamento, aplicaPensamento, sequenciaDescida };
