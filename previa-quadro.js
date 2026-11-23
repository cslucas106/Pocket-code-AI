/* Quadro da prévia: só aceita o HTML que vem da página que o contém (o PocketCode) e o escreve aqui dentro.
   O app gerado roda neste documento (sem o CSP da página principal, que quebraria bibliotecas por CDN) e dentro do iframe com sandbox. */
addEventListener('message', e => {
  if (parent === window || e.source !== parent || !e.data || typeof e.data.pcdoc !== 'string')
    return;
  document.open();
  document.write(e.data.pcdoc);
  document.close();
});
