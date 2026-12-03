// OpenLuz Lízu — a janela (plano 17-02). A fila e a conversão moram no processo principal (lizu-main.js);
// aqui só se desenha o que ele manda e se pedem as ações pela ponte window.lizu (app/lizu/preload.js).
const $ = (id) => document.getElementById(id);
const Z = window.lizu;
let E = { fila: [], rodando: false, opcoes: { resolucao: 'manter', som: 'manter', alfa: 'manter', onde: 'lado', pasta: '', trocar: true } };
let sel = null;   // id da linha selecionada
const t0 = new Map();   // id → quando começou a converter (para o "faltam N s")

const mb = (b) => { const x = b / 1e6; return x >= 1000 ? (x / 1000).toFixed(1).replace('.', ',') + ' GB' : (x >= 10 ? Math.round(x) : x.toFixed(1).replace('.', ',')) + ' MB'; };
const nome = (p) => String(p).split(/[\\/]/).pop();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fpsTxt = (f) => (Math.round(f * 100) / 100).toString().replace('.', ',');
// tamanho previsto do preparado: H.264 todo intra em CRF 18 fica perto de 0,6 bit por pixel de cada quadro
const estimativa = (it) => it.saida && it.info ? it.saida.w * it.saida.h * (it.saida.alfa ? 2 : 1) * it.saida.fps * it.info.duracao * 0.6 / 8 : 0;   // com alfa o quadro tem a altura dobrada

