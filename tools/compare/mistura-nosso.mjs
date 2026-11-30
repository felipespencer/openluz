// Mesma cena da sonda sondas/mistura.py no OpenLuz (plano 02-14): camada de baixo com clips/mixA.png, a de cima com
// clips/mixB.png, modo e opacidade da camada de cima; guarda saida/mix/O-<modo>-<op>.png (sobre preto, 1920 × 1080) e,
// se existir a foto R- do Resolume, imprime a diferença média por pixel.
// Programa recém-aberto: node tools/compare/abre-dev.mjs 9333
// Uso: node tools/compare/mistura-nosso.mjs <op> [<op> ...] [--so "Add,Multiply"]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SAIDA = path.join(HERE, 'saida', 'mix');
const A = path.join(HERE, 'clips', 'mixA.png').replace(/\\/g, '/'), B = path.join(HERE, 'clips', 'mixB.png').replace(/\\/g, '/');
const base = 'http://127.0.0.1:' + (process.env.PROJ_CDP || 9333);
const args = process.argv.slice(2), iso = args.indexOf('--so'), so = iso >= 0 ? args.splice(iso, 2)[1].split(',') : null, ops = args;
const pg = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz');
const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, W = ms => new Promise(r => setTimeout(r, ms)); ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };

// o nome do Resolume → o id nosso (mesmo nome, com as poucas grafias diferentes)
const OUTRO = { 'B&W': 'Black and White', TimeSwitcher: 'Time Switcher', Twitch: 'Twitch Mixer' };
const lista = await ev(`const M = await import('./mixers.js'); return M.MIXERS.map(m => [m.id, m.name]);`);
const porNome = new Map(lista.map(([i, n]) => [n.toLowerCase(), i]));
const fotos = fs.readdirSync(SAIDA).filter(f => f.startsWith('R-'));
const modos = [...new Set(fotos.map(f => f.replace(/^R-/, '').replace(/-[\d.]+\.png$/, '').replace(/_/g, ' ').replace('and', '&')))];
await ev(`for (const d of document.querySelectorAll('.dlgOver')) d.remove(); const n = S.layers.length;
  await P.putPath(n - 1, 1, ${JSON.stringify(A)}, 'mixA.png'); P.trigger(n - 1, 1); await P.putPath(n - 2, 1, ${JSON.stringify(B)}, 'mixB.png'); P.trigger(n - 2, 1);
  for (const L of S.layers) { L.fx = []; L.opacity = 1; L.blend = 'alpha'; } P.render(); await W(800); return n;`);
const linhas = [];
for (const nomeR of modos) {
  const idN = porNome.get((OUTRO[nomeR] || nomeR).toLowerCase());
  if (!idN || (so && !so.includes(nomeR))) continue;
  for (const op of ops) {
    const arqR = path.join(SAIDA, `R-${nomeR.replace(/ /g, '_').replace('&', 'and')}-${op}.png`);
    if (!fs.existsSync(arqR)) continue;
    const url = await ev(`const n = S.layers.length, L = S.layers[n - 2]; L.blend = ${JSON.stringify(idN)}; L.opacity = ${+op};
      const c = L.clips[1]; if (c) c.blend = null; P.render(); await W(350);
      const E = P.engine.canvas, q = document.createElement('canvas'); q.width = 1920; q.height = 1080; const g = q.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1920, 1080); g.drawImage(E, 0, 0, 1920, 1080); return q.toDataURL('image/png');`);
    const arqO = path.join(SAIDA, `O-${nomeR.replace(/ /g, '_').replace('&', 'and')}-${op}.png`);
    fs.writeFileSync(arqO, Buffer.from(url.split(',')[1], 'base64'));
    const d = execFileSync('py', ['-c', `from PIL import Image; import numpy as np; a=np.asarray(Image.open(r'${arqR}').convert('RGB'),float); b=np.asarray(Image.open(r'${arqO}').convert('RGB'),float); print(round(abs(a-b).mean(),2))`]).toString().trim();
    linhas.push(`${nomeR.padEnd(16)} ${String(op).padEnd(5)} ${d}`); console.log(linhas.at(-1));
  }
}
await ev(`for (const L of S.layers) { L.blend = 'alpha'; L.opacity = 1; } P.render(); return 1;`);
ws.close();
