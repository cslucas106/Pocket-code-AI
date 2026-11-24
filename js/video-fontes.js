/* Fontes de dados públicos liberadas no modo Vídeo (a mesma lista de domínios está no proxy, functions/_proxy/dados.js).
   Cada fonte: nome, o que tem, domínio e exemplos de endereço. O texto vai no prompt da IA (fontesTxt) e na aba Fontes.
   Fontes extras: a pessoa cadastra na aba Fontes (➕ Adicionar fonte, guardadas em prefs.fontesExtras) e libera o domínio no
   segredo DADOS_HOSTS do Cloudflare; o proxy só busca em domínios da lista fixa + DADOS_HOSTS. */
import { prefs, salvar, servidor } from './base.js';

const FONTES = [
  {
    id: 'ibge',
    nome: 'IBGE · dados agregados (SIDRA)',
    host: 'servicodados.ibge.gov.br',
    oque: 'Censo, estimativas de população, IPCA, PIB, desemprego (PNAD) e milhares de tabelas, por Brasil, região, estado ou município.',
    licenca: 'Livre, citando o IBGE.',
    exemplos: [
      [
        'Metadados de uma tabela (variáveis, períodos, níveis)',
        'https://servicodados.ibge.gov.br/api/v3/agregados/6579/metadados'
      ],
      [
        'Valores: tabela/periodos/variaveis + localidades',
        'https://servicodados.ibge.gov.br/api/v3/agregados/6579/periodos/-3/variaveis/9324?localidades=N1[all]'
      ],
      [
        'Por estado (N3) ou município (N6, use o código)',
        'https://servicodados.ibge.gov.br/api/v3/agregados/6579/periodos/-1/variaveis/9324?localidades=N3[all]'
      ]
    ],
    dicas:
      'Tabelas conhecidas (confira em /metadados antes de usar): 6579 estimativa de população (var. 9324); 4709 população no Censo 2022 (var. 93); 1737 e 7060 IPCA (var. 63 = variação no mês, 2265 = acumulado em 12 meses); 4099 PNAD Contínua, desocupação; 5932 PIB trimestral. periodos/-N = últimos N períodos. Níveis: N1 Brasil, N2 região, N3 estado, N6 município. Todos os municípios de um estado: localidades=N6[N3[23]] (23 = código do Ceará; cada resultado traz localidade.id = código do município, que vai no campo mun do dado para o mapa de municípios).'
  },
  {
    id: 'ibge-loc',
    nome: 'IBGE · localidades e nomes',
    host: 'servicodados.ibge.gov.br',
    oque: 'Códigos e nomes de estados e municípios; frequência de nomes de pessoas nos censos.',
    licenca: 'Livre, citando o IBGE.',
    exemplos: [
      ['Estados', 'https://servicodados.ibge.gov.br/api/v1/localidades/estados'],
      [
        'Municípios de um estado',
        'https://servicodados.ibge.gov.br/api/v1/localidades/estados/PE/municipios'
      ],
      [
        'Frequência de um nome por década',
        'https://servicodados.ibge.gov.br/api/v2/censos/nomes/maria'
      ]
    ]
  },
  {
    id: 'bcb',
    nome: 'Banco Central · séries temporais (SGS)',
    host: 'api.bcb.gov.br',
    oque: 'Selic, IPCA, IGP-M, dólar, crédito, reservas e milhares de séries econômicas.',
    licenca: 'Livre, citando o Banco Central do Brasil.',
    exemplos: [
      [
        'Últimos 12 valores de uma série',
        'https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/12?formato=json'
      ],
      [
        'Período (dd/mm/aaaa, no máximo 10 anos)',
        'https://api.bcb.gov.br/dados/serie/bcdata.sgs.433/dados?formato=json&dataInicial=01/01/2024&dataFinal=31/12/2024'
      ]
    ],
    dicas:
      'Séries: 432 meta da Selic (% ao ano); 433 IPCA no mês (%); 13522 IPCA em 12 meses (%); 189 IGP-M no mês (%); 1 dólar (venda, R$). Sempre use ultimos/N ou dataInicial/dataFinal: a série inteira é enorme.'
  },
  {
    id: 'bcb-olinda',
    nome: 'Banco Central · PTAX e boletim Focus',
    host: 'olinda.bcb.gov.br',
    oque: 'Cotação oficial do dólar (PTAX) e expectativas do mercado (Focus) para inflação, PIB, Selic e câmbio.',
    licenca: 'Livre, citando o Banco Central do Brasil.',
    exemplos: [
      [
        'Focus: expectativas anuais do IPCA',
        "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais?$top=10&$filter=Indicador%20eq%20'IPCA'&$orderby=Data%20desc&$format=json"
      ],
      [
        'PTAX de um período (mm-dd-aaaa)',
        "https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarPeriodo(dataInicial=@i,dataFinalCotacao=@f)?@i='01-02-2025'&@f='01-31-2025'&$format=json"
      ]
    ]
  },
  {
    id: 'brasilapi',
    nome: 'BrasilAPI',
    host: 'brasilapi.com.br',
    oque: 'Atalhos para taxas (Selic, CDI, IPCA), feriados nacionais, DDD, estados. Repassa dados oficiais.',
    licenca: 'Projeto aberto; cite também a fonte original (ex.: Banco Central).',
    exemplos: [
      ['Taxas atuais', 'https://brasilapi.com.br/api/taxas/v1'],
      ['Feriados de um ano', 'https://brasilapi.com.br/api/feriados/v1/2026']
    ]
  },
  {
    id: 'camara',
    nome: 'Câmara dos Deputados · dados abertos',
    host: 'dadosabertos.camara.leg.br',
    oque: 'Deputados, partidos, proposições, votações, despesas da cota parlamentar.',
    licenca: 'Livre, citando a Câmara dos Deputados.',
    exemplos: [
      [
        'Deputados em exercício de um estado',
        'https://dadosabertos.camara.leg.br/api/v2/deputados?siglaUf=SP&itens=100'
      ],
      ['Partidos', 'https://dadosabertos.camara.leg.br/api/v2/partidos?itens=100']
    ]
  },
  {
    id: 'senado',
    nome: 'Senado Federal · dados abertos',
    host: 'legis.senado.leg.br',
    oque: 'Senadores em exercício, matérias e votações.',
    licenca: 'Livre, citando o Senado Federal.',
    exemplos: [
      [
        'Senadores em exercício',
        'https://legis.senado.leg.br/dadosabertos/senador/lista/atual.json'
      ]
    ]
  },
  {
    id: 'bm',
    nome: 'Banco Mundial · indicadores',
    host: 'api.worldbank.org',
    oque: 'Comparar o Brasil com outros países: população, PIB, expectativa de vida, CO2, educação.',
    licenca: 'CC BY 4.0, citando o Banco Mundial.',
    exemplos: [
      [
        'Um indicador, um país, últimos anos',
        'https://api.worldbank.org/v2/country/BRA/indicator/SP.POP.TOTL?format=json&per_page=10'
      ],
      [
        'Vários países de uma vez',
        'https://api.worldbank.org/v2/country/BRA;ARG;MEX/indicator/SP.DYN.LE00.IN?format=json&mrv=1'
      ]
    ],
    dicas:
      'Indicadores: SP.POP.TOTL população; NY.GDP.MKTP.CD PIB em US$; NY.GDP.PCAP.CD PIB per capita; SP.DYN.LE00.IN expectativa de vida; EN.GHG.CO2.MT.CE.AR5 emissões de CO2. mrv=N = N anos mais recentes.'
  },
  {
    id: 'meteo',
    nome: 'Open-Meteo · clima e tempo',
    host: 'api.open-meteo.com',
    oque: 'Previsão do tempo, histórico de temperatura e chuva desde 1940 (archive-api) e busca de cidades (geocoding-api).',
    licenca: 'CC BY 4.0, citando Open-Meteo.',
    exemplos: [
      [
        'Achar a latitude/longitude de uma cidade',
        'https://geocoding-api.open-meteo.com/v1/search?name=Recife&count=1&language=pt'
      ],
      [
        'Previsão de 7 dias',
        'https://api.open-meteo.com/v1/forecast?latitude=-8.05&longitude=-34.9&daily=temperature_2m_max,precipitation_sum&timezone=America/Sao_Paulo'
      ],
      [
        'Histórico',
        'https://archive-api.open-meteo.com/v1/archive?latitude=-8.05&longitude=-34.9&start_date=2024-01-01&end_date=2024-12-31&daily=temperature_2m_max&timezone=America/Sao_Paulo'
      ]
    ]
  },
  {
    id: 'wiki',
    nome: 'Wikipédia (fonte secundária)',
    host: 'pt.wikipedia.org',
    oque: 'Contexto e datas. Use só quando não houver fonte oficial, e diga que é a Wikipédia.',
    licenca: 'CC BY-SA 4.0.',
    exemplos: [['Resumo de um artigo', 'https://pt.wikipedia.org/api/rest_v1/page/summary/Recife']]
  }
];

