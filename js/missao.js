/* Interface do Modo Missão: alternância, cartão de plano e cancelamento. */
import { estado, html, juntaHtml, prefs, salvar, toast } from './base.js';
import { ic } from './icones.js';
import { parseMissao } from './missao-plano.js';

const missaoOn = () => !estado.free && !!estado.repo && !!estado.branch && prefs.missao === true;
function rMissao() {
  const b = /** @type {HTMLButtonElement | null} */ (document.getElementById('missaob'));
  if (!b) return;
  const disponivel = !estado.free && !!estado.repo && !!estado.branch;
  b.disabled = !disponivel;
  b.innerHTML = html`${ic('alvo')} Missão`;
  b.classList.toggle('on', prefs.missao === true);
  b.setAttribute('aria-pressed', prefs.missao === true ? 'true' : 'false');
  b.setAttribute(
    'aria-label',
    disponivel
      ? 'Modo Missão ' + (prefs.missao === true ? 'ligado' : 'desligado') + '. Toque para alternar'
      : 'Modo Missão exige um repositório e uma branch do GitHub'
  );
}
function missaoToggle() {
  if (estado.free || !estado.repo || !estado.branch) {
    toast('Escolha primeiro um repositório e uma branch do GitHub.');
    return;
  }
  prefs.missao = prefs.missao !== true;
  if (prefs.missao) {
    prefs.ate = false;
    const ate = document.getElementById('ateb');
    if (ate) {
      ate.innerHTML = html`${ic('atualizar')} Até terminar`;
      ate.classList.remove('on');
      ate.setAttribute('aria-pressed', 'false');
    }
  }
  salvar('pf', prefs);
  rMissao();
  toast(
    prefs.missao
      ? '🎯 Missão ligada: a IA primeiro prepara um plano para você aprovar.'
      : '🎯 Modo Missão desligado.'
  );
}
function missaoCard(code, mi) {
  const plano = parseMissao(code);
  const msg = Number.isInteger(mi) ? estado.chat[mi] : null;
  const status = msg && msg.missaoStatus;
  const mesmaOrigem = msg && msg.missaoRepo === estado.repo && msg.missaoBranch === estado.branch;
  if (!plano)
    return html`<div class="card missao"><div class="cp">🎯 Plano de missão</div><div class="hint">Não consegui validar o plano recebido. Peça à IA para gerar o plano novamente.</div></div>`;
  const rotulo =
    status === 'aprovada'
      ? 'Plano aprovado · execução iniciada'
      : status === 'cancelada'
        ? 'Missão cancelada'
        : !msg
          ? 'Plano em preparação'
          : mesmaOrigem
            ? 'Aguardando sua aprovação'
            : 'Plano de ' +
              (msg.missaoRepo || 'outro repositório') +
              ' · ' +
              (msg.missaoBranch || 'outra branch') +
              '. Selecione a origem para aprovar';
  const acoes =
    msg && !status && !estado.busy
      ? juntaHtml(
          html`<div class="missao-acoes">`,
          mesmaOrigem
            ? html`<button class="btn gh" data-a="missao-aprovar" data-i="${mi}">Aprovar e executar</button>`
            : '',
          html`<button class="btn gh2" data-a="missao-cancelar" data-i="${mi}">Cancelar missão</button>`,
          html`</div>`
        )
      : '';
  return juntaHtml(
    html`<div class="card missao"><div class="cp">🎯 Plano de missão</div><div class="missao-status">${rotulo}</div><div class="missao-corpo"><b>Objetivo</b><p>${plano.objetivo}</p>`,
    plano.premissas.length
      ? html`<b>Premissas</b><ul>${plano.premissas.map(p => html`<li>${p}</li>`)}</ul>`
      : '',
    html`<b>Etapas</b><ol>${plano.etapas.map(e => html`<li><b>${e.titulo}</b><p>${e.descricao}</p><small>Conferência: ${e.criterio}</small></li>`)}</ol></div>`,
    acoes,
    html`</div>`
  );
}
function cancelarMissao(i) {
  if (estado.busy) return false;
  const m = estado.chat[+i];
  if (!m || m.role !== 'assistant' || !parseMissao(m.content) || m.missaoStatus) return false;
  m.missaoStatus = 'cancelada';
  toast('Missão cancelada. Nenhuma etapa foi executada.');
  return true;
}
export { missaoOn, rMissao, missaoToggle, missaoCard, cancelarMissao };
