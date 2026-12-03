// Autopilot com CASA e "Começar do", e vários clipes selecionados mudando juntos (plano 12-31), com cliques de verdade (CDP Input).
// Programa recém-aberto: node tools/compare/abre-dev.mjs 9333.   Uso: node tools/autopilot-varios-check.mjs
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), FF = path.join(HERE, 'ffmpeg', 'ffmpeg.exe'), T = os.tmpdir();
const IMG = path.join(T, 'openluz-ap-foto.png'), V10 = path.join(T, 'openluz-ap-10s.mp4'), V3 = path.join(T, 'openluz-ap-3s.mp4');
execFileSync(FF, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x180', '-frames:v', '1', IMG]);
for (const [f, d] of [[V10, 10], [V3, 3]]) execFileSync(FF, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `testsrc=size=320x180:rate=30:duration=${d}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', f]);
const base = 'http://127.0.0.1:' + (process.env.PROJ_CDP || 9333), wait = (ms) => new Promise(r => setTimeout(r, ms));
const pg = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz');
const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, W = ms => new Promise(r => setTimeout(r, ms)); ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
let ok = 0, ruim = 0; const confere = (nome, passou, obs = '') => { passou ? ok++ : ruim++; console.log((passou ? 'OK    ' : 'FALHA ') + nome + (obs !== '' ? '  [' + obs + ']' : '')); };
const centro = async (expr) => { const p = await ev(`const e = (${expr}); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`); if (!p) throw new Error('não achei: ' + expr); return p; };
const mouse = (type, [x, y], button = 'left') => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: 1 });
const clica = async (expr, button = 'left') => { const p = await centro(expr); for (const t of ['mouseMoved', 'mousePressed', 'mouseReleased']) await mouse(t, p, button); await wait(400); };
const passa = async (expr) => { await mouse('mouseMoved', await centro(expr)); await wait(300); };
const item = (txt) => `[...document.querySelectorAll('.menuLayer .mi')].reverse().find(r => r.querySelector('.lb').textContent === ${JSON.stringify(txt)})`;
const mouseM = (type, [x, y], mod) => send('Input.dispatchMouseEvent', { type, x, y, modifiers: mod, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
const clicaCom = async (expr, mod) => { const p = await centro(expr); for (const t of ['mouseMoved', 'mousePressed', 'mouseReleased']) await mouseM(t, p, mod); await wait(400); };
const CTRL = 2, SHIFT = 8;
const tecla = async (key, code, vk) => { for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk }); await wait(400); };
const segBtn = (pan, rotulo, txt) => `[...document.querySelectorAll('#${pan} .prow')].find(r => r.querySelector('.pl') && r.querySelector('.pl').textContent === ${JSON.stringify(rotulo)}).querySelector('.seg').querySelector('button:nth-child(' + ([...[...document.querySelectorAll('#${pan} .prow')].find(r => r.querySelector('.pl') && r.querySelector('.pl').textContent === ${JSON.stringify(rotulo)}).querySelectorAll('.seg button')].findIndex(b => b.textContent === ${JSON.stringify(txt)}) + 1) + ')')`;

try {
  const li = await ev(`for (const d of document.querySelectorAll('.dlgOver')) d.remove(); const li = S.layers.length - 1; P.eject(li); for (let c = 0; c < S.layers[li].clips.length; c++) if (S.layers[li].clips[c]) P.clearCell(li, c);
    await P.putPath(li, 0, ${JSON.stringify(IMG.replace(/\\/g, '/'))}, 'foto.png'); await P.putPath(li, 1, ${JSON.stringify(V10.replace(/\\/g, '/'))}, '10s.mp4'); await P.putPath(li, 2, ${JSON.stringify(V3.replace(/\\/g, '/'))}, '3s.mp4'); await P.putPath(li, 3, ${JSON.stringify(IMG.replace(/\\/g, '/'))}, 'foto2.png');
    for (let i = 0; i < 60 && !(S.layers[li].clips[1] && S.layers[li].clips[1].dur && S.layers[li].clips[2] && S.layers[li].clips[2].dur); i++) await W(250);
    for (const c of S.layers[li].clips) if (c) c.ap = { mode: 'layer', l: 0, c: 0, dur: 'clip', secs: 5 };
    S.layers[li].autopilot = { dir: 'off', dur: 'clip', secs: 5, beats: 4, loop: true }; P.render(); return li;`);
  const cel = (c) => `document.querySelector('#grid .cell[data-layer="${li}"][data-col="${c}"]')`, nome = (c) => `document.querySelector('#grid .cell[data-layer="${li}"][data-col="${c}"] .nm')`;
  const estado = () => ev(`const L = S.layers[${li}]; return { sel: document.querySelectorAll('#grid .cell.sel').length, titulo: document.getElementById('clipTitle').textContent, on: L.on, ap: L.clips.slice(0, 4).map(c => c && c.ap ? [c.ap.dur, c.ap.secs, c.ap.loops || 1, c.ap.mode] : null) };`);

  // seleção: nome do 1º, Ctrl+clique no 2º e no 3º (sem pôr no ar)
  await clica(nome(0)); await ev(`P.panels.tab = 'clip'; P.render(); return 1;`);
  await clicaCom(cel(1), CTRL); await clicaCom(cel(2), CTRL);
  let e = await estado();
  confere('Ctrl+clique: três clipes marcados, nada vai para o ar, o painel diz "3 clipes selecionados"', e.sel === 3 && e.on < 0 && e.titulo === '3 clipes selecionados', JSON.stringify(e));
  // painel: Duração → Segundos (pointerdown real no seletor, valor posto no select)
  await clica(`[...document.querySelectorAll('#clipPan .prow')].find(r => r.querySelector('.pl').textContent === 'Duração' && r.querySelector('select')).querySelector('select')`); await tecla('Escape', 'Escape', 27);
  await ev(`const s = [...document.querySelectorAll('#clipPan .prow')].find(r => r.querySelector('.pl').textContent === 'Duração' && r.querySelector('select')).querySelector('select'); s.value = 'fixed'; s.dispatchEvent(new Event('change', { bubbles: true })); await W(300); return 1;`);
  e = await estado();
  confere('painel: Duração "Segundos" vai para os três', e.ap.slice(0, 3).every(a => a[0] === 'fixed') && e.ap[3][0] === 'clip', JSON.stringify(e.ap));
  // botão direito num selecionado: Duração 8 s nos três
  await clica(cel(1), 'right'); await passa(item('Duração (autopilot)')); await clica(item('8 s'));
  e = await estado();
  confere('botão direito: Duração 8 s nos três (o quarto, fora da seleção, fica igual)', e.ap.slice(0, 3).every(a => a[0] === 'fixed' && a[1] === 8) && e.ap[3][1] === 5 && e.sel === 3, JSON.stringify(e));
  await clica(cel(1), 'right'); await passa(item('Duração (autopilot)')); await clica(item('Do clipe'));
  await clica(cel(1), 'right'); await passa(item('Loops')); await clica(item('3 vezes'));
  e = await estado();
  confere('botão direito: Loops 3 nos selecionados', e.ap[1][2] === 3 && e.ap[2][2] === 3 && e.ap[3][2] === 1, JSON.stringify(e.ap));
  await ev(`P.undo(); await W(500); return 1;`); e = await estado();
  confere('Ctrl+Z volta os Loops dos três de uma vez', e.ap[1][2] === 1 && e.ap[2][2] === 1, JSON.stringify(e.ap));
  // clique simples no nome volta a um só; Shift+clique pega a faixa
  await clica(nome(3)); e = await estado();
  confere('clique simples volta a um só', e.sel === 1 && e.titulo !== '3 clipes selecionados', JSON.stringify(e));
  await clica(nome(0)); await clicaCom(cel(2), SHIFT); e = await estado();
  confere('Shift+clique: do 1º ao 3º marcados', e.sel === 3, JSON.stringify(e));
  // Autopilot da camada: CASA e Começar do, com cliques de verdade no painel da camada
  await clica(`document.querySelector('#grid .lh[data-layer="${li}"]') || [...document.querySelectorAll('#grid .lh')][${li}]`); await wait(300);
  await clica(segBtn('leftPan', 'Começar do', 'Primeiro clipe'));
  await ev(`P.trigger(${li}, 2); await W(300); return 1;`);
  await clica(segBtn('leftPan', 'Direção', '▶▶')); e = await estado();
  confere('Começar do "Primeiro clipe": ligar o ▶▶ com o 3º no ar vai para o 1º', e.on === 0, JSON.stringify(e.on));
  await clica(segBtn('leftPan', 'Direção', 'CASA'));
  const linhas = await ev(`return [...document.querySelectorAll('#leftPan .prow .pl')].map(x => x.textContent);`);
  confere('Direção CASA mostra Camada e Coluna', linhas.includes('Camada') && linhas.includes('Coluna'), JSON.stringify(linhas));
  await ev(`const s = [...document.querySelectorAll('#leftPan .prow')].find(r => r.querySelector('.pl').textContent === 'Coluna').querySelector('select'); s.value = '2'; s.dispatchEvent(new Event('change', { bubbles: true })); Object.assign(S.layers[${li}].autopilot, { dur: 'fixed', secs: 1.5 }); P.trigger(${li}, 3); return 1;`);
  const t = await ev(`const L = S.layers[${li}], t0 = performance.now(); while (L.on !== 2 && performance.now() - t0 < 4000) await W(20); return [L.on, +((performance.now() - t0) / 1000).toFixed(2)];`);
  confere('CASA coluna 3: depois de 1,5 s a camada vai para a casa escolhida', t[0] === 2 && t[1] > 1.2 && t[1] < 2.2, JSON.stringify(t));
  await ev(`S.layers[${li}].autopilot.dir = 'off'; P.eject(${li}); P.render(); return 1;`);
  // Delete com três selecionados limpa os três
  await clica(nome(0)); await clicaCom(cel(1), CTRL); await clicaCom(cel(2), CTRL);
  await ev(`document.activeElement && document.activeElement.blur(); return 1;`); await tecla('Delete', 'Delete', 46);
  const sobra = await ev(`return S.layers[${li}].clips.slice(0, 4).map(c => c ? c.name : null);`);
  confere('Delete limpa os três selecionados e deixa o quarto', !sobra[0] && !sobra[1] && !sobra[2] && sobra[3], JSON.stringify(sobra));
  await ev(`P.clearCell(${li}, 3); return 1;`);
  const erros = await ev(`return (window.__projErros || []).length;`).catch(() => 0);
  confere('sem erro no console do programa', !erros, erros);
} catch (err) { confere('a bateria rodou até o fim', false, String(err && err.message || err)); }
ws.close(); console.log(`${ok} OK, ${ruim} falha(s)`); process.exit(ruim ? 1 : 0);
