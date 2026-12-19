// Processo nativo do Background Removal (utilityProcess do Electron): roda os modelos no onnxruntime-node com
// DirectML, direto na placa de vídeo, como o Resolume faz. Fala com a janela por uma MessagePort.
//   Qualidade Baixa — PP-HumanSeg (PaddleSeg, Apache 2.0, vendor/pphumanseg): 192×192, fundo/pessoa.
//   Média e Alta — PP-MattingV2 (PaddleSeg, Apache 2.0, vendor/ppmattingv2) em 480×384, o tamanho do Medium do Resolume (12-36);
//   a Alta difere só na suavidade no tempo (seg-post). O MODNet-HRNet 640 (vendor/modnet-hrnet) ficou sem uso.
//   12-42 (2026-12-18): Média e Alta agora são o RVM (vendor/rvm, GPL-3.0), 640×384 nas duas (tamanho maior cai num degrau de ~60 ms no programa, ver 12-42-MEDIDAS), ratio 0,5, quadro inteiro, com a memória
//   recorrente por efeito; o PP-MattingV2 e o detector de pessoa seguem aqui, sem uso no padrão, para voltar atrás. Na WebGPU o RVM também é a reserva.
// Recebe o quadro já no tamanho do modelo como RGBA (Uint8), devolve a máscara 0..255 já limpa, na ordem do
// efeito do Resolume 7.28: máscara dura, suavidade no tempo (com portão de movimento), fechar buracos
// (inundação), filtrar pontinhos (componentes conexos), borda suave (desfoque), refinar borda (erosão). O refino guiado pela imagem fica no shader do efeito, na hora de esticar.
const path = require('path');
let ort = null, ortErr = '';
try { ort = require('onnxruntime-node'); } catch (e) { ortErr = e.message || String(e); }

const VENDOR = path.join(__dirname, 'vendor');
const MODELS = {
  fast: { file: path.join(VENDOR, 'pphumanseg', 'pphumanseg.onnx'), k: 1 / 127.5, b: -1 },
  // MODNet-HRNet em dois grafos de tamanho FIXO (onnxsim, tools/modelos/modnet-fixo.py): o grafo dinâmico calculava o tamanho de
  // cada Resize com Shape/Slice/Cast/Concat, e o onnxruntime punha esses 104 nós na CPU, com uma sincronização GPU↔CPU em cada um;
  // fixo, tudo roda na placa: 480² de 49 para 28 ms, 640² de 60 para 35 ms (mesma máscara, diferença 1e-5)
  // Média = PP-MattingV2 512² (grafo de entrada fixa). Bancada de 2026-10-30 com 8 quadros da webcam do Felipe (braços levantados,
  // mãos perto da borda) contra o Medium do Resolume: PP-MattingV2 8,6/255, MODNet 480 14,4 (perde os braços), RVM 11,3.
  // A bancada anterior, num quadro parado só com ombros, tinha apontado o MODNet; era um caso só.
  // 12-36: 480×384 (largura × altura), o tamanho do Medium do Resolume; o 512² esmagava o quadro 16:9 num quadrado e perdia braços
  ppmattingv2: { file: path.join(VENDOR, 'ppmattingv2', 'ppmattingv2-stdc1-human_480x384.onnx'), k: 1 / 127.5, b: -1 },
  modnet_hrnet_640: { file: path.join(VENDOR, 'modnet-hrnet', 'modnet-hrnet_w18-640.onnx'), k: 1 / 127.5, b: -1 },
  rvm: { file: path.join(VENDOR, 'rvm', 'rvm_mobilenetv3_fp32.onnx'), k: 1 / 255, b: 0 },
  // 12-37: detector de pessoa (YOLOX-Nano, Apache 2.0, vendor/yolox) para a Média e a Alta recortarem só onde há pessoa:
  // pessoa pequena no quadro (plano aberto) sumia no PP-MattingV2 de 480×384; na caixa dela o modelo a acha (bancada: tos64 0 → 0,71)
  pessoa: { file: path.join(VENDOR, 'yolox', 'yolox_nano.onnx') },
};
const sess = {}; const loading = {}; const failed = {};
// chave do modelo: o MODNet tem um grafo por tamanho; os outros são um só
const modelKey = (kind, W) => kind === 'modnet_hrnet' ? 'modnet_hrnet_' + W : kind;
const st = new Map();   // por efeito: { rec (memória do RVM) }; a memória da limpeza (máscara anterior) vive no worker de limpeza
// A limpeza da máscara (buracos, pontinhos, desfoque, erosão, suavidade no tempo) roda num worker_thread (seg-post.js): a CPU limpa o
// quadro N enquanto a placa calcula o N+1, em cores diferentes, sem uma atrapalhar a outra (no mesmo fio, a limpeza de 16 ms
// atrasava a submissão do modelo). A janela mantém até dois pedidos em voo por efeito; aqui um espera na fila enquanto o modelo roda.
const { Worker } = require('worker_threads');
let postW = null; const inflight = new Map();   // id do pedido → { T, kind } à espera da limpeza
// 12-36: a limpeza também tem fila de um: com ela ocupada, só o quadro mais novo espera e o anterior é descartado. Sem isso, quando a
// limpeza passava do intervalo entre quadros (45 ms com o PC ocupado), a fila crescia, os pedidos passavam de 3 s e a janela
// desistia do processo nativo (caía para a WebGPU no meio da apresentação).
let postBusy = false, postNext = null;
function postSend(m) {
  if (postBusy) { if (postNext) { if (postNext.reset) m.reset = true; inflight.delete(postNext.id); send({ type: 'skip', id: postNext.id }); } postNext = m; return; }
  postBusy = true; const w0 = inflight.get(m.id); if (w0 && w0.ts) w0.ts.limpaIni = (performance.timeOrigin + performance.now()); postWorker().postMessage(m, [m.prob.buffer]);
}
function postWorker() {
  if (postW) return postW;
  postW = new Worker(path.join(__dirname, 'seg-post.js'));
  postW.on('message', (r) => {
    postBusy = false; if (postNext) { const q = postNext; postNext = null; postSend(q); }
    const w = inflight.get(r.id); inflight.delete(r.id);
    if (!r.mask) { send({ type: 'skip', id: r.id }); return; }
    const et = w ? { ...w.T, post: r.ms } : { post: r.ms }; const ts = w && w.ts; if (ts) ts.limpaFim = (performance.timeOrigin + performance.now());
    send({ type: 'mask', id: r.id, mask: r.mask, W: r.W, H: r.H, ms: (w ? w.T.prep + w.T.modelo_espera : 0) + r.ms, kind: w ? w.kind : undefined, etapas: et, ts });   // por cópia: a porta do Electron não transfere ArrayBuffer
  });
  postW.on('error', (e) => { postBusy = false; send({ type: 'err', msg: 'Limpeza da máscara: ' + (e.message || e) }); });
  return postW;
}
let ep = 'dml';

