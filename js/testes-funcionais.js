/* Contrato declarativo de testes funcionais. Não executa JavaScript fornecido pela IA. */
const MAX_TESTES = 8, MAX_PASSOS = 10, MAX_VERIFICACOES = 10;
const ACOES = new Set(['clicar','preencher','marcar','desmarcar','selecionar','pressionar']);
const TIPOS = new Set(['visivel','texto','valor','quantidade','marcado']);
const FENCE = String.fromCharCode(96).repeat(3);
const TECLAS = new Set(['Enter','Escape','Tab','Backspace','Delete','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ']);
function validaTestes(dados) {
  const erros = [];
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return {ok:false,testes:[],erros:['o conteúdo precisa ser um objeto JSON']};
  if (dados.versao !== 1) erros.push('versao precisa ser 1');
  if (!Array.isArray(dados.testes) || dados.testes.length < 1 || dados.testes.length > MAX_TESTES) erros.push('testes precisa ter de 1 a '+MAX_TESTES+' cenários');
  const testes = [];
  for (const [i,t] of (Array.isArray(dados.testes) ? dados.testes : []).entries()) {
    const p = 'teste '+(i+1);
    if (!t || typeof t !== 'object' || Array.isArray(t)) { erros.push(p+': formato inválido'); continue; }
    if (typeof t.nome !== 'string' || !t.nome.trim() || t.nome.length > 100) erros.push(p+': nome ausente ou longo demais');
    if (!Array.isArray(t.passos) || !t.passos.length || t.passos.length > MAX_PASSOS) erros.push(p+': passos precisa ter de 1 a '+MAX_PASSOS+' ações');
    if (!Array.isArray(t.verificar) || !t.verificar.length || t.verificar.length > MAX_VERIFICACOES) erros.push(p+': verificar precisa ter de 1 a '+MAX_VERIFICACOES+' condições');
    const passos = [];
    for (const [k,s] of (Array.isArray(t.passos) ? t.passos : []).entries()) {
      if (!s || !ACOES.has(s.acao) || typeof s.seletor !== 'string' || !s.seletor.trim() || s.seletor.length > 200) { erros.push(p+' passo '+(k+1)+': ação ou seletor inválido'); continue; }
      if (['preencher','selecionar','pressionar'].includes(s.acao) && (typeof s.valor !== 'string' || s.valor.length > 500)) erros.push(p+' passo '+(k+1)+': valor ausente ou longo demais');
      if (s.acao === 'pressionar' && !TECLAS.has(s.valor)) erros.push(p+' passo '+(k+1)+': tecla não permitida');
      passos.push({acao:s.acao,seletor:s.seletor,...(s.valor !== undefined ? {valor:s.valor} : {})});
    }
    const verificar = [];
    for (const [k,v] of (Array.isArray(t.verificar) ? t.verificar : []).entries()) {
      if (!v || !TIPOS.has(v.tipo) || typeof v.seletor !== 'string' || !v.seletor.trim() || v.seletor.length > 200) { erros.push(p+' verificação '+(k+1)+': tipo ou seletor inválido'); continue; }
      if (v.tipo === 'texto' && !['contem','igual'].some(x => typeof v[x] === 'string' && v[x].length <= 500)) erros.push(p+' verificação '+(k+1)+': informe contem ou igual');
      if (v.tipo === 'valor' && (typeof v.igual !== 'string' || v.igual.length > 500)) erros.push(p+' verificação '+(k+1)+': informe igual');
      if (v.tipo === 'quantidade' && (!Number.isInteger(v.igual) || v.igual < 0 || v.igual > 100)) erros.push(p+' verificação '+(k+1)+': quantidade igual deve ser de 0 a 100');
      if (v.tipo === 'marcado' && typeof v.igual !== 'boolean') erros.push(p+' verificação '+(k+1)+': igual deve ser true ou false');
      verificar.push({tipo:v.tipo,seletor:v.seletor,...(v.contem !== undefined ? {contem:v.contem} : {}),...(v.igual !== undefined ? {igual:v.igual} : {})});
    }
    testes.push({nome:String(t.nome || p).slice(0,100),passos,verificar});
  }
  return {ok:erros.length===0,testes,erros};
}
function extraiTestes(texto) {
  const m = new RegExp(FENCE + 'testes[ \\t]*\\n([\\s\\S]*?)\\n?' + FENCE, 'i').exec(String(texto || ''));
  if (!m) return {presente:false,ok:false,testes:[],erros:[]};
  if (m[1].length > 12000) return {presente:true,ok:false,testes:[],erros:['contrato maior que 12.000 caracteres']};
  try { return {presente:true,...validaTestes(JSON.parse(m[1]))}; }
  catch { return {presente:true,ok:false,testes:[],erros:['JSON inválido no bloco testes']}; }
}
const TESTES_TXT = [
  ' Quando criar ou alterar uma interface com comportamento interativo (formulários, botões, navegação, filtros ou dados), ',
  'inclua ao final da resposta um bloco opcional ' + FENCE + 'testes com JSON declarativo (não JavaScript) para validar os principais fluxos que você implementou. ',
  'Formato: {"versao":1,"testes":[{"nome":"Adicionar item","passos":[{"acao":"preencher","seletor":"[data-testid=campo]","valor":"Exemplo"},{"acao":"clicar","seletor":"[data-testid=adicionar]"}],"verificar":[{"tipo":"texto","seletor":"[data-testid=lista]","contem":"Exemplo"}]}]}. ',
  'Ações permitidas: clicar, preencher, marcar, desmarcar, selecionar, pressionar (teclas Enter, Escape, Tab, Backspace, Delete e setas). ',
  'Verificações permitidas: visivel, texto (contem ou igual), valor (igual), quantidade (igual numérico) e marcado (igual booleano). ',
  'Use seletores CSS estáveis, preferencialmente data-testid; limite-se a até 8 cenários, 10 ações e 10 verificações por cenário. ',
  'Teste somente comportamentos implementados e resultados observáveis; não invente controles nem afirme que testou algo sem evidência. ',
  'Se a mudança não tiver comportamento interativo, não inclua o bloco. Nunca inclua código executável dentro do bloco testes.'
].join('');
export {validaTestes,extraiTestes,TESTES_TXT};
