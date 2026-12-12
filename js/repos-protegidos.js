/* Repositórios protegidos contra exclusão pelo app (pedido do Lucas, 2026-12-12): todos os repositórios
   que ele já tinha entram aqui e NÃO podem ser apagados pela aba Repositórios, nem chamando o proxy
   direto. Só repositórios criados depois (inclusive importados de ZIP) podem ser deletados pelo app.
   Desbloquear um deles exige editar esta lista no código (e a cópia no proxy). Pelo site do GitHub,
   ele continua podendo apagar o que quiser: o bloqueio é só do app.
   ATENÇÃO: o proxy tem uma cópia desta lista em functions/_proxy/github.js (REPOS_PROTEGIDOS_PROXY),
   porque ele roda no Cloudflare e não importa da pasta js/. Mudou aqui, mude lá: o teste
   tests/repositorios-zip.test.mjs garante que as duas listas são iguais. */
const REPOS_PROTEGIDOS = [
  {
    nome: 'cslucas106/web-amigos-app',
    id: 1459694249,
    motivo: 'é o app e o servidor do clube Web Amigos'
  },
  {
    nome: 'cslucas106/meus-cinematic',
    id: 1492012575,
    motivo: 'é o motor e os vídeos do Meus Cinematic'
  },
  {
    nome: 'cslucas106/Pocket-code-AI',
    id: 1466763573,
    motivo: 'é o código-fonte deste app (PocketCode AI)'
  },
  {
    nome: 'cslucas106/minhas-skills',
    id: 1469621804,
    motivo: 'guarda as suas skills, usadas em todos os modos'
  },
  {
    nome: 'cslucas106/meus-apps',
    id: 1466905578,
    motivo: 'é o destino dos jogos e apps publicados pelo PocketCode'
  },
  {
    nome: 'cslucas106/meus-videos',
    id: 1469191717,
    motivo: 'é o motor de vídeo (GitHub Actions que gera os vídeos)'
  }
];
/* o repositório está protegido? Aceita "dono/nome" (sem ligar para maiúsculas) e, se vier, o id:
   o id continua valendo mesmo se o repositório for renomeado. */
function repoProtegido(nomeCompleto, id) {
  const n = String(nomeCompleto || '').toLowerCase();
  return (
    REPOS_PROTEGIDOS.find(r => r.nome.toLowerCase() === n || (id != null && Number(id) === r.id)) ||
    null
  );
}
export { REPOS_PROTEGIDOS, repoProtegido };
