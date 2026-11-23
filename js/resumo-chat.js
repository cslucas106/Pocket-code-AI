/* Resumo do chat para o PROJETO.md. */
/* Resumo do chat para o PROJETO.md, pedido pelo ⋯ do chat (chats-lista.js). Ao tocar,
   a IA recebe o PROJETO.md atual (já no prompt do sistema) e a conversa recente e responde com um bloco ```projeto, que vira o memCard (ver mudanças e Pull Request, nunca commit direto). */
import { salvar, estado, loadProjeto, logErr, toast } from './base.js';
import { PJMAX } from './prompts.js';
import { abreAba } from './cabecalho-abas.js';
import { send } from './chat-envio.js';
const userMsgs = () =>
  estado.chat.filter(m => m.role === 'user' && !m.auto && !/^Gerar imagem: /.test(m.content))
    .length;
async function resumirChat() {
  if (estado.busy) return toast('Espere a IA terminar a resposta atual.');
  if (estado.free || !estado.repo || !estado.branch)
    return toast('Escolha repositório e branch (não vale no Chat livre).');
  if (!userMsgs()) return toast('Este chat ainda não tem conversa para resumir.');
  let pj = null;
  try {
    pj = await loadProjeto();
  } catch (e) {
    logErr('ler PROJETO.md', e);
  }
  if (pj && pj.length > PJMAX)
    return toast(
      'O PROJETO.md tem ' +
        pj.length +
        ' caracteres e só os primeiros ' +
        PJMAX +
        ' vão à IA: encurte-o à mão antes (Arquivos → ⋯ → Editar na mão).',
      9000
    );
  if (estado.busy) return;
  salvar('sum:' + estado.chatKey, userMsgs(), 1);
  abreAba('chat');
  const body = [
    'O usuário pediu para registrar no PROJETO.md o que foi feito e decidido neste chat. ',
    'Use SÓ o que está nesta conversa e no conteúdo atual do PROJETO.md (já está no prompt do sistema): ',
    'não invente nada. ',
    'Entregue o arquivo COMPLETO atualizado em UM bloco cuja linha de abertura seja exatamente ```projeto, em Markdown curto (até ~60 linhas). ',
    'Se o PROJETO.md atual já tem seções próprias, mantenha as dele; se não existe, use: ',
    'Objetivo, Estrutura (pastas e arquivos principais), Decisões, Feito, Pendências. ',
    'Mantenha o que continua valendo, atualize o que mudou, mova para Feito o que foi concluído e tire as pendências resolvidas; ',
    'não copie código, só descreva. Antes do bloco escreva no máximo 3 linhas dizendo o que mudou. ',
    'Se não houver nada novo para registrar, diga isso em uma frase e NÃO envie o bloco. Não entregue outros arquivos nesta resposta.'
  ].join('');
  return send(body, '📝 Resumir este chat no PROJETO.md', {
    auto: 1,
    pk: '[O app pediu à IA o resumo deste chat para o PROJETO.md.]'
  });
}

export { userMsgs, resumirChat };
