// Mãos para o efeito Adesivos (plano 21-02): palma + 21 pontos de cada mão com os modelos do MediaPipe convertidos pelo OpenCV
// Zoo (vendor/maos, Apache-2.0), no onnxruntime-node com DirectML. Roda dentro do processo do rosto (face-native.js) e só sobe
// no primeiro pedido que quer mãos. Porte de tools/adesivos/prova-pontos.py (medido em 21-01-PROVA.md: 3,5 ms por quadro na
// RTX 2070 SUPER), sem OpenCV: os recortes girados são amostrados à mão.
// Entrada: rgba (Uint8 W×H×4, de cima para baixo). Saída: [{ pts: [[x, y] × 21] em pixels, lado (0..1; > 0,5 = mão direita
// da pessoa numa imagem sem espelho, conferido no vídeo de prova), sc }], no máximo 2.
const path = require('path');
const PALMA = path.join(__dirname, 'vendor', 'maos', 'palm_detection_mediapipe_2023feb.onnx');
const PONTOS = path.join(__dirname, 'vendor', 'maos', 'handpose_estimation_mediapipe_2023feb.onnx');

// âncoras do detector de palma de 192: 24×24 com 2 por casa e 12×12 com 6 por casa (2016)
const ANC = (() => { const a = []; for (const [lado, n] of [[24, 2], [12, 6]]) for (let y = 0; y < lado; y++) for (let x = 0; x < lado; x++) for (let k = 0; k < n; k++) a.push((x + 0.5) / lado, (y + 0.5) / lado); return new Float32Array(a); })();

let sPalma = null, sPontos = null, carregando = null;
async function carregar(ort, ep) {
  if (sPalma) return; if (carregando) return carregando;
  carregando = (async () => {
    const op = ep === 'dml' ? { executionProviders: ['dml'], graphOptimizationLevel: 'all' } : { executionProviders: ['cpu'], intraOpNumThreads: 2, graphOptimizationLevel: 'all' };
    try { sPalma = await ort.InferenceSession.create(PALMA, op); sPontos = await ort.InferenceSession.create(PONTOS, op); }
    catch (e) { if (ep !== 'dml') throw e; const cpu = { executionProviders: ['cpu'], intraOpNumThreads: 2, graphOptimizationLevel: 'all' }; sPalma = await ort.InferenceSession.create(PALMA, cpu); sPontos = await ort.InferenceSession.create(PONTOS, cpu); }
  })();
  try { await carregando; } finally { carregando = null; }
}

// amostra bilinear de rgba em (x, y) (centro do pixel em +0,5); fora da imagem é preto. Escreve RGB/255 em out[o..o+2].
// (sem arrays nem closures por pixel: 224×224 amostras por mão, 192×192 por quadro)
function amostra(rgba, W, H, x, y, out, o) {
  x -= 0.5; y -= 0.5; const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, x1 = x0 + 1, y1 = y0 + 1;
  const ok00 = x0 >= 0 && y0 >= 0 && x0 < W && y0 < H, ok10 = x1 >= 0 && y0 >= 0 && x1 < W && y0 < H, ok01 = x0 >= 0 && y1 >= 0 && x0 < W && y1 < H, ok11 = x1 >= 0 && y1 >= 0 && x1 < W && y1 < H;
  const w00 = ok00 ? (1 - fx) * (1 - fy) : 0, w10 = ok10 ? fx * (1 - fy) : 0, w01 = ok01 ? (1 - fx) * fy : 0, w11 = ok11 ? fx * fy : 0;
  const i00 = (y0 * W + x0) * 4, i10 = i00 + 4, i01 = i00 + W * 4, i11 = i01 + 4, k = 1 / 255;
  for (let c = 0; c < 3; c++) out[o + c] = ((w00 ? rgba[i00 + c] * w00 : 0) + (w10 ? rgba[i10 + c] * w10 : 0) + (w01 ? rgba[i01 + c] * w01 : 0) + (w11 ? rgba[i11 + c] * w11 : 0)) * k;
}

