// 12-36: Background Removal lado a lado (Resolume 7.29 × OpenLuz) em quadros parados.
// Para cada quadro × trabalho (qualidade + valores), põe a mesma imagem e os mesmos valores nos dois programas,
// em modo Mask, e grava as duas máscaras em saida/br36/<rotulo>/<quadro>.<resolume|openluz>.png.
// Uso: node tools/compare/br-lado.mjs <jobs.json>   jobs: { quadros: [arq...], jobs: [{ rotulo, q: 'Low'|'Medium'|'High', v: {Controle: valor} }] }
// Resolume: API REST + Spout (capture.py); OpenLuz: CDP na porta 9333. Só imagem de saída; nenhum código do Resolume.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as R from './resolume.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..', '..');
const S = ms => new Promise(r => setTimeout(r, ms));
const cfg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const OUT = path.join(HERE, 'saida', 'br36');
const QI = { Low: 0, Medium: 1, High: 2 };
// nome do Resolume → chave nossa (rparams do efeito)
const K = { 'Refine Edge': 'refine', 'Soft Edge': 'soft', 'Fill Holes': 'fill', 'Hard Mask': 'hard', 'Filter Specks': 'specks', 'Temporal Smoothness': 'tsmooth', Invert: 'invert' };
const BASE = { 'Refine Edge': 0.5, 'Soft Edge': 0.5, 'Fill Holes': true, 'Hard Mask': false, 'Filter Specks': 0.1, 'Temporal Smoothness': 0, Invert: false };

// --- CDP do OpenLuz
const pages = await (await fetch('http://127.0.0.1:9333/json')).json();
const page = pages.find(p => p.type === 'page' && p.url.includes('index.html'));
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const waits = new Map();
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && waits.has(d.id)) { waits.get(d.id)(d); waits.delete(d.id); } };
const ev = async (expr) => { const i = ++id; const r = await new Promise(res => { waits.set(i, res); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true } })); });
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };

await ev(`const P = window.projecionista; window.__br = { P, S: ms => new Promise(r => setTimeout(r, ms)) }; return 1;`);
const nossoPoe = async (arq) => ev(`const { P, S } = window.__br; const L = P.state.layers[0]; const abs = ${JSON.stringify(path.resolve(arq).replace(/\\/g, '/'))};
  const ok = await P.putPath(0, 1, abs, abs.split('/').pop()); if (!ok || !L.clips[1]) throw new Error('clipe não entrou'); P.trigger(0, 1); await S(400);
  const def = P.EFFECTS.find(e => e.id === 'backgroundremoval'); if (!L.fx[0] || L.fx[0].id !== def.id) L.fx = [{ id: def.id, params: {}, bypass: false, anim: {} }]; return L.on;`);
const nossoValores = async (q, v) => ev(`const { P, S } = window.__br; const f = P.state.layers[0].fx[0];
  Object.assign(f.params, ${JSON.stringify(Object.fromEntries(Object.entries({ ...BASE, ...v }).map(([k, x]) => [K[k], typeof x === 'boolean' ? (x ? 1 : 0) : x])))}, { mode: 1, quality: ${QI[q]} }); return 1;`);
const nossoFoto = async (arq) => {
  const url = await ev(`const { P, S } = window.__br; const r0 = P.seg.runs; const t0 = performance.now(); while (P.seg.runs - r0 < 8 && performance.now() - t0 < 8000) await S(16); await S(300);
    P.render(); const cv = P.engine.canvas; const c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = cv.height; c2.getContext('2d').drawImage(cv, 0, 0); return c2.toDataURL('image/png');`);
  fs.writeFileSync(arq, Buffer.from(url.split(',')[1], 'base64'));
};

// --- Resolume
const delesValores = async (q, v) => { for (const [k, x] of Object.entries({ ...BASE, ...v })) await R.valor(k, typeof x === 'boolean' ? String(x) : x); await R.valor('Mode', 'Mask'); await R.valor('Model Quality', q); };
const CAP = `import sys,numpy as n
from PIL import Image as I
a=n.asarray(I.open(sys.argv[1]).convert('L'));print(int(a.mean()<3 or a.mean()>252))`;
const delesFoto = async (arq) => {   // descarta captura com a marca d'água do demo (acinzenta a imagem toda): confere duas capturas iguais
  const t = arq + '.tmp.png', t2 = arq + '.tmp2.png';
  await S(+(process.env.ESPERA || 0));
  for (let n = 0; n < 30; n++) {
    await S(1800);
    execFileSync('py', [path.join(HERE, 'capture.py'), t, '5'], { stdio: ['ignore', 'pipe', 'pipe'] });
    await S(700);
    execFileSync('py', [path.join(HERE, 'capture.py'), t2, '5'], { stdio: ['ignore', 'pipe', 'pipe'] });
    const d = execFileSync('py', ['-c', `import sys,numpy as n
from PIL import Image as I
a=n.asarray(I.open(sys.argv[1]).convert('L')).astype(float);b=n.asarray(I.open(sys.argv[2]).convert('L')).astype(float)
f=b.copy();f[40:1040,480:1460]=0
print(abs(a-b).mean() if n.percentile(f,99.8)>=200 else 99)`, t, t2]).toString().trim();
    if (+d < 0.6) { fs.renameSync(t2, arq); fs.rmSync(t); return; }
  }
  fs.renameSync(t2, arq); fs.rmSync(t); console.warn("AVISO: sem confirmação (marca d'água ou máscara vazia):", arq);
};

let primeiro = true;
for (const qd of cfg.quadros) {
  const nome = path.basename(qd, '.png');
  // todas as fotos do Resolume deste quadro já no disco (copiadas de outra rodada): não precisa do Resolume aberto
  const precisaR = cfg.jobs.some(j => !fs.existsSync(path.join(OUT, j.rotulo, nome + '.resolume.png')));
  if (precisaR) { await R.abrir(qd); if (primeiro) { await R.efeito('Background Removal'); primeiro = false; } }
  await nossoPoe(qd);
  for (const j of cfg.jobs) {
    const dir = path.join(OUT, j.rotulo); fs.mkdirSync(dir, { recursive: true });
    const a = path.join(dir, nome + '.resolume.png'), b = path.join(dir, nome + '.openluz.png');
    if (fs.existsSync(a) && fs.existsSync(b)) continue;
    const temA = fs.existsSync(a);   // foto do Resolume já tirada (copiada de outra rodada): só a nossa
    if (!temA) await delesValores(j.q, j.v || {}); await nossoValores(j.q, j.v || {});
    if (!temA) await delesFoto(a); await nossoFoto(b);
    console.log(j.rotulo, nome);
  }
}
ws.close(); process.exit(0);