async function load(kind) {
  if (sess[kind] || loading[kind]) return loading[kind];
  loading[kind] = (async () => {
    try { sess[kind] = await ort.InferenceSession.create(MODELS[kind].file, { executionProviders: [ep], graphOptimizationLevel: 'all' }); }
    catch (e) {
      if (ep === 'dml') { ep = 'cpu'; try { sess[kind] = await ort.InferenceSession.create(MODELS[kind].file, { executionProviders: ['cpu'] }); send({ type: 'err', msg: 'DirectML não abriu (' + (e.message || e) + '); modelo na CPU' }); } catch (e2) { failed[kind] = true; send({ type: 'err', msg: 'Tirar o fundo: ' + (e2.message || e2) }); } }
      else { failed[kind] = true; send({ type: 'err', msg: 'Tirar o fundo: ' + (e.message || e) }); }
    } finally { loading[kind] = null; }
  })();
  return loading[kind];
}
// RGBA → tensor [1,3,H,W] float32: valor = pixel * k + b
function tensor(rgba, W, H, k, b) {
  const n = W * H, t = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) { t[i] = rgba[i * 4] * k + b; t[n + i] = rgba[i * 4 + 1] * k + b; t[2 * n + i] = rgba[i * 4 + 2] * k + b; }
  return new ort.Tensor('float32', t, [1, 3, H, W]);
}