/** Domínios da lista fixa (iguais aos do proxy) */
const HOSTS_FIXOS = [
  ...new Set([
    ...FONTES.map(f => f.host),
    'apisidra.ibge.gov.br',
    'archive-api.open-meteo.com',
    'geocoding-api.open-meteo.com',
    'commons.wikimedia.org'
  ])
];
/** Fontes cadastradas pela pessoa: [{id, nome, host, oque, exemplo}] */
const fontesExtras = () => (Array.isArray(prefs.fontesExtras) ? prefs.fontesExtras : []);
/** O proxy busca nesse domínio? (lista fixa ou segredo DADOS_HOSTS, que o /api/config informa) */
const hostLiberado = (/** @type {string} */ h) => {
  h = String(h || '').toLowerCase();
  const extras = /** @type {string[]} */ ((servidor && servidor.dadosHosts) || []);
  return (
    HOSTS_FIXOS.includes(h) ||
    extras.some(x => x === h || (x.startsWith('*.') && h.endsWith(x.slice(1))))
  );
};
/** @typedef {{id:string, nome:string, host:string, oque:string, licenca:string, exemplos:string[][], dicas?:string, extra?:boolean}} Fonte */
/** Todas as fontes (as fixas e as cadastradas), no formato do catálogo
    @returns {Fonte[]} */
