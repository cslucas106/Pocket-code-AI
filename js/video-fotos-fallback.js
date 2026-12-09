/** Busca sequencial de fotos: Wikimedia primeiro, Pixabay quando configurado e NASA como alternativa sem chave. */
export async function buscaFotoComFallback(termo, buscar, pixabayDisponivel = false) {
  const fontes = ['commons', ...(pixabayDisponivel ? ['pixabay'] : []), 'nasa'];
  for (const fonte of fontes) {
    const fotos = await buscar(termo, fonte);
    if (Array.isArray(fotos) && fotos.length) return fotos;
  }
  return [];
}
