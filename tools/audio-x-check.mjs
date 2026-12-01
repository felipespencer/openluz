// ✕ na faixa Áudio do clipe (plano 12-26), com cliques de verdade (CDP Input). Gera um vídeo com som na pasta temporária.
// Programa recém-aberto: node tools/compare/abre-dev.mjs 9333.   Uso: node tools/audio-x-check.mjs
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), V = path.join(os.tmpdir(), 'openluz-audio-x.mp4');
execFileSync(path.join(HERE, 'ffmpeg', 'ffmpeg.exe'), ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=30:duration=4', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', V]);
const base = 'http://127.0.0.1:' + (process.env.PROJ_CDP || 9333), wait = (ms) => new Promise(r => setTimeout(r, ms));
const pg = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz');
const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, W = ms => new Promise(r => setTimeout(r, ms)); ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
let ok = 0, ruim = 0; const confere = (nome, passou, obs = '') => { passou ? ok++ : ruim++; console.log((passou ? 'OK    ' : 'FALHA ') + nome + (obs !== '' ? '  [' + obs + ']' : '')); };
const clica = async (expr) => { const p = await ev(`const e = (${expr}); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`); if (!p) throw new Error('não achei: ' + expr);
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); await wait(500); };

try {
  const li = await ev(`for (const d of document.querySelectorAll('.dlgOver')) d.remove(); const li = S.layers.length - 1; await P.putPath(li, 0, ${JSON.stringify(V.replace(/\\/g, '/'))}, 'som.mp4');
    for (let i = 0; i < 40 && !S.layers[li].clips[0].wave; i++) await W(250); S.sel = { l: li, c: 0 }; S.selLayer = li; P.panels.tab = 'clip'; P.trigger(li, 0); P.render(); await W(900); return li;`);
  const estado = () => ev(`const c = S.layers[${li}].clips[0], th = document.querySelector('#grid .cell[data-layer="${li}"][data-col="0"] .th');
    return { off: !!c.audio.off, ganho: c.gainNode ? c.gainNode.gain.value : -1, onda: /svg/.test(th.style.backgroundImage), x: !!document.querySelector('#clipPan [data-k="tirarSom"]'), volta: [...document.querySelectorAll('#clipPan button')].some(b => /Trazer o áudio/.test(b.textContent)), mudo: [...document.querySelectorAll('#clipPan .pl')].some(e => e.textContent.trim() === 'Mudo') };`);
  const a = await estado();
  confere('clipe com som: tem o ✕, a onda e som', a.x && a.onda && a.ganho > 0.9 && a.mudo, JSON.stringify(a));
  await clica(`document.querySelector('#clipPan [data-k="tirarSom"]')`);
  const b = await estado();
  confere('✕ tira o som: ganho zero, sem onda, sem controles, com o botão de volta', b.off && b.ganho === 0 && !b.onda && !b.x && !b.mudo && b.volta, JSON.stringify(b));
  const salvo = await ev(`S.name = S.name || ''; const m = await import('./composition.js'); const j = m.serializeComposition(S, { frames: [], settings: {} }, S.layers[0].clips.length); return /"off":s*true/.test(typeof j === 'string' ? j : JSON.stringify(j));`).catch(e => String(e.message).slice(0, 120));
  confere('o estado vai junto na composição salva', salvo === true, salvo);
  await clica(`[...document.querySelectorAll('#clipPan button')].find(b => /Trazer o áudio/.test(b.textContent))`);
  const c = await estado();
  confere('"Trazer o áudio de volta" restaura', !c.off && c.ganho > 0.9 && c.onda && c.x, JSON.stringify(c));
  await clica(`document.querySelector('#clipPan [data-k="tirarSom"]')`);
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 }); await wait(1500);
  const d = await estado();
  confere('Ctrl+Z também traz o som de volta', !d.off && d.onda && d.ganho > 0.9, JSON.stringify(d));
  confere('sem erro no console do programa', !(await ev(`return (window.__erros || []).length;`)));
} catch (e) { confere('a bateria rodou até o fim', false, String(e && e.message || e)); }
console.log(`${ok} OK, ${ruim} falha(s)`); ws.close(); process.exit(ruim ? 1 : 0);