async function run(msg) {
  const { id, fx, rgba, W, H, kind, ratio, params, reset } = msg;
  let e = st.get(fx); if (!e) { e = { rec: null }; st.set(fx, e); }
  if (reset) e.rec = null;
  if (kind === 'rvm' && e.recKey !== W + 'x' + H) { e.rec = null; e.recKey = W + 'x' + H; }   // trocou de qualidade (tamanho): a memória do RVM é do tamanho antigo
  const key = modelKey(kind, W), M = MODELS[key], s = sess[key]; const T = { t0: performance.now() }; if (msg.ts) msg.ts.modeloIni = (performance.timeOrigin + performance.now());
  const src = tensor(rgba, W, H, M.k, M.b); T.prep = performance.now();
  let outP;
  if (kind === 'rvm') {
    if (!e.rec) { e.rec = {}; for (const k of ['r1i', 'r2i', 'r3i', 'r4i']) e.rec[k] = new ort.Tensor('float32', new Float32Array([0]), [1, 1, 1, 1]); }
    outP = s.run({ src, downsample_ratio: new ort.Tensor('float32', new Float32Array([ratio]), [1]), ...e.rec });
  } else outP = s.run({ [s.inputNames[0]]: src });
  const out = await outP; T.model = performance.now();
  let prob; const n = W * H;
  if (kind === 'rvm') { e.rec = { r1i: out.r1o, r2i: out.r2o, r3i: out.r3o, r4i: out.r4o }; prob = Float32Array.from(out.pha.data); }
  else if (kind === 'fast') {
    const o = out[s.outputNames[0]], data = o.data; prob = new Float32Array(n);
    // saída [1,2,H,W] = (fundo, pessoa). O PP-HumanSeg exportado já traz Softmax: canal 1 É a probabilidade de pessoa
    // (passar isso por outra sigmoide achatava a máscara para 0,27..0,73 — a Baixa saía cinza). Se vierem logits, aí sim a sigmoide da diferença.
    if (o.dims.length === 4 && o.dims[1] === 2) { let mn = Infinity, mx = -Infinity; for (let i = 0; i < 2 * n; i += 97) { const v = data[i]; if (v < mn) mn = v; if (v > mx) mx = v; } const probs = mn >= -0.001 && mx <= 1.001;
      for (let i = 0; i < n; i++) prob[i] = probs ? data[n + i] : 1 / (1 + Math.exp(data[i] - data[n + i])); }
    else for (let i = 0; i < n; i++) prob[i] = Math.min(1, Math.max(0, data[i]));
  } else { const data = out[s.outputNames[0]].data; prob = new Float32Array(n); for (let i = 0; i < n; i++) prob[i] = Math.min(1, Math.max(0, data[i])); }
  if (msg.ts) msg.ts.modeloFim = (performance.timeOrigin + performance.now());
  inflight.set(id, { T: { prep: T.prep - T.t0, modelo_espera: T.model - T.prep }, kind, ts: msg.ts });
  postSend({ id, fx, prob, W, H, params, reset });
}

// ---------- onde há pessoa (12-37) ----------
// O quadro inteiro do clipe (W×H, de cima para baixo) vai encaixado num 416×416 com sobra 114, em BGR 0..255, como o YOLOX espera.
// Devolve as caixas de pessoa em fração do quadro [x0, y0, x1, y1], sem as repetidas e sem as que caem quase inteiras dentro de
// outra (mão, rosto, um pedaço do corpo achado à parte).
const DS = 416;
async function detecta(rgba, W, H) {
  const s = sess.pessoa, k = Math.min(DS / W, DS / H), nw = Math.round(W * k), nh = Math.round(H * k), n = DS * DS, t = new Float32Array(3 * n).fill(114);
  for (let y = 0; y < nh; y++) {
    const sy = Math.min(H - 1, Math.floor((y + 0.5) / k));
    for (let x = 0; x < nw; x++) { const sx = Math.min(W - 1, Math.floor((x + 0.5) / k)), i = (sy * W + sx) * 4, o = y * DS + x; t[o] = rgba[i + 2]; t[n + o] = rgba[i + 1]; t[2 * n + o] = rgba[i]; }
  }
  const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, DS, DS]) }), d = out[s.outputNames[0]].data;
  const cx = []; let a = 0; detecta.mx = 0;
  for (const st of [8, 16, 32]) { const g = DS / st; for (let gy = 0; gy < g; gy++) for (let gx = 0; gx < g; gx++, a++) {
    const o = a * 85, sc = d[o + 4] * d[o + 5]; if (sc > detecta.mx) detecta.mx = sc; if (sc < 0.3) continue;
    const x = (d[o] + gx) * st, y = (d[o + 1] + gy) * st, w = Math.exp(d[o + 2]) * st, h = Math.exp(d[o + 3]) * st;
    cx.push({ sc, b: [(x - w / 2) / k / W, (y - h / 2) / k / H, (x + w / 2) / k / W, (y + h / 2) / k / H] });
  } }
  cx.sort((p, q) => q.sc - p.sc);
  const area = b => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]), fica = [];
  for (const c of cx) {
    let ok = true;
    for (const f of fica) { const i = area([Math.max(c.b[0], f[0]), Math.max(c.b[1], f[1]), Math.min(c.b[2], f[2]), Math.min(c.b[3], f[3])]); if (i / (area(c.b) + area(f) - i) > 0.45 || i / area(c.b) > 0.5) { ok = false; break; } }
    if (ok) fica.push(c.b.map(v => Math.min(1, Math.max(0, v))));
  }
  return fica;
}

