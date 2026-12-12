/* Importação de ZIP (modo Repositórios): leitura do diretório central e plano de importação, sem biblioteca
   externa (a CSP do app é script-src 'self'). Módulo puro: não toca no DOM nem na rede, então os testes
   rodam direto no Node. A descompactação usa o DecompressionStream do próprio navegador
   ('deflate-raw'), um arquivo por vez: quem chama extrai, envia e descarta antes do próximo. */

/* Limites combinados para o aparelho do Lucas (Galaxy S24): o gargalo é a rede (uma chamada por
   arquivo à API do GitHub), não o celular. */
const ZIP_MAX_BYTES = 200 * 1024 * 1024; /* tamanho do .zip */
const ZIP_MAX_ARQUIVOS = 2000; /* arquivos importados (depois das exclusões) */
const ZIP_MAX_ENTRADAS = 20000; /* entradas no diretório central (trava contra ZIP forjado) */
const ZIP_MAX_ARQUIVO =
  50 * 1024 * 1024; /* arquivo individual: acima disso o GitHub reclama; 100 MB ele bloqueia */
const ZIP_MAX_TOTAL = 1536 * 1024 * 1024; /* total descompactado (trava anti zip-bomba) */
const ZIP_MAX_RAZAO = 100; /* razão descompactado/comprimido acima disso = zip-bomba provável */

const METODOS = { 0: 'sem compressão (store)', 8: 'deflate' };
const nomeMetodo = m =>
  METODOS[m] ||
  {
    9: 'deflate64',
    12: 'bzip2',
    14: 'LZMA',
    93: 'Zstandard',
    95: 'XZ',
    96: 'JPEG',
    97: 'WavPack',
    98: 'PPMd',
    99: 'AES (criptografado)'
  }[m] ||
  'método ' + m;

/* nomes antigos (sem a marca UTF-8) vêm em CP437 nos ZIPs do Windows */
const CP437 =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';
function decodificaNome(bytes, utf8) {
  if (utf8) return new TextDecoder('utf-8').decode(bytes);
  let s = '';
  for (const b of bytes) s += b < 128 ? String.fromCharCode(b) : CP437[b - 128] || '?';
  return s;
}

/* CRC-32 (o mesmo do ZIP), para conferir cada arquivo extraído */
const CRC_TABELA = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(bytes) {
  let c = -1;
  for (let i = 0; i < bytes.length; i++) c = (c >>> 8) ^ CRC_TABELA[(c ^ bytes[i]) & 0xff];
  return (c ^ -1) >>> 0;
}

/* lê um inteiro de 64 bits do ZIP64 como número (acima do limite seguro, o ZIP já não cabe nos tetos) */
const u64 = (dv, off) => dv.getUint32(off, true) + dv.getUint32(off + 4, true) * 4294967296;

/**
 * Lê o diretório central do ZIP. Devolve as entradas (arquivos e pastas) sem descompactar nada.
 * @param {ArrayBuffer} buffer o .zip inteiro
 * @returns {{nome:string, metodo:number, flags:number, crc:number, tamanho:number,
 *   tamanhoComprimido:number, deslocamento:number, modo:number, pasta:boolean, link:boolean}[]}
 */
