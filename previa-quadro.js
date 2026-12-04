/* Quadro da prévia: só aceita HTML e recursos enviados pela página que o contém.
   O jogo roda num iframe sandbox sem acesso ao PocketCode nem aos segredos do proxy. */
let pcUrls = [];
addEventListener('message', e => {
  if (parent === window || e.source !== parent || !e.data || typeof e.data.pcdoc !== 'string')
    return;
  for (const u of pcUrls) URL.revokeObjectURL(u);
  pcUrls = [];
  const mapa = Object.create(null);
  if (Array.isArray(e.data.pcassets)) {
    for (const a of e.data.pcassets) {
      if (!a || typeof a.path !== 'string' || !(a.blob instanceof Blob)) continue;
      try {
        const u = URL.createObjectURL(a.blob);
        mapa[a.path] = u;
        pcUrls.push(u);
      } catch {}
    }
  }
  let base = 'https://pocketcode.invalid/';
  try {
    const u = new URL(String(e.data.pcbase || base));
    if (u.protocol === 'https:' && u.hostname === 'pocketcode.invalid') base = u.href;
  } catch {}
  const resolver = value => {
    try {
      const u = new URL(value, base);
      if (u.hostname !== 'pocketcode.invalid') return value;
      return mapa[decodeURIComponent(u.pathname.replace(/^\\/+/, ''))] || value;
    } catch {
      return value;
    }
  };
  let doc = e.data.pcdoc.replace(
    /\\b(src|href|poster)\\s*=\\s*(['"])([^'"]+)\\2/gi,
    (m, attr, q, value) => attr + '=' + q + resolver(value) + q
  );
  doc = doc.replace(
    /url\\(\\s*(['"]?)([^'")]+)\\1\\s*\\)/gi,
    (m, q, value) => 'url(' + q + resolver(value) + q + ')'
  );
  const setup =
    '<base href="' + base.replace(/"/g, '%22') + '">' +
    '<script>window.__PC_ASSETS__=' + JSON.stringify(mapa) + ';<\\/script>';
  document.open();
  document.write(doc.replace('<!--PC_ASSETS-->', setup));
  document.close();
});
