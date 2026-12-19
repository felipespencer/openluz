// 12-41: roda o RVM ou o PP-MattingV2 em DirectML (onnxruntime-node, como o seg-native.js do app) sobre um vídeo, fora do programa.
// Uso: node tools/compare/br-dml.mjs <video> <tag> <rvm|ppm> [ratio=0.5] [rvmW=960] [rvmH=544]
// Saída: saida/br41/<tag>.<modelo>.bin (N×216×384 uint8, máscara) + .json { n, ms_medio, ms_p95, ms_det }. O PP-MattingV2 usa a caixa do
// YOLOX (junta, 1,3×, proporção 480:384) como o programa; sem limpeza de máscara nenhuma (só o modelo cru). Sem janela.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import * as ort from 'onnxruntime-node';
const HERE = path.dirname(fileURLToPath(import.meta.url)), V = path.join(HERE, '..', '..', 'app', 'vendor'), FF = path.join(HERE, '..', 'ffmpeg', 'ffmpeg.exe');
const [video, tag, which] = process.argv.slice(2); const ratio = +(process.argv[5] || 0.5), RW = +(process.argv[6] || 960), RH = +(process.argv[7] || 544);
const W = 1280, H = 720, OW = 384, OH = 216, FB = W * H * 3, EP = process.env.EP || 'dml';
const opt = { executionProviders: [EP], graphOptimizationLevel: 'all' };
const rvm = which === 'rvm' ? await ort.InferenceSession.create(path.join(V, 'rvm', 'rvm_mobilenetv3_fp32.onnx'), opt) : null;
const ppm = which === 'ppm' ? await ort.InferenceSession.create(path.join(V, 'ppmattingv2', 'ppmattingv2-stdc1-human_480x384.onnx'), opt) : null;
const yolo = which === 'ppm' ? await ort.InferenceSession.create(path.join(V, 'yolox', 'yolox_nano.onnx'), opt) : null;
// amostra bilinear do quadro rgb24 [x0,y0,cw,ch] para ow×oh, CHW float32 (v*k+b)
function amostra(f, x0, y0, cw, ch, ow, oh, k, b) {
  const t = new Float32Array(3 * ow * oh), n = ow * oh;
  for (let y = 0; y < oh; y++) { const sy = Math.min(H - 1.001, Math.max(0, y0 + (y + 0.5) * ch / oh - 0.5)), yi = sy | 0, fy = sy - yi;
    for (let x = 0; x < ow; x++) { const sx = Math.min(W - 1.001, Math.max(0, x0 + (x + 0.5) * cw / ow - 0.5)), xi = sx | 0, fx = sx - xi;
      const i00 = (yi * W + xi) * 3, i01 = i00 + 3, i10 = i00 + W * 3, i11 = i10 + 3, o = y * ow + x;
      for (let c = 0; c < 3; c++) t[c * n + o] = ((f[i00 + c] * (1 - fx) + f[i01 + c] * fx) * (1 - fy) + (f[i10 + c] * (1 - fx) + f[i11 + c] * fx) * fy) * k + b; } }
  return t;
}
const DS = 416;
async function detecta(f) {   // mesma conta do seg-native.js (encaixa 416×416, BGR 0..255, grade 8/16/32)
  const k = Math.min(DS / W, DS / H), nw = Math.round(W * k), nh = Math.round(H * k), n = DS * DS, t = new Float32Array(3 * n).fill(114);
  for (let y = 0; y < nh; y++) { const sy = Math.min(H - 1, Math.floor((y + 0.5) / k));
    for (let x = 0; x < nw; x++) { const sx = Math.min(W - 1, Math.floor((x + 0.5) / k)), i = (sy * W + sx) * 3, o = y * DS + x; t[o] = f[i + 2]; t[n + o] = f[i + 1]; t[2 * n + o] = f[i]; } }
  const out = await yolo.run({ [yolo.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, DS, DS]) }), d = out[yolo.outputNames[0]].data, cx = []; let a = 0;
  for (const st of [8, 16, 32]) { const g = DS / st; for (let gy = 0; gy < g; gy++) for (let gx = 0; gx < g; gx++, a++) {
    const o = a * 85, sc = d[o + 4] * d[o + 5]; if (sc < 0.3) continue;
    const x = (d[o] + gx) * st, y = (d[o + 1] + gy) * st, w = Math.exp(d[o + 2]) * st, h = Math.exp(d[o + 3]) * st;
    cx.push({ sc, b: [(x - w / 2) / k / W, (y - h / 2) / k / H, (x + w / 2) / k / W, (y + h / 2) / k / H] }); } }
  cx.sort((p, q) => q.sc - p.sc);
  const area = b => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]), fica = [];
  for (const c of cx) { let ok = true; for (const g of fica) { const i = area([Math.max(c.b[0], g[0]), Math.max(c.b[1], g[1]), Math.min(c.b[2], g[2]), Math.min(c.b[3], g[3])]); if (i / (area(c.b) + area(g) - i) > 0.45 || i / area(c.b) > 0.5) { ok = false; break; } } if (ok) fica.push(c.b.map(v => Math.min(1, Math.max(0, v)))); }
  return fica;
}
function caixa(boxes) {   // junta, amplia 1,3× e leva à proporção 480:384 em pixels (como segment.js caixa()); sem pessoa: quadro inteiro
  if (!boxes.length) return [0, 0, W, H];
  let x0 = Math.min(...boxes.map(b => b[0])) * W, y0 = Math.min(...boxes.map(b => b[1])) * H, x1 = Math.max(...boxes.map(b => b[2])) * W, y1 = Math.max(...boxes.map(b => b[3])) * H;
  let cw = (x1 - x0) * 1.3, ch = (y1 - y0) * 1.3; const cxm = (x0 + x1) / 2, cym = (y0 + y1) / 2, asp = 480 / 384;
  if (cw / ch < asp) cw = ch * asp; else ch = cw / asp;
  if (cw > W) { cw = W; ch = cw / asp; } if (ch > H) { ch = H; cw = ch * asp; }
  return [Math.min(W - cw, Math.max(0, cxm - cw / 2)), Math.min(H - ch, Math.max(0, cym - ch / 2)), cw, ch];
}
const ff = spawn(FF, ['-v', 'error', '-i', video, '-vf', `scale=${W}:${H}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { stdio: ['ignore', 'pipe', 'inherit'] });
let buf = Buffer.alloc(0); const fila = []; let fim = false, espera = null;
ff.stdout.on('data', d => { buf = Buffer.concat([buf, d]); while (buf.length >= FB) { fila.push(buf.subarray(0, FB)); buf = buf.subarray(FB); } if (espera) { espera(); espera = null; } if (fila.length > 8) ff.stdout.pause(); });
ff.stdout.on('end', () => { fim = true; if (espera) espera(); });
async function proximo() { while (!fila.length && !fim) await new Promise(r => espera = r); const f = fila.shift(); if (fila.length < 4) ff.stdout.resume(); return f; }
const saidas = [], ms = [], msd = []; let r = null, bx = null, n = 0;
for (;;) {
  const f = await proximo(); if (!f) break;
  const m8 = new Uint8Array(OW * OH);
  if (rvm) {
    if (!r) { const z = () => new ort.Tensor('float32', new Float32Array([0]), [1, 1, 1, 1]); r = { r1i: z(), r2i: z(), r3i: z(), r4i: z() }; }
    const src = new ort.Tensor('float32', amostra(f, 0, 0, W, H, RW, RH, 1 / 255, 0), [1, 3, RH, RW]);
    const t = performance.now(); const o = await rvm.run({ src, downsample_ratio: new ort.Tensor('float32', new Float32Array([ratio]), [1]), ...r }); ms.push(performance.now() - t);
    r = { r1i: o.r1o, r2i: o.r2o, r3i: o.r3o, r4i: o.r4o }; const p = o.pha.data;
    for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) { const sx = Math.min(RW - 1, Math.floor((x + 0.5) * RW / OW)), sy = Math.min(RH - 1, Math.floor((y + 0.5) * RH / OH)); m8[y * OW + x] = Math.round(Math.min(1, Math.max(0, p[sy * RW + sx])) * 255); }
  } else {
    if (n % 4 === 0) { const t0 = performance.now(); bx = caixa(await detecta(f)); msd.push(performance.now() - t0); }
    const [cx0, cy0, cw, ch] = bx, t = performance.now();
    const o = await ppm.run({ [ppm.inputNames[0]]: new ort.Tensor('float32', amostra(f, cx0, cy0, cw, ch, 480, 384, 1 / 127.5, -1), [1, 3, 384, 480]) }); ms.push(performance.now() - t);
    const p = o[ppm.outputNames[0]].data;
    for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) {
      const fx = (x + 0.5) * W / OW, fy = (y + 0.5) * H / OH; if (fx < cx0 || fx >= cx0 + cw || fy < cy0 || fy >= cy0 + ch) continue;
      const sx = Math.min(479, Math.floor((fx - cx0) * 480 / cw)), sy = Math.min(383, Math.floor((fy - cy0) * 384 / ch)); m8[y * OW + x] = Math.round(Math.min(1, Math.max(0, p[sy * 480 + sx])) * 255); }
  }
  saidas.push(m8); n++; if (n % 60 === 0) console.log(n, `${(ms.slice(-60).reduce((a, b) => a + b) / 60).toFixed(1)} ms/quadro`);
}
const nome = path.join(HERE, 'saida', 'br41', `${tag}.${which}`);
fs.writeFileSync(nome + '.bin', Buffer.concat(saidas.map(a => Buffer.from(a.buffer))));
const s = [...ms].sort((a, b) => a - b), med = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
fs.writeFileSync(nome + '.json', JSON.stringify({ n, ep: EP, ms_medio: med(ms), ms_p95: s[Math.floor(s.length * 0.95)], ms_det: med(msd), ratio, rvm: [RW, RH] }));
console.log('ok', n, EP, `${med(ms).toFixed(1)} ms medio`, `p95 ${s[Math.floor(s.length * 0.95)].toFixed(1)}`);
process.exit(0);
