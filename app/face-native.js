// Processo nativo do "Seguir rosto" (plano 11-01): acha rostos no quadro da câmera com o YuNet (OpenCV Zoo, MIT,
// vendor/yunet) no onnxruntime-node. DirectML na placa (3,7 ms por quadro na RTX 2070 SUPER, medido em 2026-11-09);
// sem placa, processador com 2 fios (16 ms). Processo separado do Background Removal: um não espera o outro.
// Só acha "um rosto" (caixa e nota): não sabe de quem é e não guarda nada.
// Entrada: { type:'run', id, rgba (Uint8 W×H×4, linhas de cima para baixo), W, H } com W ou H = 640.
// Saída: { type:'faces', id, faces:[{ x, y, w, h, sc }] } em frações da imagem (0..1), ms.
// 21-02 (efeito Adesivos): cada rosto traz também kps, os 5 pontos que o YuNet calcula (olho, olho, nariz, canto, canto da boca),
// em frações; e o pedido { type:'pontos', id, rgba, W, H, maos } devolve { type:'pontos', id, faces, maos:[{ pts, lado, sc }] }
// com as mãos de maos-native.js (os modelos das mãos só sobem no primeiro pedido que as quer).
const path = require('path');
let ort = null, ortErr = '';
try { ort = require('onnxruntime-node'); } catch (e) { ortErr = e.message || String(e); }
const FILE = path.join(__dirname, 'vendor', 'yunet', 'face_detection_yunet_2023mar.onnx');
const S = 640;   // o modelo tem entrada fixa 640×640: a imagem vai encostada em cima e à esquerda, o resto fica preto
let sess = null, ep = 'dml', loading = null;
async function load() {
  if (sess) return sess; if (loading) return loading;
  loading = (async () => {
    try { sess = await ort.InferenceSession.create(FILE, { executionProviders: ['dml'], graphOptimizationLevel: 'all' }); ep = 'dml'; }
    catch (e) { ep = 'cpu'; sess = await ort.InferenceSession.create(FILE, { executionProviders: ['cpu'], intraOpNumThreads: 2, graphOptimizationLevel: 'all' }); send({ type: 'aviso', msg: 'DirectML não abriu para o rosto; usando o processador' }); }
    return sess;
  })();
  try { return await loading; } finally { loading = null; }
}
const inp = new Float32Array(3 * S * S);
const iou = (a, b) => { const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y), x2 = Math.min(a.x + a.w, b.x + b.w), y2 = Math.min(a.y + a.h, b.y + b.h); const i = Math.max(0, x2 - x1) * Math.max(0, y2 - y1); return i / (a.w * a.h + b.w * b.h - i + 1e-9); };
async function rostos(rgba, W, H) {
  const s = await load(); const N = S * S;
  inp.fill(0);
  // BGR, 0..255, NCHW (como o FaceDetectorYN do OpenCV)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, o = y * S + x; inp[o] = rgba[i + 2]; inp[N + o] = rgba[i + 1]; inp[2 * N + o] = rgba[i]; }
  const out = await s.run({ input: new ort.Tensor('float32', inp, [1, 3, S, S]) });
  const cand = [];
  for (const st of [8, 16, 32]) {
    const cls = out['cls_' + st].data, obj = out['obj_' + st].data, bb = out['bbox_' + st].data, kp = out['kps_' + st] && out['kps_' + st].data, cols = S / st;
    for (let i = 0; i < cls.length; i++) {
      const sc = Math.sqrt(Math.min(1, Math.max(0, cls[i])) * Math.min(1, Math.max(0, obj[i]))); if (sc < 0.6) continue;
      const r = Math.floor(i / cols), c = i % cols, bw = Math.exp(bb[i * 4 + 2]) * st, bh = Math.exp(bb[i * 4 + 3]) * st;
      const kps = kp ? [0, 1, 2, 3, 4].map(k => [(c + kp[i * 10 + k * 2]) * st / W, (r + kp[i * 10 + k * 2 + 1]) * st / H]) : null;
      cand.push({ x: (c + bb[i * 4]) * st - bw / 2, y: (r + bb[i * 4 + 1]) * st - bh / 2, w: bw, h: bh, sc, kps });
    }
  }
  cand.sort((a, b) => b.sc - a.sc); const faces = [];
  for (const b of cand) if (faces.every(f => iou(b, f) < 0.3)) faces.push(b);
  return faces.slice(0, 12).map(f => ({ x: f.x / W, y: f.y / H, w: f.w / W, h: f.h / H, sc: f.sc, kps: f.kps }));
}
async function run({ id, rgba, W, H }) {
  const t0 = performance.now(); const faces = await rostos(rgba, W, H);
  send({ type: 'faces', id, ms: performance.now() - t0, ep, faces });
}
let maosMod = null;
async function pontos({ id, rgba, W, H, maos }) {
  const t0 = performance.now(); const faces = await rostos(rgba, W, H); const t1 = performance.now();
  let hs = [];
  if (maos) { maosMod = maosMod || require('./maos-native.js'); hs = (await maosMod.maos(ort, ep, rgba, W, H)).map(m => ({ pts: m.pts.map(([x, y]) => [x / W, y / H]), lado: m.lado, sc: m.sc })); }
  send({ type: 'pontos', id, ms: performance.now() - t0, msRosto: t1 - t0, ep, faces, maos: hs });
}
let port = null, busy = false;
const queued = new Map();   // um à espera por tipo de pedido ('run' do Seguir rosto, 'pontos' dos Adesivos): só o mais novo de cada
function send(m) { if (port) port.postMessage(m); }
async function handle(msg) {
  if (msg.type === 'hello') { send({ type: 'ready', ok: !!ort, err: ortErr }); if (ort) load().catch(e => send({ type: 'err', msg: 'Seguir rosto: ' + (e.message || e) })); return; }
  if ((msg.type !== 'run' && msg.type !== 'pontos') || !ort) return;
  if (busy) { queued.set(msg.type, msg); return; }
  busy = true;
  try { await (msg.type === 'run' ? run(msg) : pontos(msg)); } catch (e) { send({ type: 'err', id: msg.id, msg: (msg.type === 'run' ? 'Seguir rosto: ' : 'Adesivos: ') + (e.message || e) }); }
  finally { busy = false; const q = queued.get(msg.type === 'run' ? 'pontos' : 'run') || queued.get(msg.type); if (q) { queued.delete(q.type); handle(q); } }
}
process.on('uncaughtException', (e) => { try { send({ type: 'err', msg: 'Seguir rosto (nativo): ' + (e.message || e) }); } catch { } });
process.on('unhandledRejection', (e) => { try { send({ type: 'err', msg: 'Seguir rosto (nativo): ' + ((e && e.message) || e) }); } catch { } });
process.parentPort.on('message', (ev) => {
  if (ev.ports && ev.ports[0]) { port = ev.ports[0]; port.on('message', (e2) => { if (e2 && e2.data) handle(e2.data); }); port.start(); handle({ type: 'hello' }); }
});
