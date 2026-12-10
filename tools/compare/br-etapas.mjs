// 12-38: onde vai cada milissegundo do Background Removal. Liga os carimbos de tempo (engine.segMedidas) com troca.mp4 no ar e
// devolve a mediana de cada etapa: pede → le (render lê) → placa (leitura terminou) → envia → worker → nativo → modeloIni →
// modeloFim → limpaIni → limpaFim → wVolta → janela → tela (a máscara entra num quadro). Atraso da imagem ≈ tela − le.
// Uso: node tools/compare/br-etapas.mjs [Low|Medium|High ...]   (versão dev aberta com a porta 9333)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), CLIP = (process.env.CLIPE || path.join(HERE, 'saida', 'br36', 'tempo', 'troca.mp4')).split(path.sep).join('/');   // CLIPE: outro arquivo
const QS = process.argv.slice(2).length ? process.argv.slice(2) : ['Low', 'Medium', 'High'], QI = { Low: 0, Medium: 1, High: 2 };
const pages = await (await fetch('http://127.0.0.1:9333/json')).json();
const ws = new WebSocket(pages.find(p => p.type === 'page' && p.url.includes('index.html')).webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const waits = new Map();
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && waits.has(d.id)) { waits.get(d.id)(d); waits.delete(d.id); } };
const ev = async (expr) => { const i = ++id; const r = await new Promise(res => { waits.set(i, res); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true } })); });
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
const ETAPAS = ['pede', 'le', 'poll', 'placa', 'envia', 'worker', 'nativo', 'modeloIni', 'modeloFim', 'limpaIni', 'limpaFim', 'wVolta', 'janela', 'tela'];
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
const out = {};
for (const q of QS) {
  const ms = await ev(`const P = window.projecionista, S = ms => new Promise(r => setTimeout(r, ms)), L = P.state.layers[0]; const abs = ${JSON.stringify(CLIP)};
    if (${!!process.env.CAM}) {   // CAM=1: a câmera USB (a primeira que não é virtual) no lugar do arquivo; com câmera a leitura da placa não espera a batida do monitor
      const cam = (await navigator.mediaDevices.enumerateDevices()).find(d => d.kind === 'videoinput' && !/virtual/i.test(d.label)); if (!cam) throw new Error('sem câmera');
      await P.putCamera(0, 1, { id: cam.deviceId, label: cam.label }); if (!L.clips[1] || L.clips[1].kind !== 'camera') throw new Error('câmera não entrou'); if (L.on !== 1) P.trigger(0, 1);
    } else { const ok = await P.putPath(0, 1, abs, abs.split('/').pop()); if (!ok) throw new Error('clipe não entrou'); if (L.on !== 1) P.trigger(0, 1); } if (${+process.env.VEL || 0}) { const c = L.clips[1]; c.speed = ${+process.env.VEL || 1}; }
    const def = P.EFFECTS.find(e => e.id === 'backgroundremoval'); L.fx = [{ id: def.id, params: { refine: 0.5, soft: 0.5, fill: 1, hard: 0, specks: 0.1, tsmooth: 0.1, mode: 0, invert: 0, quality: ${QI[q]} }, bypass: false, anim: {} }];
    await S(4000); P.engine.segMedidas = []; const f0 = P.frames(); const t0 = performance.now(); await S(6000); const m = P.engine.segMedidas; P.engine.segMedidas = null;
    return { live: !!(L.clips[1] && L.clips[1].player && L.clips[1].player.live), m, qps: (P.frames() - f0) / ((performance.now() - t0) / 1000), nativo: P.seg.native, ep: P.seg.ep };`);
  const linhas = [];
  for (let i = 1; i < ETAPAS.length; i++) { const a = ETAPAS[i - 1], b = ETAPAS[i]; linhas.push([a + '→' + b, med(ms.m.filter(t => t[a] && t[b]).map(t => t[b] - t[a]))]); }
  const lt = ms.m.filter(t => t.le && t.tela).map(t => t.tela - t.le), total = med(lt), ciclo = med(ms.m.slice(1).map((t, i) => t.tela - ms.m[i].tela));
  const media = lt.reduce((a, b) => a + b, 0) / (lt.length || 1), QD = 1000 / 30, hist = {};   // em quantos quadros a máscara entrou (a média é o que o br-atraso vê)
  for (const v of lt) { const k = Math.round(v / QD); hist[k] = (hist[k] || 0) + 1; }
  out[q] = { n: ms.m.length, qps: ms.qps, nativo: ms.nativo, ep: ms.ep, etapas: Object.fromEntries(linhas), le_tela: total, le_tela_media: media, quadros: hist, entre_mascaras: ciclo };
  console.log(`\n${q}: ${ms.m.length} máscaras em 6 s, ${ms.qps.toFixed(1)} qps, nativo=${ms.nativo} (${ms.ep}) live=${ms.live}`);
  for (const [k, v] of linhas) console.log('  ' + k.padEnd(22), v.toFixed(1), 'ms');
  console.log('  le→tela (atraso da imagem)'.padEnd(24), total.toFixed(1), 'ms (média', media.toFixed(1) + ');  entre máscaras', ciclo.toFixed(1), 'ms;  quadros', JSON.stringify(hist));
}
await ev(`window.projecionista.state.layers[0].fx = []; return 1;`);
console.log('\nJSON ' + JSON.stringify(out));
ws.close(); process.exit(0);
