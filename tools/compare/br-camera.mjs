// 12-39: Background Removal com a gravação da câmera do Felipe (saida/br39/camera.mp4), nos dois programas (Resolume 7.29 ×
// OpenLuz), em modo Mask: grava a máscara do vídeo inteiro (18 s) em 384×216, um programa de cada vez.
// Saída: saida/br39/<Q>.<resolume|openluz>.npy ([N,216,384] uint8, a máscara) + .json { ts (ms), quadro (só o nosso: quadro do vídeo na tela) }.
// Análise: br-camera.py.
// Uso: node tools/compare/br-camera.mjs [Low|Medium|High ...]   SO=openluz|resolume para um lado só
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.join(HERE, 'saida', 'br39'), CLIP = path.join(DIR, 'camera.mp4');
const S = ms => new Promise(r => setTimeout(r, ms));
const QS = process.argv.slice(2).length ? process.argv.slice(2) : ['Low', 'Medium', 'High'], QI = { Low: 0, Medium: 1, High: 2 };
const SEG = 18, W = 384, H = 216, SO = process.env.SO;
// controles padrão do 12-36 (os mesmos do br-tempo), em Mask
const VAL = { 'Refine Edge': 0.5, 'Soft Edge': 0.5, 'Fill Holes': 'true', 'Hard Mask': 'false', 'Filter Specks': 0.1, 'Temporal Smoothness': 0.1, Invert: 'false', Mode: 'Mask' };

let ev = null, ws = null;
if (SO !== 'resolume') {
  const pages = await (await fetch('http://127.0.0.1:9333/json')).json();
  ws = new WebSocket(pages.find(p => p.type === 'page' && p.url.includes('index.html')).webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const waits = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && waits.has(d.id)) { waits.get(d.id)(d); waits.delete(d.id); } };
  ev = async (expr) => { const i = ++id; const r = await new Promise(res => { waits.set(i, res); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true } })); });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
}

const nosso = async (q) => {
  await ev(`const P = window.projecionista, S = ms => new Promise(r => setTimeout(r, ms)), L = P.state.layers[0]; const abs = ${JSON.stringify(CLIP.replace(/\\/g, '/'))};
    const ok = await P.putPath(0, 1, abs, abs.split('/').pop()); if (!ok) throw new Error('clipe não entrou'); if (L.on !== 1) P.trigger(0, 1);
    L.fx = [{ id: 'backgroundremoval', params: { refine: 0.5, soft: 0.5, fill: 1, hard: 0, specks: 0.1, tsmooth: 0.1, mode: 1, invert: 0, quality: ${QI[q]} }, bypass: false, anim: {} }];
    await S(5000); return 1;`);
  // a cada quadro novo do motor: o canal R da composição (no modo Mask é a máscara) e o quadro do vídeo na tela; fica na página e vem em pedaços
  const n = await ev(`const P = window.projecionista, cv = P.engine.canvas, L = P.state.layers[0], c = document.createElement('canvas'); c.width = ${W}; c.height = ${H};
    const x = c.getContext('2d', { willReadFrequently: true }); const out = [], ts = [], qd = []; const t0 = performance.now(); let f0 = P.frames();
    while (performance.now() - t0 < ${SEG * 1000}) { await new Promise(r => requestAnimationFrame(r)); const f = P.frames(); if (f === f0) continue; f0 = f;
      const el = L.clips[1] && L.clips[1].el, tq = Math.round((performance.now() - t0) * 10) / 10, vq = el ? Math.round(el.currentTime * 30) : -1;
      let bm; try { bm = await createImageBitmap(cv, { resizeWidth: ${W}, resizeHeight: ${H}, resizeQuality: 'medium' }); } catch { continue; }
      x.clearRect(0, 0, ${W}, ${H}); x.drawImage(bm, 0, 0); bm.close(); const d = x.getImageData(0, 0, ${W}, ${H}).data, m = new Uint8Array(${W * H});
      for (let i = 0; i < m.length; i++) m[i] = d[i * 4]; out.push(m); ts.push(tq); qd.push(vq); }
    window.__br39 = { out, ts, qd }; return out.length;`);
  const partes = [];
  for (let i = 0; i < n; i += 40) partes.push(Buffer.from(await ev(`const o = window.__br39.out.slice(${i}, ${i + 40}); const all = new Uint8Array(o.length * ${W * H}); o.forEach((d, k) => all.set(d, k * ${W * H}));
    let s = ''; for (let j = 0; j < all.length; j += 32768) s += String.fromCharCode.apply(null, all.subarray(j, j + 32768)); return btoa(s);`), 'base64'));
  const meta = await ev(`const r = { ts: window.__br39.ts, quadro: window.__br39.qd }; window.__br39 = null; return r;`);
  await ev(`window.projecionista.state.layers[0].fx = []; return 1;`);
  return salva(Buffer.concat(partes), meta, path.join(DIR, `${q}.openluz.npy`));
};

const deles = async (q) => {
  const R = await import('./resolume.mjs');
  await R.abrir(CLIP);
  // a composição do Resolume pode ser 4K e o clipe em "Original" fica num canto: Fit, para medir com a imagem inteira
  const rz = (await R.get('/composition/layers/1/clips/2')).video.resize; if (rz && rz.value !== 'Fit') await fetch(`http://127.0.0.1:8080/api/v1/parameter/by-id/${rz.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ value: 'Fit' }) });
  await R.efeito('Background Removal');
  for (const [k, v] of Object.entries({ ...VAL, 'Model Quality': q })) await R.valor(k, v);
  await S(6000);
  const tmp = path.join(DIR, `${q}.resolume.rgba.npy`);
  console.log(execFileSync('py', [path.join(HERE, 'capture-rgba.py'), tmp, String(SEG)], { env: { ...process.env, TAM: `${W}x${H}` } }).toString().trim());
  execFileSync('py', ['-c', `import numpy as n,sys,json;a=n.load(sys.argv[1]);n.save(sys.argv[2],a[...,0].copy());json.dump({'ts':json.load(open(sys.argv[3]))},open(sys.argv[4],'w'))`,
    tmp, path.join(DIR, `${q}.resolume.npy`), tmp.replace('.npy', '.json'), path.join(DIR, `${q}.resolume.json`)]);
  fs.rmSync(tmp); fs.rmSync(tmp.replace('.npy', '.json'));
  await R.limpar();   // o recorte do Resolume sai antes de o nosso rodar: dois modelos juntos já travaram o PC
  return 'ok';
};

function salva(buf, meta, out) {
  fs.writeFileSync(out + '.raw', buf); fs.writeFileSync(out.replace('.npy', '.json'), JSON.stringify(meta));
  execFileSync('py', ['-c', `import numpy as n,sys;a=n.fromfile(sys.argv[1],n.uint8).reshape(-1,${H},${W});n.save(sys.argv[2],a)`, out + '.raw', out]); fs.rmSync(out + '.raw');
  return meta.ts.length + ' quadros';
}

for (const q of QS) {   // um programa de cada vez: nunca os dois rodando IA juntos
  if (SO !== 'openluz') console.log(q, 'Resolume', await deles(q));
  if (SO !== 'resolume') console.log(q, 'OpenLuz', await nosso(q));
}
ws?.close(); process.exit(0);