const fontesTodas = () => [
  ...FONTES,
  ...fontesExtras().map(f => ({
    id: f.id,
    nome: f.nome,
    host: f.host,
    oque: f.oque || '',
    licenca: 'Cadastrada por você: confira a licença no site da fonte.',
    exemplos: f.exemplo ? [['Exemplo de endereço', f.exemplo]] : [],
    extra: true
  }))
];
/** Cadastra (ou troca, pelo id) uma fonte extra */
function salvaFonteExtra(/** @type {any} */ f) {
  const l = fontesExtras().filter(x => x.id !== f.id);
  prefs.fontesExtras = [...l, f];
  salvar('pf', prefs);
}
function apagaFonteExtra(/** @type {string} */ id) {
  prefs.fontesExtras = fontesExtras().filter(x => x.id !== id);
  salvar('pf', prefs);
}
/** Domínio de um texto: "https://api.exemplo.gov.br/v1" ou "api.exemplo.gov.br" → "api.exemplo.gov.br" ('' se não for domínio) */
function dominioDe(/** @type {string} */ t) {
  let h = String(t || '')
    .trim()
    .toLowerCase();
  try {
    if (/^https?:\/\//.test(h)) h = new URL(h).hostname;
  } catch {
    return '';
  }
  h = h.replace(/\/.*$/, '').replace(/^\*\./, '');
  return /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(h) ? h : '';
}
/** Link legível: a API da Wikipédia (w/api.php?…titles=X) vira o artigo (wiki/X) */
function urlBonita(/** @type {string} */ u) {
  const m = /^https:\/\/([a-z]{2,3}\.wikipedia\.org)\/w\/api\.php\?.*[?&]titles=([^&]+)/.exec(
    String(u || '')
  );
  return m ? `https://${m[1]}/wiki/${m[2]}` : String(u || '');
}

/** Catálogo em texto para o prompt da IA (as fontes extras só entram se o domínio estiver liberado no proxy). */
function fontesTxt() {
  return fontesTodas()
    .filter(f => !f.extra || hostLiberado(f.host))
    .map(
      f =>
        `### ${f.nome} (${f.host})\n${f.oque}\n` +
        f.exemplos.map(([o, u]) => `- ${o}: ${u}`).join('\n') +
        (f.dicas ? `\n${f.dicas}` : '')
    )
    .join('\n\n');
}

export {
  FONTES,
  HOSTS_FIXOS,
  fontesTxt,
  fontesTodas,
  fontesExtras,
  hostLiberado,
  salvaFonteExtra,
  apagaFonteExtra,
  dominioDe,
  urlBonita
};