const inP = new Float32Array(192 * 192 * 3), inH = new Float32Array(224 * 224 * 3);
async function palmas(ort, rgba, W, H) {
  // encaixa a imagem em 192×192 sem esticar, centrada, com faixas pretas
  const r = Math.min(192 / W, 192 / H), nw = Math.floor(W * r), nh = Math.floor(H * r), l = Math.floor((192 - nw) / 2), t = Math.floor((192 - nh) / 2);
  inP.fill(0);
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) amostra(rgba, W, H, (x + 0.5) / r, (y + 0.5) / r, inP, ((y + t) * 192 + x + l) * 3);
  const out = await sPalma.run({ [sPalma.inputNames[0]]: new ort.Tensor('float32', inP, [1, 192, 192, 3]) });
  let reg = out[sPalma.outputNames[0]], sco = out[sPalma.outputNames[1]];
  if (reg.dims[reg.dims.length - 1] !== 18) [reg, sco] = [sco, reg];
  const R = reg.data, S = sco.data, escala = Math.max(W, H), bx = l / r, by = t / r, cand = [];
  for (let i = 0; i < S.length; i++) {
    const sc = 1 / (1 + Math.exp(-S[i])); if (sc < 0.5) continue;
    const o = i * 18, cx = R[o] / 192 + ANC[i * 2], cy = R[o + 1] / 192 + ANC[i * 2 + 1], w = R[o + 2] / 192, h = R[o + 3] / 192;
    const x1 = (cx - w / 2) * escala - bx, y1 = (cy - h / 2) * escala - by, x2 = (cx + w / 2) * escala - bx, y2 = (cy + h / 2) * escala - by;
    const lm = []; for (let k = 0; k < 7; k++) lm.push([(R[o + 4 + k * 2] / 192 + ANC[i * 2]) * escala - bx, (R[o + 5 + k * 2] / 192 + ANC[i * 2 + 1]) * escala - by]);
    cand.push({ x1, y1, x2, y2, lm, sc });
  }
  cand.sort((a, b) => b.sc - a.sc);
  const iou = (a, b) => { const w = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)), h = Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1)), i = w * h; return i / ((a.x2 - a.x1) * (a.y2 - a.y1) + (b.x2 - b.x1) * (b.y2 - b.y1) - i + 1e-9); };
  const fica = []; for (const c of cand) { if (fica.every(f => iou(c, f) <= 0.3)) fica.push(c); if (fica.length === 2) break; }
  return fica;
}

// 21 pontos de uma mão a partir da palma: o quadrado girado com a mão em pé (do pulso ao dedo do meio), 3× a caixa dos 7
// pontos da palma, puxado 0,4 para o lado dos dedos — o mesmo recorte do mp_handpose.py
async function mao(ort, rgba, W, H, p) {
  const [p1, p2] = [p.lm[0], p.lm[2]];
  let rad = Math.PI / 2 - Math.atan2(-(p2[1] - p1[1]), p2[0] - p1[0]); rad -= 2 * Math.PI * Math.floor((rad + Math.PI) / (2 * Math.PI));
  // giro em volta do centro da caixa da palma (cv.getRotationMatrix2D: ângulo positivo = anti-horário na imagem)
  const cx0 = (p.x1 + p.x2) / 2, cy0 = (p.y1 + p.y2) / 2, a = Math.cos(rad), b = Math.sin(rad);
  const gira = ([x, y]) => [a * (x - cx0) + b * (y - cy0) + cx0, -b * (x - cx0) + a * (y - cy0) + cy0];
  const desgira = ([x, y]) => [a * (x - cx0) - b * (y - cy0) + cx0, b * (x - cx0) + a * (y - cy0) + cy0];
  const g = p.lm.map(gira);
  let mnx = Infinity, mny = Infinity, mxx = -Infinity, mxy = -Infinity; for (const [x, y] of g) { mnx = Math.min(mnx, x); mny = Math.min(mny, y); mxx = Math.max(mxx, x); mxy = Math.max(mxy, y); }
  const bw = mxx - mnx, bh = mxy - mny, cx = (mnx + mxx) / 2, cy = (mny + mxy) / 2 - 0.4 * bh, lado = Math.max(bw, bh) * 3;
  const ponto = (u, v) => desgira([cx + (u / 224 - 0.5) * lado, cy + (v / 224 - 0.5) * lado]);
  // ponto(u, v) é afim: anda por passos fixos em vez de calcular cada pixel
  const [ox, oy] = ponto(0.5, 0.5), [ux, uy] = ponto(1.5, 0.5), [vx, vy] = ponto(0.5, 1.5), dux = ux - ox, duy = uy - oy, dvx = vx - ox, dvy = vy - oy;
  for (let v = 0; v < 224; v++) { let x = ox + dvx * v, y = oy + dvy * v; for (let u = 0; u < 224; u++, x += dux, y += duy) amostra(rgba, W, H, x, y, inH, (v * 224 + u) * 3); }
  const out = await sPontos.run({ [sPontos.inputNames[0]]: new ort.Tensor('float32', inH, [1, 224, 224, 3]) });
  const [nl, nc, nh] = sPontos.outputNames, conf = out[nc].data[0];
  if (conf < 0.8) return null;
  const L = out[nl].data, pts = []; for (let k = 0; k < 21; k++) pts.push(ponto(L[k * 3], L[k * 3 + 1]));
  return { pts, lado: out[nh].data[0], sc: conf };
}

async function maos(ort, ep, rgba, W, H) {
  await carregar(ort, ep);
  const ps = await palmas(ort, rgba, W, H), res = [];
  for (const p of ps) { const m = await mao(ort, rgba, W, H, p); if (m) res.push(m); }
  return res;
}
module.exports = { maos, carregar };
