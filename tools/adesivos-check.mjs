// Efeito Adesivos (plano 21-02): PNGs presos na cara, olhos, boca e mão. Mouse e teclado REAIS pelo CDP.
// Imagem de prova: tools/compare/clips/adesivos-prova.jpg (quadro 300 de "Alphabets - Ghanaian Sign Language", Wikimedia
// Commons, CC0): um rosto e a mão direita levantada. Os pontos de referência saíram da prova em Python
// (tools/adesivos/prova-pontos.py, 21-01) sobre o mesmo quadro em 640×360.
// Uso: node tools/adesivos-check.mjs [imagem]   (OpenLuz aberto com --remote-debugging-port=9333; ou pela baterias.mjs)
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = path.resolve(process.argv[2] || path.join(raiz, 'tools/compare/clips/adesivos-prova.jpg')).replace(/\\/g, '/');
const REF = { olhoD: [0.4523, 0.3177], olhoE: [0.5086, 0.3183], nariz: [0.4814, 0.3743], boca: [0.4806, 0.4143], cara: [0.4788, 0.3534], maoD: [0.3825, 0.5475] };
const base = 'http://127.0.0.1:' + (process.env.PROJ_CDP || 9333);
const page = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz');
if (!page) { console.error('janela do OpenLuz não achada'); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const waits = new Map(); const erros = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === 'Runtime.exceptionThrown') erros.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); if (d.id && waits.has(d.id)) { waits.get(d.id)(d); waits.delete(d.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; waits.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable'); await send('Emulation.setFocusEmulationEnabled', { enabled: true });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const mouse = (type, x, y, b = 1) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : (type === 'mousePressed' ? 1 : b), clickCount: 1 });
const quem = (x, y) => ev(`(() => { const e = document.elementFromPoint(${x}, ${y}); return e ? e.tagName + '.' + e.className + ' «' + (e.textContent || '').slice(0, 20) + '»' : null; })()`);
const click = async (x, y) => { if (process.env.QUEM) console.log('   clique em', Math.round(x), Math.round(y), await quem(x, y)); await mouse('mouseMoved', x, y, 0); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); await wait(250); };
const arrasta = async (x0, y0, x1, y1) => { await mouse('mouseMoved', x0, y0, 0); await mouse('mousePressed', x0, y0); for (let i = 1; i <= 8; i++) { await mouse('mouseMoved', x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8, 1); await wait(20); } await mouse('mouseReleased', x1, y1); await wait(300); };
const tecla = async (k, code, vk, mods = 0) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, modifiers: mods, windowsVirtualKeyCode: vk }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, modifiers: mods, windowsVirtualKeyCode: vk }); await wait(300); };
let falhas = 0, n = 0;
const check = (nome, ok, extra = '') => { n++; if (!ok) falhas++; console.log((ok ? 'OK    ' : 'FALHA ') + nome + (extra ? '  — ' + extra : '')); };
const P = 'window.projecionista', FX = `${P}.state.layers[0].fx.find(f => f.id === 'adesivos')`;
// centro de um elemento do painel (rolado para a vista); sel: seletor CSS dentro de #leftPan ou do documento
const onde = (expr, rola = true) => ev(`(async () => { const e = ${expr}; if (!e) return null; if (${rola}) e.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise(r => setTimeout(r, 120)); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, l: r.x }; })()`);
const lista = () => ev(`(${FX} || { adesivos: [] }).adesivos.map(a => a.nome + '@' + a.preso + (a.visivel === false ? '(oculto)' : ''))`);
const info = () => ev(`(() => { const f = ${FX}; if (!f || !f._adInfo) return null; const [W, H] = f._adWH; const a = {}; for (const [k, v] of Object.entries(f._adInfo.anc)) if (!v.perdido) a[k] = [v.x / W, v.y / H, v.w / W]; return { rostos: f._adInfo.rostos, maos: f._adInfo.maos, anc: a, itens: (f._adItens || []).map(i => [i.x, i.y, i.w, i.a]), W, H }; })()`);
const ate = async (cond, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const s = await info(); if (s && cond(s)) return s; await wait(200); } return await info(); };
// foto da saída, 192×108, para comparar trechos
const foto = () => ev(`(() => { const c = document.createElement('canvas'); c.width = 192; c.height = 108; const x = c.getContext('2d'); x.drawImage(${P}.engine.canvas, 0, 0, 192, 108); return Array.from(x.getImageData(0, 0, 192, 108).data); })()`);
const difEm = (a, b, fx, fy, r = 6) => { let s = 0, k = 0; const cx = Math.round(fx * 192), cy = Math.round(fy * 108); for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) { if (x < 0 || y < 0 || x >= 192 || y >= 108) continue; const i = (y * 192 + x) * 4; s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); k += 3; } return s / k; };
const px640 = (a, b) => Math.hypot((a[0] - b[0]) * 640, (a[1] - b[1]) * 360);

