// Destino do Autopilot do clipe igual no botão direito e no painel (plano 12-32), com cliques de verdade (CDP Input).
// Programa aberto: node tools/compare/abre-dev.mjs 9333.   Uso: node tools/destino-check.mjs
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), FF = path.join(HERE, 'ffmpeg', 'ffmpeg.exe'), IMG = path.join(os.tmpdir(), 'openluz-destino.png');
execFileSync(FF, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x180', '-frames:v', '1', IMG]);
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
const ORDEM = ['Seguir a camada', 'Próximo', 'Anterior', 'Ao acaso', 'Casa específica…', 'Parar'];

try {
  const li = await ev(`for (const d of document.querySelectorAll('.dlgOver')) d.remove(); const li = S.layers.length - 1; P.eject(li); for (let c = 0; c < S.layers[li].clips.length; c++) if (S.layers[li].clips[c]) P.clearCell(li, c);
    await P.putPath(li, 0, ${JSON.stringify(IMG.replace(/\\/g, '/'))}, 'foto.png'); S.layers[li].clips[0].ap = { mode: 'layer', l: 0, c: 0, dur: 'clip', secs: 5 }; P.render(); return li;`);
  const cel = `document.querySelector('#grid .cell[data-layer="${li}"][data-col="0"] .nm')`;
  // botão direito na casa › Destino (autopilot)
  await clica(cel, 'right'); await passa(item('Destino (autopilot)'));
  const menu = await ev(`const subs = [...document.querySelectorAll('.menuLayer')]; const ult = subs[subs.length - 1]; return { itens: [...ult.querySelectorAll('.mi .lb')].map(e => e.textContent).slice(-6), antes: [...ult.querySelectorAll('.mi .lb')].map(e => e.textContent).slice(-7, -6)[0], velho: !![...document.querySelectorAll('.menuLayer .mi .lb')].find(e => e.textContent === 'Alvo (autopilot)'), marcado: [...ult.querySelectorAll('.mi')].filter(m => /check|on/.test(m.className) || /✓/.test(m.textContent)).map(m => m.querySelector('.lb').textContent) };`);
  confere('botão direito: "Destino (autopilot)" com as seis opções na ordem do painel', menu.itens.join('|') === ORDEM.join('|') && menu.antes !== 'Desconhecido' && !menu.velho, JSON.stringify(menu));
  // Casa específica… pelo menu: marca o destino e o painel do clipe mostra Camada e Coluna
  await clica(item('Casa específica…')); await ev(`await W(300); return 1;`);
  const depois = await ev(`const c = S.layers[${li}].clips[0]; const rot = [...document.querySelectorAll('#clipPan .prow .pl')].map(e => e.textContent); const sel = [...document.querySelectorAll('#clipPan .prow')].find(r => r.querySelector('.pl') && r.querySelector('.pl').textContent === 'Destino'); return { mode: c.ap.mode, aba: P.panels.tab, camada: rot.includes('Camada'), coluna: rot.includes('Coluna'), opcoes: sel ? [...sel.querySelectorAll('option')].map(o => o.textContent) : [] };`);
  confere('Casa específica… marca o destino e o painel mostra Camada e Coluna', depois.mode === 'cell' && depois.aba === 'clip' && depois.camada && depois.coluna, JSON.stringify(depois));
  confere('painel: Destino com as mesmas opções (Seguir a camada…)', depois.opcoes.join('|') === ORDEM.map(t => t.replace('…', '')).join('|'), depois.opcoes.join('|'));
  // de volta para Seguir a camada pelo menu; o valor guardado continua 'layer'
  await clica(cel, 'right'); await passa(item('Destino (autopilot)')); await clica(item('Seguir a camada'));
  const volta = await ev(`await W(200); return S.layers[${li}].clips[0].ap.mode;`);
  confere('Seguir a camada guarda o mesmo valor de antes (layer)', volta === 'layer', volta);
  await ev(`P.clearCell(${li}, 0); P.render(); return 1;`);
} catch (e) { confere('bateria', false, String(e.message || e).slice(0, 200)); }
ws.close();
console.log(`${ok} OK, ${ruim} falha(s)`); process.exit(ruim ? 1 : 0);
