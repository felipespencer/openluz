// 12-37: atraso TOTAL que o Background Removal põe na imagem, nos dois programas (Resolume 7.29 × OpenLuz).
// troca.mp4 (braços A/B a cada 20 quadros, 30 qps) toca sem parar; grava rajadas alternando efeito em bypass e ligado
// (bypass, ligado, bypass, ligado), sem reiniciar o clipe, com instantes absolutos. A fase das trocas de imagem
// (resto pelo período de 666,7 ms) muda só pelo atraso: ligado − bypass = atraso que o recorte põe na imagem.
// Saída: saida/br37/atraso/<Q>.<prog>.<n>.<bypass|ligado>.npy (+ .json). Análise: br-atraso.py.
// Uso: node tools/compare/br-atraso.mjs [Low|Medium|High ...]   SO=openluz|resolume para um lado só
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as R from './resolume.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.join(HERE, 'saida', 'br37', 'atraso');
const CLIP = path.join(HERE, 'saida', 'br36', 'tempo', 'troca.mp4');
fs.mkdirSync(DIR, { recursive: true });
const S = ms => new Promise(r => setTimeout(r, ms));
const QS = process.argv.slice(2).length ? process.argv.slice(2) : ['Low', 'Medium', 'High'], QI = { Low: 0, Medium: 1, High: 2 };
const SEG = 6, ORDEM = ['bypass', 'ligado', 'bypass', 'ligado'];
const SO = process.env.SO;

let ev = null, ws = null;
if (SO !== 'resolume') {
  const pages = await (await fetch('http://127.0.0.1:9333/json')).json();
  ws = new WebSocket(pages.find(p => p.type === 'page' && p.url.includes('index.html')).webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const waits = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && waits.has(d.id)) { waits.get(d.id)(d); waits.delete(d.id); } };
  ev = async (expr) => { const i = ++id; const r = await new Promise(res => { waits.set(i, res); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true } })); });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
}

const salvaRaw = (b64, ts, out) => {
  fs.writeFileSync(out + '.raw', Buffer.from(b64, 'base64')); fs.writeFileSync(out.replace('.npy', '.json'), JSON.stringify(ts));
  execFileSync('py', ['-c', `import numpy as n,sys;a=n.fromfile(sys.argv[1],n.uint8).reshape(-1,108,192,4);n.save(sys.argv[2],a)`, out + '.raw', out]); fs.rmSync(out + '.raw');
};

const nosso = async (q) => {
  await ev(`const P = window.projecionista, S = ms => new Promise(r => setTimeout(r, ms)), L = P.state.layers[0]; const abs = ${JSON.stringify(CLIP.replace(/\\/g, '/'))};
    const ok = await P.putPath(0, 1, abs, abs.split('/').pop()); if (!ok) throw new Error('clipe não entrou'); P.trigger(0, 1);
    const def = P.EFFECTS.find(e => e.id === 'backgroundremoval'); L.fx = [{ id: def.id, params: { refine: 0.5, soft: 0.5, fill: 1, hard: 0, specks: 0.1, tsmooth: 0.1, mode: 0, invert: 0, quality: ${QI[q]} }, bypass: true, anim: {} }];
    await S(5000); return 1;`);
  for (let n = 0; n < ORDEM.length; n++) {
    const est = ORDEM[n];
    await ev(`window.projecionista.state.layers[0].fx[0].bypass = ${est === 'bypass'}; await new Promise(r => setTimeout(r, 3000)); return 1;`);
    const r = await ev(`const P = window.projecionista, cv = P.engine.canvas, c = document.createElement('canvas'); c.width = 192; c.height = 108;
      const x = c.getContext('2d', { willReadFrequently: true }); const out = [], ts = []; const t0 = performance.now(); let f0 = P.frames();
      while (performance.now() - t0 < ${SEG * 1000}) { await new Promise(r => requestAnimationFrame(r)); const f = P.frames(); if (f === f0) continue; f0 = f;
        const tq = Math.round((performance.timeOrigin + performance.now()) * 10) / 10; let bm; try { bm = await createImageBitmap(cv, { resizeWidth: 192, resizeHeight: 108, resizeQuality: 'low' }); } catch { continue; }
        x.clearRect(0, 0, 192, 108); x.drawImage(bm, 0, 0); bm.close(); out.push(x.getImageData(0, 0, 192, 108).data); ts.push(tq); }
      const all = new Uint8Array(out.length * 192 * 108 * 4); out.forEach((d, i) => all.set(d, i * 192 * 108 * 4));
      let s = ''; for (let i = 0; i < all.length; i += 32768) s += String.fromCharCode.apply(null, all.subarray(i, i + 32768));
      return { b64: btoa(s), ts, n: out.length };`);
    salvaRaw(r.b64, r.ts, path.join(DIR, `${q}.openluz.${n}.${est}.npy`));
    console.log(q, 'OpenLuz', n, est, r.n, 'quadros');
  }
};

const deles = async (q) => {
  await R.abrir(CLIP);
  // a composição do Resolume pode ser 4K e o clipe em "Original" fica num canto pequeno da saída: Fit, para medir com a imagem inteira
  const rz = (await R.get('/composition/layers/1/clips/2')).video.resize; if (rz && rz.value !== 'Fit') await fetch(`http://127.0.0.1:8080/api/v1/parameter/by-id/${rz.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ value: 'Fit' }) });
  const fx = await R.efeito('Background Removal');
  for (const [k, v] of Object.entries({ 'Refine Edge': 0.5, 'Soft Edge': 0.5, 'Fill Holes': 'true', 'Hard Mask': 'false', 'Filter Specks': 0.1, 'Temporal Smoothness': 0.1, Invert: 'false', Mode: 'Alpha', 'Model Quality': q })) await R.valor(k, v);
  if (!fx.bypassed?.id) throw new Error('efeito do Resolume sem o controle bypassed: ' + Object.keys(fx).join(','));
  await S(5000);
  for (let n = 0; n < ORDEM.length; n++) {
    const est = ORDEM[n];
    for (let k = 0; ; k++) {   // a API do Resolume às vezes derruba a conexão (ECONNRESET): tenta de novo
      try { await fetch(`http://127.0.0.1:8080/api/v1/parameter/by-id/${fx.bypassed.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ value: est === 'bypass' }) }); break; }
      catch (e) { if (k >= 4) throw e; await S(1000); }
    }
    const lido = (await R.layerEffects()).at(-1).bypassed?.value; if (lido !== (est === 'bypass')) throw new Error('bypass não mudou: ' + lido);
    await S(3000);
    const out = path.join(DIR, `${q}.resolume.${n}.${est}.npy`);
    console.log(q, 'Resolume', n, est, execFileSync('py', [path.join(HERE, 'capture-rgba.py'), out, String(SEG)], { env: { ...process.env, ABS: '1' } }).toString().trim());
  }
};

for (const q of QS) {
  if (SO !== 'openluz') await deles(q);
  if (SO !== 'resolume') await nosso(q);
}
ws?.close(); process.exit(0);