function desenha() {
  const o = E.opcoes;
  for (const [id, v] of [['res', o.resolucao], ['som', o.som], ['alfa', o.alfa || 'manter']]) for (const b of $(id).children) b.classList.toggle('on', b.dataset.v === v);
  for (const b of document.querySelectorAll('#res button, #som button, #alfa button')) b.disabled = E.rodando;
  $('onde').value = o.onde; $('onde').disabled = E.rodando; $('troca').checked = o.trocar !== false;
  $('pastaNota').textContent = o.onde === 'pasta' ? (o.pasta ? 'Pasta: ' + o.pasta : 'Escolha a pasta.') : '';
  $('resNota').textContent = { manter: 'Fica do tamanho original (até 4096 px, o maior que a placa toca). 4K pesa 4 vezes mais que 1080p para tocar.', '1080p': 'Maiores que 1080p descem para 1080p; os menores ficam como estão.', '720p': 'Tudo desce para 720p: mais leve, bom para PC fraco ou projetor de 720p.' }[o.resolucao];
  const nAlfa = E.fila.filter(it => it.info && it.info.alfa).length;
  $('alfaNota').textContent = (nAlfa ? nAlfa + (nAlfa > 1 ? ' vídeos da fila têm' : ' vídeo da fila tem') + ' fundo transparente. ' : '') + ((o.alfa || 'manter') === 'manter' ? 'Manter: sai nome.alfa.proj.mp4, que o OpenLuz toca com o fundo transparente (o arquivo tem a altura dobrada: cor em cima, recorte embaixo).' : 'Tirar: o fundo transparente vira preto.');
  $('alfaNota').className = 'nota';

  const tb = $('fila'); tb.textContent = '';
  $('vazia').style.display = E.fila.length ? 'none' : '';
  for (const it of E.fila) {
    const tr = tb.insertRow(); tr.dataset.id = it.id; if (it.id === sel) tr.className = 'sel';
    tr.onmousedown = () => { sel = it.id; desenha(); };
    tr.ondblclick = () => { if (it.estado === 'pronto') Z.mostrar(it.out); };
    const i = it.info;
    const c0 = tr.insertCell(); c0.className = 'nome'; c0.title = it.path;
    c0.innerHTML = esc(nome(it.path)) + '<span class="sub">' + (!i ? 'lendo…' : i.erro ? '—' : Math.round(i.duracao * 10) / 10 + ' s · ' + fpsTxt(i.fps) + ' qps · ' + esc(i.codec) + (i.alfa ? ' · <span class="alfa">transparente</span>' : '') + (i.hdr ? ' · HDR' : '') + (i.entrelacado ? ' · entrelaçado' : '')) + '</span>';
    const wO = i && !i.erro ? ((i.rotacao === 90 || i.rotacao === 270) ? i.h + '×' + i.w : i.w + '×' + i.h) : '';
    tr.insertCell().innerHTML = wO + '<span class="sub">' + mb(it.size) + '</span>';
    const c2 = tr.insertCell();
    if (it.ja) c2.innerHTML = '<span class="st-ja">já está preparado</span>';
    else if (it.estado === 'pronto') c2.innerHTML = '<span class="st-ok">Pronto</span>';
    else if (it.estado === 'erro') c2.innerHTML = '<span class="st-erro">Não deu</span><span class="erro">' + esc(it.erro || '') + '</span>';
    else if (it.estado === 'pulado') c2.innerHTML = '<span class="st-ja">pulado (já existia)</span>';
    else if (it.estado === 'convertendo') {
      if (!t0.has(it.id)) t0.set(it.id, performance.now());
      const p = it.prog || 0, gasto = (performance.now() - t0.get(it.id)) / 1000, falta = p > 0.03 ? Math.ceil(gasto * (1 - p) / p) : null;
      c2.innerHTML = '<div class="prog fundo"><i style="width:' + Math.round(p * 100) + '%"></i></div><span class="sub">' + Math.round(p * 100) + ' %' + (falta != null ? ' · faltam ' + falta + ' s' : '') + '</span>';
    } else c2.innerHTML = '<span class="st-fila">' + (i ? 'Na fila' : 'lendo…') + '</span>';
    const c3 = tr.insertCell();
    if (it.ja) c3.innerHTML = '<span class="sub">pulado</span>';
    else if (it.estado === 'pronto') c3.innerHTML = (it.w || '') + '×' + (it.alfa ? (it.h || 0) / 2 + ' <span class="alfa">+ alfa</span>' : (it.h || '')) + '<span class="sub">' + mb(it.depois || 0) + '</span>';
    else if (it.saida) c3.innerHTML = it.saida.w + '×' + it.saida.h + (it.saida.alfa ? ' <span class="alfa">+ alfa</span>' : '') + '<span class="sub">~ ' + mb(estimativa(it)) + '</span>';
    const c4 = tr.insertCell();
    if (it.estado !== 'convertendo') { const b = document.createElement('button'); b.className = 'tira'; b.textContent = 'Remover da fila'; b.title = 'Tira este vídeo da lista. O arquivo não é apagado.'; b.setAttribute('aria-label', 'Remover ' + nome(it.path) + ' da fila'); b.onclick = (e) => { e.stopPropagation(); Z.remover([it.id]); }; c4.appendChild(b); }
  }
  const vai = E.fila.filter(it => !it.ja && it.estado !== 'erro'), feitos = vai.filter(it => it.estado === 'pronto');
  const orig = vai.reduce((a, it) => a + it.size, 0), total = vai.reduce((a, it) => a + (it.estado === 'pronto' ? it.depois || 0 : estimativa(it)), 0);
  const erros = E.fila.filter(it => it.estado === 'erro').length;
  $('resumo').textContent = vai.length ? (feitos.length === vai.length ? 'Tudo pronto. ' : feitos.length + ' de ' + vai.length + ' prontos. ') + 'De ' + mb(orig) + ' para ' + (feitos.length === vai.length ? '' : '~ ') + mb(total) + '.' + (erros ? ' ' + erros + ' não deu.' : '') : (erros ? erros + ' não deu.' : 'Nada para preparar.');
  const temFila = E.fila.some(it => it.estado === 'espera');
  $('go').textContent = E.rodando ? 'Pausar' : 'Preparar todos';
  $('go').disabled = !E.rodando && !temFila;
  disco();
}
let ultDisco = 0;
async function disco() {
  if (performance.now() - ultDisco < 2000) return; ultDisco = performance.now();
  const o = E.opcoes, alvo = o.onde === 'pasta' && o.pasta ? o.pasta : (E.fila[0] ? E.fila[0].path.replace(/[\\/][^\\/]*$/, '') : '');
  const livre = await Z.disco(alvo);
  const un = (alvo.match(/^[A-Za-z]:/) || ['C:'])[0].toUpperCase();
  $('disco').textContent = livre >= 0 ? (livre / 1e9 >= 1 ? Math.round(livre / 1e9) + ' GB' : Math.round(livre / 1e6) + ' MB') + ' livres em ' + un : '';
}

