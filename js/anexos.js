/* Anexos: imagens para a IA e upload de arquivos para o repositório. */
/* Anexos: imagens para a IA e upload para o repositório */
import { $, estado, gh, ghSha, html, toast } from './base.js';
import { pedeTexto, pergunta } from './dialogos.js';
import { sheet } from './sheet.js';
import { desenhaArquivos } from './lista-arquivos.js';
import { abreAba } from './cabecalho-abas.js';
import { geraImagem, geradorTxt } from './imagens.js';
import { ic } from './icones.js';
estado.imgs = [];
function desenhaAnexos() {
  const e = $('#prev');
  e.classList.toggle('on', estado.imgs.length > 0);
  e.innerHTML = html`${estado.imgs.map(
    (m, i) =>
      html`<div class="th"><img src="${m.url}" alt=""><button data-a="rmimg" data-i="${i}" aria-label="Remover imagem ${i + 1}">×</button></div>`
  )}`;
}
function pickFile(accept, multi, cb) {
  const i = document.createElement('input');
  i.type = 'file';
  i.accept = accept;
  i.multiple = !!multi;
  i.onchange = () => cb([...(i.files || [])]);
  i.click();
}
function shrink(file) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file),
      im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1280 / Math.max(im.width, im.height)),
        c = document.createElement('canvas');
      c.width = Math.round(im.width * k);
      c.height = Math.round(im.height * k);
      /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')).drawImage(
        im,
        0,
        0,
        c.width,
        c.height
      );
      URL.revokeObjectURL(u);
      const d = c.toDataURL('image/jpeg', 0.85);
      res({ mime: 'image/jpeg', data: d.split(',')[1], url: d, name: file.name });
    };
    im.onerror = () => {
      URL.revokeObjectURL(u);
      rej(Error('Não consegui abrir a imagem ' + file.name));
    };
    im.src = u;
  });
}
async function addImgs(files) {
  for (const f of files) {
    if (estado.imgs.length >= 4) {
      toast('Máximo de 4 imagens por mensagem.');
      break;
    }
    try {
      estado.imgs.push(await shrink(f));
    } catch (e) {
      toast(e.message);
    }
  }
  desenhaAnexos();
}
function uploadFile() {
  if (!estado.repo || !estado.branch) return toast('Escolha repositório e branch.');
  pickFile('*/*', false, async ([f]) => {
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) return toast('Arquivo grande demais (máx. 10 MB).');
    const path = (
      (await pedeTexto('Caminho no repositório (ex.: todo-list/icone.png):', f.name, {
        sim: 'Enviar'
      })) || ''
    )
      .trim()
      .replace(/^\/+/, '');
    if (!path) return;
    try {
      toast('Enviando…', 60000);
      const buf = new Uint8Array(await f.arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i += 0x8000)
        bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      const sha = await ghSha(path, estado.branch);
      if (
        sha &&
        !(await pergunta('Já existe um arquivo em ' + path + '. Substituir?', {
          sim: 'Substituir',
          perigo: true
        }))
      ) {
        $('#toast').style.display = 'none';
        return;
      }
      await gh(`/repos/${estado.repo}/contents/${encodeURI(path)}`, {
        method: 'PUT',
        body: JSON.stringify({
          message: 'AI: enviar ' + path,
          content: btoa(bin),
          branch: estado.branch,
          ...(sha ? { sha } : {})
        })
      });
      if (!estado.tree.some(x => x.path === path)) {
        estado.tree.push({ path, type: 'blob' });
        estado.tree.sort((a, b) => a.path.localeCompare(b.path));
        desenhaArquivos();
      }
      toast('Enviado: ' + path + ' (commit em ' + estado.branch + ')', 6000);
    } catch (e) {
      toast(e.message, 8000);
    }
  });
}
/* botão ＋ da barra de mensagem: anexar imagem para a IA ver, escolher arquivos do repositório, enviar arquivo ou gerar imagem */
$('#att').onclick = () =>
  sheet(
    'Anexar ou criar',
    [
      { grupo: 'Mostrar para a IA' },
      {
        t: 'Imagem para a IA ver',
        s: 'print, foto ou desenho (até 4)',
        ic: ic('imagem'),
        k: 'img'
      },
      ...(estado.free
        ? []
        : [
            {
              t: 'Arquivos do repositório',
              s: 'escolher o que a IA vai ler',
              ic: ic('pasta'),
              k: 'ctx'
            }
          ]),
      { grupo: estado.free ? 'Criar' : 'Gravar no repositório' },
      ...(estado.free
        ? []
        : [
            {
              t: 'Enviar arquivo para o repositório',
              s: 'foto, ícone ou outro arquivo do celular',
              ic: ic('salvar'),
              k: 'up'
            }
          ]),
      {
        t: 'Gerar imagem',
        s: 'com ' + geradorTxt() + ' · entra nesta conversa e fica na Galeria da Mídia',
        ic: ic('paleta'),
        k: 'gerar'
      }
    ],
    i => {
      if (i.k === 'img') pickFile('image/*', true, addImgs);
      else if (i.k === 'ctx') abreAba('files');
      else if (i.k === 'gerar') geraImagem();
      else uploadFile();
    }
  );

export { desenhaAnexos, pickFile, shrink, addImgs, uploadFile };