// preparo: a imagem de prova na camada 1, casa 2, no ar; camada selecionada, aba Camada
await ev(`(async () => { const p = ${P}, L = p.state.layers[0]; p.menubar.close(); document.querySelectorAll('.dlg, .dlgOver').forEach(d => d.remove()); L.fx = []; if (!L.clips[1] || L.clips[1].path !== ${JSON.stringify(abs)}) await p.putPath(0, 1, ${JSON.stringify(abs)}, ${JSON.stringify(path.basename(abs))}); p.trigger(0, 1); p.state.selLayer = 0; p.panels.tab = 'layer'; p.render(); return 1; })()`);
await wait(1500);
const semFx = await foto();
// sem o efeito: o detector não é chamado
{ const n0 = await ev(`import('./adesivos.js').then(m => m.stats.n + m.stats.porSeg)`); await wait(1200); const n1 = await ev(`import('./adesivos.js').then(m => m.stats.n + m.stats.porSeg)`); check('sem o efeito, nada roda (nenhum pedido ao detector)', n0 === 0 && n1 === 0, n0 + ' → ' + n1); }
// 1. põe o efeito (como a lista de efeitos faz) e o painel aparece vazio
await ev(`(() => { const p = ${P}, def = p.EFFECTS.find(e => e.id === 'adesivos'), params = {}; for (const q of def.params) params[q.key] = q.def; p.state.layers[0].fx.push({ id: 'adesivos', params, bypass: false, anim: {} }); p.render(); return 1; })()`);
await wait(500);
check('o efeito Adesivos está na lista de efeitos', await ev(`!!${P}.EFFECTS.find(e => e.id === 'adesivos' && e.name === 'Adesivos')`));
check('o painel mostra a lista vazia com Exemplos e + PNG', await ev(`!!document.querySelector('#leftPan .adcab') && /Nenhum adesivo/.test(document.querySelector('#leftPan .adlista').textContent) && [...document.querySelectorAll('#leftPan .adcab button')].map(b => b.textContent).join('|') === 'Exemplos ▾|+ PNG'`));
// 2. Exemplos ▾ → Óculos, com o mouse
{ const b = await onde(`[...document.querySelectorAll('#leftPan .adcab button')][0]`); await click(b.x, b.y); }
check('Exemplos abre o menu com os 6 adesivos', await ev(`document.querySelectorAll('.admenu button').length === 6`));
{ const b = await onde(`document.querySelector('.admenu button[data-ex="oculos.png"]')`); await click(b.x, b.y); }
check('escolher Óculos põe o adesivo preso nos dois olhos', JSON.stringify(await lista()) === '["Óculos@olhos"]', JSON.stringify(await lista()));
check('o menu fecha', await ev(`!document.querySelector('.admenu')`));
check('o painel do adesivo tem Preso em, Tamanho, Para o lado, Para cima, Giro, Opacidade, Gira junto, Se perder o ponto', await ev(`(() => { const t = [...document.querySelectorAll('#leftPan .pl')].map(e => e.textContent.trim()); return ['Preso em', 'Tamanho', 'Para o lado', 'Para cima', 'Giro', 'Opacidade', 'Gira junto', 'Se perder o ponto'].every(x => t.includes(x)); })()`));
// 3. acha o rosto e a mão, nos lugares da prova
let s = await ate(s => s.rostos >= 1 && s.anc.olhos, 25000);
check('acha 1 rosto e, sem adesivo na mão, não procura mãos', s && s.rostos === 1 && s.maos === 0, s ? s.rostos + ' rosto, ' + s.maos + ' mão' : 'nada em 25 s: ' + JSON.stringify(await ev(`import('./adesivos.js').then(m => { const e = ${P}.engine, f = ${FX}; let prog = 'ok'; try { e.fxProgram(${P}.EFFECTS.find(d => d.id === 'adesivos')); } catch (x) { prog = String(x).slice(0, 300); } return { prog, on: ${P}.state.layers[0].on, clip: !!${P}.state.layers[0].clips[1], fx: ${P}.state.layers[0].fx.map(f => f.id + (f.bypass ? '(bypass)' : '')), vistos: e.adVistos ? e.adVistos.size : -1, pedir: f._adPedir, rd: !!f._adRd, wh: f._adWH, err: m.stats.err, n: m.stats.n, itens: (f._adItens || []).length }; })`)));
if (!s) { console.log(`\n${n - falhas}/${n} COM FALHAS`); process.exit(1); }
if (s) {
  await wait(1200); s = await info();
  for (const k of ['olhoD', 'olhoE', 'nariz', 'boca']) { const d = s.anc[k] ? px640(s.anc[k], REF[k]) : 999; check(`ponto ${k} a até 8 px da prova (640×360)`, d <= 8, d.toFixed(1) + ' px'); }
  const it = s.itens[0], d = it ? px640(it, [(REF.olhoD[0] + REF.olhoE[0]) / 2, (REF.olhoD[1] + REF.olhoE[1]) / 2]) : 999;
  check('os óculos ficam no meio dos olhos', d <= 8, d.toFixed(1) + ' px');
  const com = await foto(); const dOlho = difEm(semFx, com, it[0], it[1]), dLonge = difEm(semFx, com, 0.9, 0.85);
  check('a imagem muda nos olhos e não muda longe deles', dOlho > 8 && dLonge < 1, 'olhos ' + dOlho.toFixed(1) + ', longe ' + dLonge.toFixed(2));
}
// 5. Preso em → Mão dir., com o mouse
{ const b = await onde(`[...document.querySelectorAll('#leftPan .seg.quebra button')].find(b => b.textContent === 'Mão dir.')`); await click(b.x, b.y); }
check('Preso em Mão dir. muda o lugar', JSON.stringify(await lista()) === '["Óculos@maoD"]');
s = await ate(s => s.itens[0] && px640(s.itens[0], REF.maoD) < 20, 10000);
check('o adesivo vai para a mão', s && s.itens[0] && px640(s.itens[0], REF.maoD) <= 8, s && s.itens[0] ? px640(s.itens[0], REF.maoD).toFixed(1) + ' px' : '');
s = await ate(s => s.maos >= 1 && s.anc.maoD, 8000);
{ const d = s && s.anc.maoD ? px640(s.anc.maoD, REF.maoD) : 999; check('com adesivo na mão, acha a mão, a até 8 px da prova', d <= 8, s ? s.maos + ' mão, ' + d.toFixed(1) + ' px' : ''); }
check('a mão levantada é a direita da pessoa', !!(s && s.anc.maoD && !s.anc.maoE));
// 4. Lado "Como na imagem" troca esquerdo e direito
await ev(`(() => { ${FX}.params.lado = 1; return 1; })()`); s = await ate(s => !!s.anc.maoE, 3000);
check('Esquerdo/direito "Como na imagem": a mesma mão vira a esquerda e os olhos trocam', !!s.anc.maoE && !s.anc.maoD && px640(s.anc.olhoE, REF.olhoD) <= 8, JSON.stringify(Object.keys(s.anc)));
await ev(`(() => { ${FX}.params.lado = 0; return 1; })()`); await wait(800);
{ const b = await onde(`[...document.querySelectorAll('#leftPan .seg.quebra button')].find(b => b.textContent === 'Os dois olhos')`); await click(b.x, b.y); }
// 6. Tamanho pelo mouse, e Ctrl+Z volta
{
  const r = await onde(`[...document.querySelectorAll('#leftPan .prow')].find(x => x.querySelector('.pl')?.textContent.trim() === 'Tamanho')?.querySelector('.bar')`);
  const t0 = await ev(`${FX}.adesivos[0].tam`); await arrasta(r.l + r.w * 0.21, r.y, r.l + r.w * 0.6, r.y);
  const t1 = await ev(`${FX}.adesivos[0].tam`);
  check('arrastar Tamanho aumenta o adesivo', t1 > t0 + 1, t0 + ' → ' + t1);
  s = await info(); check('o desenho acompanha o Tamanho', s.itens[0] && Math.abs(s.itens[0][2] / s.anc.olhos[2] - t1) < 0.02);
  await tecla('z', 'KeyZ', 90, 2); await wait(300);
  const t2 = await ev(`${FX}.adesivos[0].tam`); check('Ctrl+Z desfaz o Tamanho', Math.abs(t2 - t0) < 0.001, t1 + ' → ' + t2);
}
// 7. segundo adesivo e ordem: o de cima fica na frente; arrastar pela ⋮⋮ troca
{ const b = await onde(`[...document.querySelectorAll('#leftPan .adcab button')][0]`); await click(b.x, b.y); const c = await onde(`document.querySelector('.admenu button[data-ex="bigode.png"]')`); await click(c.x, c.y); }
check('Bigode entra no topo da lista', JSON.stringify(await lista()) === '["Bigode@boca","Óculos@olhos"]', JSON.stringify(await lista()));
await wait(500); s = await info();
check('o de cima da lista é desenhado por último (na frente)', s.itens.length === 2 && px640(s.itens[1], REF.boca) < 40 && px640(s.itens[0], REF.boca) > 10);
{ const a = await onde(`document.querySelectorAll('#leftPan .adlista li[data-id] .pega')[0]`), b = await onde(`document.querySelectorAll('#leftPan .adlista li[data-id]')[1]`, false); await arrasta(a.x, a.y, a.x, b.y + b.h * 0.4); }
check('arrastar a ⋮⋮ do Bigode para baixo troca a ordem', JSON.stringify(await lista()) === '["Óculos@olhos","Bigode@boca"]', JSON.stringify(await lista()));
await wait(300); s = await info(); check('a ordem do desenho acompanha', s.itens.length === 2 && px640(s.itens[0], REF.boca) < 40);
if (process.env.FOTO) {   // foto do painel (pelo CDP), para comparar com a maquete
  { const u = await ev(`(() => { const c = document.createElement('canvas'); c.width = 960; c.height = 540; c.getContext('2d').drawImage(${P}.engine.canvas, 0, 0, 960, 540); return c.toDataURL('image/png'); })()`); (await import('node:fs')).writeFileSync(process.env.FOTO.replace(/\.png$/, '-saida.png'), Buffer.from(u.split(',')[1], 'base64')); }
  await ev(`(() => { const pan = document.getElementById('leftPan').closest('.pan'); pan.dataset.foto = pan.getAttribute('style') || ''; pan.style.cssText += ';position:fixed;left:0;top:0;height:880px;width:380px;z-index:99999;'; return 1; })()`); await wait(400);
  const r = await ev(`(() => { const c = document.querySelector('#leftPan .adcab'); c.scrollIntoView({ block: 'nearest', behavior: 'instant' }); const a = c.getBoundingClientRect(), b = [...document.querySelectorAll('#leftPan .adnota')].pop().getBoundingClientRect(), pan = document.getElementById('leftPan').getBoundingClientRect(); return { x: pan.x + scrollX, y: Math.max(pan.y, a.y - 30) + scrollY, width: pan.width, height: Math.min(pan.bottom, b.bottom + 8) - Math.max(pan.y, a.y - 30), dbg: [a.y, b.bottom, pan.y, pan.bottom, scrollY] }; })()`);
  console.log('   foto', JSON.stringify(r)); const { dbg, ...cl } = r; const f = await send('Page.captureScreenshot', { format: 'png', clip: { ...cl, scale: 1.5 } }); (await import('node:fs')).writeFileSync(process.env.FOTO, Buffer.from(f.result.data, 'base64')); await ev(`(() => { const pan = document.getElementById('leftPan').closest('.pan'); pan.setAttribute('style', pan.dataset.foto); delete pan.dataset.foto; return 1; })()`); await wait(400);
}
// 8. olho esconde, ✕ tira
{ const b = await onde(`document.querySelectorAll('#leftPan .adlista li[data-id] .olho')[1]`); await click(b.x, b.y); }
await wait(300); s = await info();
check('👁 esconde o Bigode (só os óculos são desenhados)', JSON.stringify(await lista()) === '["Óculos@olhos","Bigode@boca(oculto)"]' && s.itens.length === 1);
// 9. salvar e abrir: a lista atravessa o JSON; copiar o efeito leva uma lista própria
const rt = await ev(`(async () => { const j = ${P}.serialize(); const o = JSON.parse(j); const f = o.layers[0].fx.find(f => f.id === 'adesivos'); return { lista: f.adesivos.map(a => a.nome + '@' + a.preso + ':' + a.arq), internos: Object.keys(f).filter(k => k[0] === '_') }; })().catch(e => ({ erro: String(e) }))`);
check('salvar guarda a lista (nome, lugar e arquivo) sem os campos internos', rt.lista && rt.lista.join('|') === 'Óculos@olhos:exemplo:oculos.png|Bigode@boca:exemplo:bigode.png' && rt.internos.length === 0, JSON.stringify(rt));
check('copiar o efeito leva uma lista própria', await ev(`import('./effects.js').then(m => { const f = ${FX}, c = m.cloneFx(f); c.adesivos[0].tam = 3; return c.adesivos !== f.adesivos && f.adesivos[0].tam !== 3 && c.adesivos.length === 2; })`));
// 10. PNG que sumiu do disco fica marcado
await ev(`import('./adesivos.js').then(m => { ${FX}.adesivos.push(m.novoAdesivo({ nome: 'sumiu', arq: 'C:/nao-existe/sumiu.png' })); ${P}.render(); return 1; })`);
await wait(1200); await ev(`(${P}.render(), 1)`); await wait(200);
check('PNG que não existe fica riscado na lista e não derruba nada', await ev(`!!document.querySelector('#leftPan .adlista li.falta') && /sumiu\\.png/.test(document.querySelector('#leftPan .adlista li.falta').title)`));
{ const b = await onde(`document.querySelector('#leftPan .adlista li.falta .tira')`); await click(b.x, b.y); }
check('✕ tira o adesivo', JSON.stringify(await lista()) === '["Óculos@olhos","Bigode@boca(oculto)"]');
// 11. quadros por segundo com o efeito
{ const f0 = await ev(`${P}.frames()`), t0 = Date.now(); await wait(4000); const q = (await ev(`${P}.frames()`) - f0) / ((Date.now() - t0) / 1000); const ms = await ev(`import('./adesivos.js').then(m => m.stats.ms)`);
  check('com o efeito o programa segue a pelo menos 28 quadros/s', q >= 28, q.toFixed(1) + ' qps, detector ' + ms.toFixed(1) + ' ms'); }
// 12. tirar o efeito: o detector para
await ev(`(() => { const L = ${P}.state.layers[0]; L.fx = L.fx.filter(f => f.id !== 'adesivos'); ${P}.render(); return 1; })()`); await wait(1500);
{ const a = await ev(`import('./adesivos.js').then(m => m.stats.n)`); await wait(1200); const b = await ev(`import('./adesivos.js').then(m => m.stats.n)`); check('sem o efeito de novo, o detector para', b === a || b === 0, a + ' → ' + b); }
check('nenhum erro de JavaScript', erros.length === 0, erros.slice(0, 3).join(' / '));
await ev(`(() => { const p = ${P}; p.clearCell(0, 1); p.render(); return 1; })()`);
console.log(`\n${n - falhas}/${n} ${falhas ? 'COM FALHAS' : 'APROVADO'}`);
ws.close(); process.exit(falhas ? 1 : 0);