function leZip(buffer) {
  const dv = new DataView(buffer),
    total = buffer.byteLength;
  if (total < 22) throw Error('Este arquivo não parece um ZIP (pequeno demais).');
  /* fim do diretório central (EOCD): procura a assinatura de trás para frente, respeitando o comentário */
  let eocd = -1;
  const inicioBusca = Math.max(0, total - 22 - 65536);
  for (let i = total - 22; i >= inicioBusca; i--) {
    if (dv.getUint32(i, true) === 0x06054b50 && i + 22 + dv.getUint16(i + 20, true) === total) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw Error('Este arquivo não parece um ZIP (não achei o diretório central).');
  let qtd = dv.getUint16(eocd + 10, true),
    tamCentral = dv.getUint32(eocd + 12, true),
    iniCentral = dv.getUint32(eocd + 16, true);
  /* ZIP64: os valores de verdade estão no registro de 64 bits, apontado pelo localizador logo antes do EOCD */
  if (qtd === 0xffff || tamCentral === 0xffffffff || iniCentral === 0xffffffff) {
    const loc = eocd - 20;
    if (loc < 0 || dv.getUint32(loc, true) !== 0x07064b50)
      throw Error('ZIP64 sem o localizador do diretório central: não consegui ler este arquivo.');
    const rec = u64(dv, loc + 8);
    if (rec + 56 > total || dv.getUint32(rec, true) !== 0x06064b50)
      throw Error('ZIP64 com o registro do diretório central inválido.');
    qtd = u64(dv, rec + 32);
    tamCentral = u64(dv, rec + 40);
    iniCentral = u64(dv, rec + 48);
  }
  if (qtd > ZIP_MAX_ENTRADAS)
    throw Error(
      'Este ZIP tem ' +
        qtd.toLocaleString('pt-BR') +
        ' entradas, acima do limite de ' +
        ZIP_MAX_ENTRADAS.toLocaleString('pt-BR') +
        '.'
    );
  if (iniCentral + tamCentral > total)
    throw Error('ZIP truncado: o diretório central passa do fim do arquivo.');
  const entradas = [];
  let p = iniCentral;
  for (let n = 0; n < qtd; n++) {
    if (p + 46 > total || dv.getUint32(p, true) !== 0x02014b50)
      throw Error('ZIP inválido: entrada ' + (n + 1) + ' do diretório central está quebrada.');
    const flags = dv.getUint16(p + 8, true),
      metodo = dv.getUint16(p + 10, true),
      crc = dv.getUint32(p + 16, true),
      nomeTam = dv.getUint16(p + 28, true),
      extraTam = dv.getUint16(p + 30, true),
      comentTam = dv.getUint16(p + 32, true),
      disco = dv.getUint16(p + 34, true);
    let tamanhoComprimido = dv.getUint32(p + 20, true),
      tamanho = dv.getUint32(p + 24, true),
      deslocamento = dv.getUint32(p + 42, true);
    const modo =
      dv.getUint32(p + 38, true) >>> 16; /* atributos externos: modo Unix nos 16 bits altos */
    const nomeBytes = new Uint8Array(buffer, p + 46, nomeTam);
    const nome = decodificaNome(nomeBytes, !!(flags & 0x800)).replace(/\\/g, '/');
    /* campo extra ZIP64 (0x0001): traz, nesta ordem, só os valores que estouraram o campo de 32/16 bits */
    let q = p + 46 + nomeTam;
    const fimExtra = q + extraTam;
    while (q + 4 <= fimExtra) {
      const tipo = dv.getUint16(q, true),
        tam = dv.getUint16(q + 2, true);
      if (tipo === 0x0001) {
        let r = q + 4;
        if (tamanho === 0xffffffff) {
          tamanho = u64(dv, r);
          r += 8;
        }
        if (tamanhoComprimido === 0xffffffff) {
          tamanhoComprimido = u64(dv, r);
          r += 8;
        }
        if (deslocamento === 0xffffffff) deslocamento = u64(dv, r);
      }
      q += 4 + tam;
    }
    if (disco !== 0 && disco !== 0xffff)
      throw Error('ZIP dividido em vários discos não é suportado ("' + nome + '").');
    entradas.push({
      nome,
      metodo,
      flags,
      crc,
      tamanho,
      tamanhoComprimido,
      deslocamento,
      modo,
      pasta: nome.endsWith('/'),
      link: (modo & 0o170000) === 0o120000
    });
    p += 46 + nomeTam + extraTam + comentTam;
  }
  return entradas;
}

/* arquivo que provavelmente guarda segredo: fica fora da importação, salvo inclusão explícita.
   .env.example/.sample/.template são modelos sem segredo e entram normalmente. */
function segredoProvavel(caminho) {
  const base =
    String(caminho || '')
      .split('/')
      .pop() || '';
  if (/^\.env(\..+)?$/i.test(base)) return !/^\.env\.(example|sample|template|dist)$/i.test(base);
  if (/\.(pem|key|p12|pfx|keystore|jks)$/i.test(base)) return true;
  if (/^id_(rsa|dsa|ecdsa|ed25519)(\..+)?$/i.test(base) && !/\.pub$/i.test(base)) return true;
  if (/^(credentials|credenciais|secrets?|segredos?)(\..+)?$/i.test(base)) return true;
  if (/service[-_]?account.*\.json$/i.test(base)) return true;
  return false;
}

/* caminho seguro para o repositório, ou '' se for perigoso (absoluto, com .., vazio, com NUL) */
function caminhoSeguro(nome) {
  const c = String(nome || '').replace(/\\/g, '/');
  if (!c || c.startsWith('/') || /^[a-zA-Z]:/.test(c) || c.includes('\0')) return '';
  const partes = c.split('/').filter(x => x !== '' && x !== '.');
  if (!partes.length || partes.some(x => x === '..')) return '';
  return partes.join('/');
}

/**
 * Monta o plano de importação: o que entra, o que fica fora (e por quê) e os avisos.
 * Lança erro (sem criar nada) para caminho perigoso, duplicado, limite estourado ou zip-bomba.
 * @param {ReturnType<typeof leZip>} entradas
 * @param {{removerRaiz?:boolean, incluirNodeModules?:boolean, incluirSensiveis?:boolean}} [opcoes]
 */
function planoImportacao(entradas, opcoes) {
  const o = {
    removerRaiz: true,
    incluirNodeModules: false,
    incluirSensiveis: false,
    ...(opcoes || {})
  };
  const arquivos = entradas.filter(e => !e.pasta);
  /* pasta raiz única: todos os arquivos dentro da mesma pasta do topo (o formato típico de ZIP de projeto) */
  let raiz = '';
  if (arquivos.length) {
    const primeira = arquivos[0].nome.split('/')[0];
    if (
      primeira &&
      arquivos.every(e => e.nome.startsWith(primeira + '/') && e.nome.length > primeira.length + 1)
    )
      raiz = primeira;
  }
  const incluidos = [],
    excluidos = [],
    avisos = [],
    vistos = new Map();
  let totalBytes = 0,
    totalComprimido = 0;
  for (const e of arquivos) {
    let caminho = e.nome;
    if (o.removerRaiz && raiz && caminho.startsWith(raiz + '/'))
      caminho = caminho.slice(raiz.length + 1);
    const seguro = caminhoSeguro(caminho);
    if (!seguro)
      throw Error(
        'Caminho perigoso dentro do ZIP: "' +
          e.nome +
          '". A importação foi cancelada, nada foi criado.'
      );
    caminho = seguro;
    const partes = caminho.split('/');
    const fora = motivo => excluidos.push({ caminho, motivo, tamanho: e.tamanho });
    if (partes.includes('.git')) {
      fora('pasta .git (histórico do outro repositório)');
      continue;
    }
    if (partes.includes('__MACOSX') || partes[partes.length - 1] === '.DS_Store') {
      fora('lixo do macOS');
      continue;
    }
    if (e.link) {
      fora('link simbólico (pulado por segurança)');
      avisos.push('Link simbólico pulado: ' + caminho);
      continue;
    }
    if (!o.incluirNodeModules && partes.includes('node_modules')) {
      fora('node_modules (dá para reinstalar com npm install)');
      continue;
    }
    if (!o.incluirSensiveis && segredoProvavel(caminho)) {
      fora('arquivo sensível (pode conter segredo)');
      continue;
    }
    if (vistos.has(caminho))
      throw Error(
        'O ZIP tem dois arquivos para o mesmo caminho "' +
          caminho +
          '". A importação foi cancelada, nada foi criado.'
      );
    vistos.set(caminho, e);
    if (e.flags & 1)
      throw Error(
        'O arquivo "' +
          caminho +
          '" está criptografado no ZIP. Tire a senha do ZIP e tente de novo.'
      );
    if (!(e.metodo in METODOS))
      throw Error(
        'O arquivo "' +
          caminho +
          '" usa compressão ' +
          nomeMetodo(e.metodo) +
          ', que o app não sabe abrir. Recompacte o ZIP como deflate (o padrão do Windows, do macOS e do Android).'
      );
    if (e.tamanho > ZIP_MAX_ARQUIVO)
      throw Error(
        'O arquivo "' +
          caminho +
          '" tem ' +
          formataBytes(e.tamanho) +
          ', acima do limite de ' +
          formataBytes(ZIP_MAX_ARQUIVO) +
          ' por arquivo.'
      );
    totalBytes += e.tamanho;
    totalComprimido += e.tamanhoComprimido;
    incluidos.push({ entrada: e, caminho, executavel: !!(e.modo & 0o100) });
  }
  if (!incluidos.length)
    throw Error('Não sobrou nenhum arquivo para importar depois das exclusões.');
  if (incluidos.length > ZIP_MAX_ARQUIVOS)
    throw Error(
      'São ' +
        incluidos.length.toLocaleString('pt-BR') +
        ' arquivos para importar, acima do limite de ' +
        ZIP_MAX_ARQUIVOS.toLocaleString('pt-BR') +
        '. Se o projeto tem node_modules ou pastas geradas, tire-as do ZIP.'
    );
  if (totalBytes > ZIP_MAX_TOTAL)
    throw Error(
      'O ZIP descompacta para ' +
        formataBytes(totalBytes) +
        ', acima do limite de ' +
        formataBytes(ZIP_MAX_TOTAL) +
        ' (proteção contra zip-bomba).'
    );
  if (
    totalComprimido > 0 &&
    totalBytes / totalComprimido > ZIP_MAX_RAZAO &&
    totalBytes > 100 * 1024 * 1024
  )
    throw Error(
      'Este ZIP descompacta para ' +
        formataBytes(totalBytes) +
        ' a partir de só ' +
        formataBytes(totalComprimido) +
        ' comprimidos (razão acima de ' +
        ZIP_MAX_RAZAO +
        '×): cara de zip-bomba. A importação foi cancelada, nada foi criado.'
    );
  const sensiveisFora = excluidos.filter(x => x.motivo.startsWith('arquivo sensível'));
  if (sensiveisFora.length)
    avisos.push(
      sensiveisFora.length +
        ' arquivo(s) sensível(is) ficaram fora: ' +
        sensiveisFora
          .slice(0, 5)
          .map(x => x.caminho)
          .join(', ') +
        (sensiveisFora.length > 5 ? '…' : '')
    );
  if (o.incluirSensiveis && incluidos.some(x => segredoProvavel(x.caminho)))
    avisos.push(
      'Você escolheu incluir arquivos sensíveis: eles vão para o repositório como estão.'
    );
  return {
    arquivos: incluidos,
    excluidos,
    avisos,
    totalBytes,
    totalComprimido,
    raiz: o.removerRaiz ? raiz : ''
  };
}

/**
 * Extrai um arquivo do ZIP e confere tamanho e CRC. Um por vez, para não segurar tudo na memória.
 * @param {ArrayBuffer} buffer @param {ReturnType<typeof leZip>[number]} entrada
 * @returns {Promise<Uint8Array>}
 */
async function extraiEntrada(buffer, entrada) {
  const dv = new DataView(buffer),
    p = entrada.deslocamento;
  if (p + 30 > buffer.byteLength || dv.getUint32(p, true) !== 0x04034b50)
    throw Error('ZIP inválido: não achei o conteúdo de "' + entrada.nome + '".');
  const nomeTam = dv.getUint16(p + 26, true),
    extraTam = dv.getUint16(p + 28, true),
    ini = p + 30 + nomeTam + extraTam,
    fim = ini + entrada.tamanhoComprimido;
  if (fim > buffer.byteLength)
    throw Error('ZIP truncado: o conteúdo de "' + entrada.nome + '" passa do fim do arquivo.');
  const comprimido = new Uint8Array(buffer, ini, entrada.tamanhoComprimido);
  let bytes;
  if (entrada.metodo === 0) {
    bytes = new Uint8Array(comprimido); /* cópia: o buffer do ZIP pode ser descartado depois */
  } else if (entrada.metodo === 8) {
    if (typeof DecompressionStream === 'undefined')
      throw Error(
        'Este navegador não sabe descompactar deflate (DecompressionStream). Atualize o Chrome.'
      );
    const fluxo = new Blob([comprimido])
      .stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    bytes = new Uint8Array(await new Response(fluxo).arrayBuffer());
  } else {
    throw Error(
      'O arquivo "' +
        entrada.nome +
        '" usa compressão ' +
        nomeMetodo(entrada.metodo) +
        ', não suportada.'
    );
  }
  if (bytes.length !== entrada.tamanho)
    throw Error(
      'O arquivo "' +
        entrada.nome +
        '" descompactou com tamanho diferente do esperado. ZIP corrompido?'
    );
  if (crc32(bytes) !== entrada.crc)
    throw Error('O arquivo "' + entrada.nome + '" falhou na conferência CRC. ZIP corrompido?');
  return bytes;
}

/* Uint8Array → base64 em pedaços (String.fromCharCode de uma vez estoura a pilha em arquivo grande) */
function bytesParaBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/* normaliza o nome digitado igual ao resto do app (newRepo): espaços viram hífen.
   "muse design" → "muse-design"; espaços repetidos ou nas bordas somem num hífen só/sem hífen. */
function normalizaNomeRepo(nome) {
  return String(nome || '')
    .trim()
    .replace(/\s+/g, '-');
}
/* nome de repositório válido no GitHub: letras, números, hífen, sublinhado e ponto; até 100; não pode ser só . ou .. */
function nomeRepoValido(nome) {
  const n = String(nome || '').trim();
  return /^[A-Za-z0-9._-]{1,100}$/.test(n) && n !== '.' && n !== '..' && !n.endsWith('.git');
}
/* sugestão a partir do nome do ZIP: "Meu Projeto (1).zip" → "Meu-Projeto-1" */
function sugereNomeRepo(nomeZip) {
  const base = String(nomeZip || '')
    .replace(/\.zip$/i, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 100)
    .replace(/[.-]+$/, '');
  return base || 'meu-projeto';
}
function formataBytes(n) {
  const v = Number(n) || 0;
  if (v < 1024) return v + ' B';
  if (v < 1024 * 1024) return (v / 1024).toFixed(v < 10240 ? 1 : 0).replace('.', ',') + ' KB';
  if (v < 1024 * 1024 * 1024)
    return (v / (1024 * 1024)).toFixed(v < 10 * 1024 * 1024 ? 1 : 0).replace('.', ',') + ' MB';
  return (v / (1024 * 1024 * 1024)).toFixed(2).replace('.', ',') + ' GB';
}

export {
  ZIP_MAX_BYTES,
  ZIP_MAX_ARQUIVOS,
  ZIP_MAX_ENTRADAS,
  ZIP_MAX_ARQUIVO,
  ZIP_MAX_TOTAL,
  ZIP_MAX_RAZAO,
  leZip,
  planoImportacao,
  extraiEntrada,
  segredoProvavel,
  caminhoSeguro,
  bytesParaBase64,
  nomeRepoValido,
  normalizaNomeRepo,
  sugereNomeRepo,
  formataBytes,
  crc32,
  nomeMetodo
};
