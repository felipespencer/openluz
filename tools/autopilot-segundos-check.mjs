// Duração em segundos e Loops do clipe no Autopilot, no painel e no botão direito (plano 12-29), com cliques de verdade (CDP Input).
// Programa recém-aberto: node tools/compare/abre-dev.mjs 9333.   Uso: node tools/autopilot-segundos-check.mjs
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
// tempos de troca da camada: dispara a coluna c e anota quando L.on muda
const trocas = (li, c, n, max) => ev(`const L = S.layers[${li}]; P.eject(${li}); await W(300); P.trigger(${li}, ${c}); const t0 = performance.now(), out = []; let on = L.on;
  while (out.length < ${n} && performance.now() - t0 < ${max}) { await W(20); if (L.on !== on) { on = L.on; out.push([on, +((performance.now() - t0) / 1000).toFixed(2)]); } } return out;`);

try {
  const li = await ev(`for (const d of document.querySelectorAll('.dlgOver')) d.remove(); const li = S.layers.length - 1; P.eject(li); for (let c = 0; c < S.layers[li].clips.length; c++) if (S.layers[li].clips[c]) P.clearCell(li, c);
    await P.putPath(li, 0, ${JSON.stringify(IMG.replace(/\\/g, '/'))}, 'foto.png'); await P.putPath(li, 1, ${JSON.stringify(V10.replace(/\\/g, '/'))}, '10s.mp4'); await P.putPath(li, 2, ${JSON.stringify(V3.replace(/\\/g, '/'))}, '3s.mp4');
    for (let i = 0; i < 60 && !(S.layers[li].clips[1] && S.layers[li].clips[1].dur && S.layers[li].clips[2] && S.layers[li].clips[2].dur); i++) await W(250);
    Object.assign(S.layers[li].autopilot, { dir: 'next', dur: 'clip', secs: 7, loop: true }); P.render(); return li;`);
  const cel = (c) => `document.querySelector('#grid .cell[data-layer="${li}"][data-col="${c}"]')`;

  // painel: Duração aparece com Destino "Como a camada"; a foto fica com 2 s, o vídeo de 10 s com 4 s
  await clica(cel(0)); await ev(`P.panels.tab = 'clip'; P.render();`); await wait(300);
  const temDur = await ev(`return [...document.querySelectorAll('#clipPan .pl')].some(e => e.textContent.trim() === 'Duração');`);
  confere('painel: Duração aparece com Destino "Como a camada"', temDur);
  await ev(`const ap = S.layers[${li}].clips[0].ap; ap.dur = 'fixed'; ap.secs = 2; const b = S.layers[${li}].clips[1].ap; b.dur = 'fixed'; b.secs = 4; P.render();`);
  const t = await trocas(li, 0, 3, 13000);
  const quase = (a, b) => Math.abs(a - b) <= 0.25;
  confere('foto 2 s → vídeo 10 s cortado em 4 s → vídeo 3 s inteiro (2 / 6 / 9 s)', t.length === 3 && t[0][0] === 1 && quase(t[0][1], 2) && t[1][0] === 2 && quase(t[1][1], 6) && t[2][0] === 0 && quase(t[2][1], 9), JSON.stringify(t));

  // Loops 3 no vídeo de 3 s: troca em 9 s
  await ev(`S.layers[${li}].clips[2].ap.loops = 3;`);
  const l3 = await trocas(li, 2, 1, 12000);
  confere('vídeo de 3 s com Loops 3 troca em 9 s', l3.length === 1 && quase(l3[0][1], 9), JSON.stringify(l3));
  await ev(`P.eject(${li});`);

  // salvar e abrir: segundos e loops vão na composição
  const salvo = await ev(`const m = await import('./composition.js'); const j = m.serializeComposition(S, { frames: [], settings: {} }, S.layers[0].clips.length); const s = typeof j === 'string' ? j : JSON.stringify(j); const d = JSON.parse(s);
    const cs = d.layers[${li}].clips; return [cs[0].ap.dur, cs[0].ap.secs, cs[2].ap.loops];`).catch(e => String(e.message).slice(0, 160));
  confere('a composição salva guarda segundos e loops', JSON.stringify(salvo) === JSON.stringify(['fixed', 2, 3]), JSON.stringify(salvo));
  // copiar e colar o clipe leva os loops
  const colado = await ev(`S.sel = { l: ${li}, c: 2 }; S.selLayer = ${li}; P.copyClip(false); S.sel = { l: ${li}, c: 3 }; await P.pasteClip(); await W(800); const c = S.layers[${li}].clips[3]; return c ? [c.ap.loops, c.ap.dur] : null;`);
  confere('copiar/colar o clipe leva os loops', JSON.stringify(colado) === JSON.stringify([3, 'clip']), JSON.stringify(colado));

  // botão direito no vídeo de 10 s: Duração (autopilot) › 5 s
  await clica(cel(1), 'right'); await passa(item('Duração (autopilot)'));
  const marcado = await ev(`return [...document.querySelectorAll('.menuLayer .mi')].filter(r => r.querySelector('.ck').textContent === '✓').map(r => r.querySelector('.lb').textContent);`);
  confere('botão direito: com 4 s, "Do clipe" não vem marcado', !marcado.includes('Do clipe'), JSON.stringify(marcado));
  await clica(item('5 s'));
  await clica(cel(1), 'right'); await passa(item('Duração (autopilot)'));
  const m5 = await ev(`return [...document.querySelectorAll('.menuLayer .mi')].filter(r => r.querySelector('.ck').textContent === '✓').map(r => r.querySelector('.lb').textContent);`);
  confere('reabrindo, "5 s" vem marcado', m5.includes('5 s') && !m5.includes('Do clipe'), JSON.stringify(m5));
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await ev(`P.menubar.close();`); await wait(200);
  const cinco = await ev(`const a = S.layers[${li}].clips[1].ap; return [a.dur, a.secs, (document.querySelector('#clipPan [data-ap-secs] .val') || {}).textContent];`);
  confere('escolher 5 s muda o clipe e o painel', cinco[0] === 'fixed' && cinco[1] === 5 && /^5(,0)? s$/.test(cinco[2]), JSON.stringify(cinco));
  await clica(cel(1), 'right');
  const loopsDis = await ev(`const r = ${item('Loops')}; return r && r.classList.contains('dis');`);
  confere('Loops apagado com "Segundos"', loopsDis === true);
  await passa(item('Duração (autopilot)')); await clica(item('Do clipe'));
  await clica(cel(1), 'right'); await passa(item('Loops')); await clica(item('4 vezes'));
  const quatro = await ev(`const a = S.layers[${li}].clips[1].ap; return [a.dur, a.loops, [...document.querySelectorAll('#clipPan .pl')].some(e => e.textContent.trim() === 'Loops')];`);
  confere('"Do clipe" e Loops 4 pelo botão direito, Loops no painel', quatro[0] === 'clip' && quatro[1] === 4 && quatro[2], JSON.stringify(quatro));
  await clica(cel(0), 'right');
  const fotoDis = await ev(`const r = ${item('Loops')}; return r && r.classList.contains('dis');`);
  confere('Loops apagado na foto', fotoDis === true);
  await passa(item('Duração (autopilot)')); await clica(item('Outro…'));
  const foco = await ev(`const a = document.activeElement; return !!(a && a.tagName === 'INPUT' && a.closest('[data-ap-secs]'));`);
  confere('"Outro…" abre o painel Clipe com o campo de segundos em foco', foco);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  confere('sem erro no console do programa', !(await ev(`return (window.__erros || []).length;`)), await ev(`return JSON.stringify((window.__erros || []).slice(0, 3));`));
} catch (e) { confere('a bateria rodou até o fim', false, String(e && e.message || e)); }
console.log(`${ok} OK, ${ruim} falha(s)`); ws.close(); process.exit(ruim ? 1 : 0);