// ---------- limpeza da máscara ----------

// ---------- ligação com a janela ----------
let port = null, busy = false, queued = null;
function send(m, transfer) { if (port) port.postMessage(m, transfer || []); }
// Aquecimento: logo que o programa abre, cada modelo roda uma vez em cada tamanho que o efeito usa (Baixa 192², Média 480²,
// Alta 640²), para o DirectML compilar ANTES do primeiro uso. Sem isso os primeiros ~5 s depois de ligar o efeito saíam sem
// recorte (Felipe, 2026-10-30). Roda em segundo plano, um tamanho por vez, e cede a vez a um pedido de verdade.
let warmed = false;
async function warm() {
  if (warmed || !ort) return; warmed = true;
  for (const [kind, n, nh] of [['fast', 192, 192], ['rvm', 640, 384]]) {   // 12-42: Média e Alta = RVM (o PP-MattingV2 e o detector ficam fora do aquecimento)
    try {
      if (!sess[kind]) { if (failed[kind]) continue; await load(kind); if (!sess[kind]) continue; }
      while (busy) await new Promise(r => setTimeout(r, 50));
      busy = true; const t0 = performance.now();
      try { const s = sess[kind], x = new ort.Tensor('float32', new Float32Array(3 * n * nh), [1, 3, nh, n]); const z = () => new ort.Tensor('float32', new Float32Array([0]), [1, 1, 1, 1]);
        await s.run(kind === 'rvm' ? { src: x, downsample_ratio: new ort.Tensor('float32', new Float32Array([0.5]), [1]), r1i: z(), r2i: z(), r3i: z(), r4i: z() } : { [s.inputNames[0]]: x }); send({ type: 'warm', kind, n, ms: Math.round(performance.now() - t0) }); }
      finally { busy = false; }
    } catch (e) { send({ type: 'err', msg: 'Aquecimento do recorte (' + kind + ' ' + n + '): ' + (e.message || e) }); }
  }
}
async function handle(msg) {
  if (msg.type === 'hello') { send({ type: 'ready', ok: !!ort, ep, err: ortErr }); setTimeout(warm, 300); return; }
  if (msg.type === 'drop') { st.delete(msg.id); if (postW) postW.postMessage({ drop: msg.id }); return; }
  if (msg.type !== 'run' || !ort) return;
  if (msg.ts && !msg.ts.nativo) msg.ts.nativo = (performance.timeOrigin + performance.now());
  const key = modelKey(msg.kind, msg.W);
  if (!MODELS[key]) { send({ type: 'skip', id: msg.id }); return; }
  if (busy) { if (queued) send({ type: 'skip', id: queued.id }); queued = msg; return; }   // o modelo está ocupado: este espera (só o mais novo)
  busy = true;
  try {
    if (!sess[key]) { if (failed[key]) { send({ type: 'skip', id: msg.id }); return; } await load(key); if (!sess[key]) { send({ type: 'skip', id: msg.id }); return; } }
    await run(msg);
    if (msg.det) {   // a cada poucos pedidos a janela manda também o quadro inteiro do clipe: onde há pessoa
      if (!sess.pessoa && !failed.pessoa) await load('pessoa');
      if (sess.pessoa) send({ type: 'box', fx: msg.fx, boxes: await detecta(msg.det, msg.dW, msg.dH), mx: detecta.mx });   // mx: a maior nota (diagnóstico)
    }
  } catch (e) { send({ type: 'err', id: msg.id, msg: 'Tirar o fundo: ' + (e.message || e) }); }
  finally { busy = false; if (queued) { const q = queued; queued = null; handle(q); } }
}
process.on('uncaughtException', (e) => { try { send({ type: 'err', msg: 'Tirar o fundo (nativo): ' + (e.message || e), fatal: true }); } catch {} console.error('seg-native uncaught', e); });
process.on('unhandledRejection', (e) => { try { send({ type: 'err', msg: 'Tirar o fundo (nativo): ' + ((e && e.message) || e), fatal: true }); } catch {} console.error('seg-native unhandled', e); });
process.parentPort.on('message', (ev) => {
  if (ev.ports && ev.ports[0]) { port = ev.ports[0]; port.on('message', (e2) => { if (e2 && e2.data) handle(e2.data); }); port.start(); send({ type: 'ready', ok: !!ort, ep, err: ortErr }); setTimeout(warm, 300); }
});