// ---------- ações ----------
const adicionar = async (tipo) => { const c = await Z.escolher(tipo); if (c.length) await Z.adicionar(c); };
const opcao = (o) => Z.opcoes(o);
for (const id of ['res', 'som', 'alfa']) $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; opcao(id === 'res' ? { resolucao: b.dataset.v } : id === 'som' ? { som: b.dataset.v } : { alfa: b.dataset.v }); });
$('onde').onchange = async () => {
  if ($('onde').value === 'pasta') { const c = await Z.escolher('pasta'); if (c.length) opcao({ onde: 'pasta', pasta: c[0] }); else { $('onde').value = 'lado'; opcao({ onde: 'lado' }); } }
  else opcao({ onde: 'lado' });
};
$('troca').onchange = () => opcao({ trocar: $('troca').checked });
$('go').onclick = () => { if (E.rodando) Z.cancelar(); else Z.converter(); };
const fechar = () => { if (!E.rodando) return Z.janela('fechar'); dialogo('Parar e fechar?', 'Ainda há vídeos sendo preparados. Fechar para a conversão do vídeo atual (o original fica como está).', [['Fechar', () => { Z.cancelar(); Z.janela('fechar'); }], ['Continuar', null]]); };
$('fecha').onclick = fechar;
$('btFechar').onclick = fechar; $('btMin').onclick = () => Z.janela('min'); $('btMax').onclick = () => Z.janela('max');
$('barra').ondblclick = (e) => { if (!e.target.closest('button')) Z.janela('max'); };
$('add').onclick = (e) => { e.stopPropagation(); adicionar('arquivos'); };
$('addPasta').onclick = (e) => { e.stopPropagation(); adicionar('pasta'); };
$('solta').onclick = () => adicionar('arquivos');
// arrastar arquivos e pastas: vale em qualquer parte da janela, a área de soltar acende
addEventListener('dragover', (e) => { e.preventDefault(); $('solta').classList.add('sobre'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('solta').classList.remove('sobre'); });
addEventListener('drop', (e) => { e.preventDefault(); $('solta').classList.remove('sobre'); const c = [...e.dataTransfer.files].map(f => Z.caminhoDe(f)).filter(Boolean); if (c.length) Z.adicionar(c); });
addEventListener('keydown', (e) => {
  if (e.key === 'Delete' && sel != null) { const it = E.fila.find(x => x.id === sel); if (it && it.estado !== 'convertendo') Z.remover([sel]); }
  if (e.key === 'Escape') fechaMenu();
});
addEventListener('blur', () => document.body.classList.add('fora')); addEventListener('focus', () => document.body.classList.remove('fora'));

// ---------- menus ----------
const MENUS = {
  arquivo: () => [['Adicionar vídeos...', () => adicionar('arquivos')], ['Abrir pasta...', () => adicionar('pasta')], '-', ['Abrir o OpenLuz', () => Z.abrirOpenLuz()], '-', ['Sair', fechar]],
  editar: () => { const it = E.fila.find(x => x.id === sel); return [['Remover da fila', () => Z.remover([sel]), !it || it.estado === 'convertendo', 'Del'], ['Limpar os prontos', () => Z.limparProntos(), !E.fila.some(x => x.estado === 'pronto' || x.estado === 'pulado')]]; },
  fila: () => { const it = E.fila.find(x => x.id === sel); return [['Preparar todos', () => Z.converter(), E.rodando || !E.fila.some(x => x.estado === 'espera')], ['Pausar', () => Z.cancelar(), !E.rodando], '-', ['Mostrar o preparado na pasta', () => Z.mostrar(it.out), !it || it.estado !== 'pronto']]; },
  ajuda: () => [['Sobre o OpenLuz Lízu', sobre]],
};
let aberto = null;
function fechaMenu() { $('menus').textContent = ''; for (const s of document.querySelectorAll('#menu span')) s.classList.remove('aberto'); aberto = null; }
function abreMenu(span) {
  fechaMenu(); aberto = span.dataset.m; span.classList.add('aberto');
  const r = span.getBoundingClientRect(), m = document.createElement('div'); m.className = 'cai w95'; m.style.left = r.left + 'px'; m.style.top = r.bottom + 'px';
  for (const x of MENUS[aberto]()) {
    if (x === '-') { m.appendChild(document.createElement('hr')); continue; }
    const [txt, fn, dis, tecla] = x, d = document.createElement('div'); d.innerHTML = '<span>' + esc(txt) + '</span><span>' + (tecla || '') + '</span>';
    if (dis) d.className = 'dis'; else d.onclick = () => { fechaMenu(); fn(); };
    m.appendChild(d);
  }
  $('menus').appendChild(m);
}
for (const s of document.querySelectorAll('#menu span')) {
  s.onmousedown = (e) => { e.stopPropagation(); if (aberto === s.dataset.m) fechaMenu(); else abreMenu(s); };
  s.onmouseenter = () => { if (aberto && aberto !== s.dataset.m) abreMenu(s); };
}
addEventListener('mousedown', (e) => { if (aberto && !e.target.closest('.cai')) fechaMenu(); });

// ---------- caixa de diálogo Windows 95 ----------
const ICONE_INFO = '<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="#fff" stroke="#000"/><rect x="14" y="13" width="4" height="11" fill="#000080"/><rect x="14" y="7" width="4" height="4" fill="#000080"/></svg>';
function dialogo(titulo, texto, botoes) {
  const cobre = document.createElement('div'); cobre.className = 'cobre';
  cobre.innerHTML = '<div class="dlg w95"><div class="barra-tit"><span>' + esc(titulo) + '</span><span class="sp"></span><button class="bt-tit fechar" aria-label="Fechar"><svg viewBox="0 0 16 14"><path d="M4 3h2v1H4zM10 3h2v1h-2zM5 4h2v1H5zM9 4h2v1H9zM6 5h4v1H6zM7 6h2v1H7zM6 7h4v1H6zM5 8h2v1H5zM9 8h2v1H9zM4 9h2v1H4zM10 9h2v1h-2z"/></svg></button></div><div class="corpo">' + ICONE_INFO + '<div>' + texto + '</div></div><div class="botoes"></div></div>';
  const fecha = () => cobre.remove();
  cobre.querySelector('.bt-tit').onclick = fecha;
  for (const [t, fn] of botoes) { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { fecha(); if (fn) fn(); }; cobre.querySelector('.botoes').appendChild(b); }
  document.body.appendChild(cobre); cobre.querySelector('.botoes button').focus();
}
function sobre() {
  dialogo('Sobre o OpenLuz Lízu', '<p><b>OpenLuz Lízu</b></p><p>Prepara os vídeos para rodarem lisos indo e voltando no OpenLuz: regrava cada quadro inteiro (H.264 todo intra), como o Alley faz com o DXV.</p><p>O original nunca é apagado. O preparado fica ao lado, com o nome terminado em .proj.mp4.</p>', [['OK', null]]);
}

// ---------- estado ----------
Z.aoMudar((d) => { E = d; for (const it of E.fila) if (it.estado !== 'convertendo') t0.delete(it.id); desenha(); });
Z.estado().then((d) => { E = d; desenha(); });
