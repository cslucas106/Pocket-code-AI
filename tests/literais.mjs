/* Ajuda dos testes: lista os textos fixos (literais) de um arquivo JavaScript, para o teste-guarda do HTML (app.test.mjs).
   Devolve [{tipo: "'" | '"' | '`', html: true se for um template com a tag html, texto: as partes fixas (cada ${...} vira ${})}].
   Entende comentários, regex e templates dentro de templates; não precisa de nenhuma biblioteca. */
export function literais(src) {
  const out = [];
  let i = 0,
    ult = ''; // último pedaço de código significativo (para saber se "/" abre uma regex)
  const n = src.length;
  const pulaRegex = () => {
    let dentroClasse = false;
    i++;
    while (i < n) {
      const c = src[i];
      if (c === '\\') i += 2;
      else if (c === '[') ((dentroClasse = true), i++);
      else if (c === ']') ((dentroClasse = false), i++);
      else if (c === '/' && !dentroClasse) {
        i++;
        while (/[a-z]/i.test(src[i] || '')) i++;
        return;
      } else i++;
    }
  };
  /* lê código até fechar a chave de um ${ } (fim = '}') ou até o fim */
  const codigo = fim => {
    let prof = 0;
    while (i < n) {
      const c = src[i];
      if (fim && c === '}' && prof === 0) return;
      if (src.startsWith('//', i)) {
        i = src.indexOf('\n', i);
        if (i < 0) i = n;
        continue;
      }
      if (src.startsWith('/*', i)) {
        i = src.indexOf('*/', i) + 2;
        continue;
      }
      if (c === '`') {
        const html = /(^|[^\w$])html\s*$/.test(src.slice(Math.max(0, i - 8), i));
        template(html);
        ult = 'x';
        continue;
      }
      if (c === "'" || c === '"') {
        let j = i + 1,
          t = '';
        while (j < n && src[j] !== c) {
          if (src[j] === '\\') {
            t += src[j] + src[j + 1];
            j += 2;
          } else t += src[j++];
        }
        out.push({ tipo: c, html: false, texto: t });
        i = j + 1;
        ult = 'x';
        continue;
      }
      if (c === '/') {
        if (
          !ult ||
          /[(,=:[!&|?{};+\-*%<>~^]$/.test(ult) ||
          /(^|[^\w$])(return|typeof|case|do|else|in|of)$/.test(ult)
        ) {
          pulaRegex();
          ult = 'x';
          continue;
        }
      }
      if (c === '{' || c === '(' || c === '[') prof += c === '{' ? 1 : 0;
      if (c === '}') prof--;
      if (!/\s/.test(c)) ult = (ult + c).slice(-12);
      i++;
    }
  };
  const template = html => {
    i++;
    let t = '';
    while (i < n && src[i] !== '`') {
      if (src[i] === '\\') {
        t += src[i] + src[i + 1];
        i += 2;
      } else if (src.startsWith('${', i)) {
        i += 2;
        const u = ult;
        ult = '';
        codigo(true);
        ult = u;
        i++;
        t += '${}';
      } else t += src[i++];
    }
    i++;
    out.push({ tipo: '`', html, texto: t });
  };
  codigo(false);
  return out;
}
