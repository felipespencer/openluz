// Tirar o fundo da webcam (ou de qualquer clipe): segmentação de pessoa com modelos públicos em ONNX. O trabalho
// pesado fica todo no worker (segment-worker.js): o modelo (PP-HumanSeg na qualidade Baixa; RVM nas Média e Alta,
// com WebGPU) e a limpeza da máscara, na ordem do efeito do Resolume 7.28. Aqui só: o quadro do clipe vira um
// ImageBitmap já no tamanho do modelo (o redimensionamento é na GPU, assíncrono), vai para o worker, e a máscara
// que volta sobe como textura para o efeito (slot uPrev), que a estica com refino guiado pela própria imagem.
export class Segmenter {
  constructor(engine) {
    this.engine = engine; this.gl = engine.gl; engine.segHook = (f) => { this.reads.add(f); this.pollSoon(); }; this.err = ''; this.runs = 0; this.ms = 0; this.gpu = !!navigator.gpu; this.ready = false; this.fatal = false;
    this.reads = new Set(); this.pollT = null;   // leituras assíncronas da placa à espera
    this.native = false;   // vira true quando o processo nativo (onnxruntime-node + DirectML, pela porta do preload) responde
    this.size = 192; this.fps = 30;                                                                   // Baixa
    this.rvm = { 1: { W: 640, H: 384 }, 2: { W: 960, H: 544 }, ratio: 0.5, fps: 15 };                // WebGPU (reserva): Média, Alta (largura e altura múltiplas de 32: o grafo remendado exige)
    this.nat = { ppmattingv2: { 1: { W: 480, H: 384 }, 2: { W: 480, H: 384 } }, rvm: { 1: { W: 640, H: 384 }, 2: { W: 640, H: 384 } }, fps: 32 };   // Alta = mesmo tamanho: 704×384, 800×448 e 960×544 caem num degrau (~60 ms de modelo e limpeza, atraso 5–7 quadros) no programa, embora soltos rodem iguais   // 12-42: Média e Alta = RVM (ratio 0,5, quadro inteiro; ver kindOf); o PP-MattingV2 fica para voltar atrás   // nativo (12-36): Média e Alta = PP-MattingV2 480×384, o tamanho do Medium do Resolume 7.29   // cadência dos pedidos: acima dos 30 do vídeo porque o tick (30 Hz) com a trava de 1/fps dava só ~24; os pedidos em voo (3) é que limitam
    this.nextId = 1; this.pending = new Map(); this.worker = null;
    this.natFails = 0;   // sem valor inicial, o ++ dava NaN e a queda para a reserva nunca disparava antes da primeira máscara
    this.reaberturas = 0;
  }
  quality(f) { return f.params ? Math.round(f.params.quality ?? 1) : 1; }
  // que modelo roda para este efeito: nativo → fast / ppmattingv2; WebGPU → fast / precise (RVM)
  // 12-36: a Alta também é o PP-MattingV2 480×384: no Resolume 7.29 a Alta saiu quase igual à Média (1 a 7/255 de diferença em 10 fotos) e só
  // treme menos; o MODNet que usávamos perdia os braços (IoU 0,61 no f05). A Alta aqui = mesmo modelo, mais suavidade no tempo (seg-post).
  kindOf(f) { const q = this.quality(f); if (this.native) return q <= 0 ? 'fast' : 'rvm';   // 12-42: RVM (decisão do Felipe, 2026-12-18; 12-40/12-41: cadeira 3,8% contra 67,5%, braços e dedos inteiros)
     return q >= 1 && this.gpu && !this.noPrecise ? 'precise' : 'fast'; }
  dims(kind, q) { if (kind === 'fast') return [this.size, this.size]; const qq = Math.max(1, Math.min(2, q)); if (kind === 'precise') { const d = this.rvm[qq]; return [d.W, d.H]; } const d = this.nat[kind][qq]; return [d.W, d.H]; }
  fpsOf(kind) { return this.native ? this.nat.fps : kind === 'precise' ? this.rvm.fps : this.fps; }
  start() {
    if (this.worker) return;
    this.worker = new Worker(new URL('./segment-worker.js', import.meta.url));
    this.worker.onmessage = (ev) => {
      const m = ev.data;
      if (m.type === 'ready') { this.ready = true; this.gpu = this.gpu && m.gpu; this.adapter = m.adapter; return; }
      if (m.type === 'native') { if (!m.ok) this.saiuPor = 'nativo recusou: ' + (m.err || '?'); this.native = !!m.ok; this.ep = m.ep; if (!m.ok && m.err) this.err = 'Modelo nativo indisponível (' + m.err + '); usando WebGPU'; return; }
      if (m.type === 'wt') { this.tWorker = (this.tWorker || 0) + (m.ms - (this.tWorker || 0)) * 0.2; return; }   // tempo do worker (medição)
      if (m.type === 'box') { this.detMx = m.mx; this.detN = (m.boxes || []).length; const f = this.byFx && this.byFx.get(m.fx); if (f) this.caixa(f, m.boxes); return; }   // 12-37: onde há pessoa
      if (m.type === 'warm') { (this.warm || (this.warm = [])).push({ kind: m.kind, n: m.n, ms: m.ms }); return; }   // aquecimento do nativo: só registro
      if (m.type === 'err') { this.err = m.msg; if (m.fatal) this.fatal = true; if (/Média\/Alta/.test(m.msg)) this.noPrecise = true; }
      const f = m.id != null ? this.pending.get(m.id) : null;
      if (f) {
        this.pending.delete(m.id); if (m.type !== 'mask' && this.metas) this.metas.delete(m.id); f._segInflight = Math.max(0, (f._segInflight || 0) - 1); f._segBusy = f._segInflight > 0 || !!(f._segReads && f._segReads.length);
        // o próximo quadro é pedido pelo tick (até dois pedidos em voo por efeito: o modelo do N+1 roda enquanto a limpeza do N acontece)
        // (antes havia um redisparo aqui; o modelo pode ter mudado desde que ligou, o tick já escolhe o certo)
      }
      if (m.type === 'mask' && f && m.ts) { m.ts.janela = (performance.timeOrigin + performance.now()); f._maskTs = m.ts; }
      if (m.type === 'mask' && f) { const mt = this.metas && this.metas.get(m.id); if (mt) this.metas.delete(m.id); if (mt) { f._maskRect = mt.rect || null; f._maskImg = mt.img || null; f._maskImgT = performance.now(); } this.natFails = 0; this.tRound = (this.tRound || 0) + (performance.now() - f._segSent - (this.tRound || 0)) * 0.2; this.etapas = m.etapas; this.upload(f, m.mask, m.W, m.H); this.ms += (m.ms - this.ms) * 0.2; this.runs++; if (m.kind === 'precise' || !this.noPrecise) this.err = ''; }
    };
    this.worker.onerror = (e) => { this.err = 'Tirar o fundo (worker): ' + (e.message || e); for (const f of this.pending.values()) { f._segBusy = false; f._segInflight = 0; } this.pending.clear(); };
    this.worker.postMessage({ type: 'hello' });
    // porta para o processo nativo (só no programa instalado/Electron): chega por window.postMessage e vai inteira para o worker
    this.pedirPorta();
  }
  pedirPorta() {
    const D = window.projDesktop;
    if (D && D.segPort) {
      const onMsg = (e) => { if (e.source === window && e.data && e.data.type === 'seg:port' && e.ports && e.ports[0]) { window.removeEventListener('message', onMsg); this.worker.postMessage({ type: 'port' }, [e.ports[0]]); } };
      window.addEventListener('message', onMsg); D.segPort();
    }
  }
  // O processo nativo morreu (aviso do processo principal): solta os pedidos que esperavam por ele e pede a porta de novo, o que
  // sobe outro processo. Enquanto ele não volta (ou se cair mais de 3 vezes na sessão), a reserva pela WebGPU segura a máscara.
  nativoSaiu() {
    if (!this.worker) return;
    for (const f of this.pending.values()) { f._segBusy = false; f._segInflight = 0; } this.pending.clear();
    this.native = false; this.natFails = 0; this.saiuPor = 'processo nativo caiu (' + new Date().toISOString() + ')'; this.worker.postMessage({ type: 'nativoSaiu' });
    if (++this.reaberturas > 3) { this.err = 'O processo de tirar o fundo caiu várias vezes; seguindo pela WebGPU'; return; }
    this.err = 'O processo de tirar o fundo parou; reabrindo (a máscara segue pela WebGPU enquanto isso)';
    this.pedirPorta();
  }
  frameOf(c) {
    if (c.player && c.player.frame) return c.player.frame;
    const el = c.el; if (!el) return null;
    if (el instanceof HTMLVideoElement) return el.readyState >= 2 ? el : null;
    if (el instanceof HTMLImageElement) return el.complete && el.naturalWidth ? el : null;
    return el;   // canvas (texto, espelho do laser)
  }
  // manda o quadro do clipe para o worker; a máscara volta pela mensagem
  async run(c, f, kind) {
    const src = this.frameOf(c); if (!src) return false;
    const q = Math.max(1, Math.min(2, this.quality(f)));
    const [W, H] = this.dims(kind, q);
    if (!f._segId) { f._segId = this.nextId++; (this.byFx || (this.byFx = new Map())).set(f._segId, f); }   // id do efeito (memória da suavidade no tempo no processo nativo)
    if (f._maskSrc !== c || kind !== 'ppmattingv2') { f._box = null; f._semPessoa = 0; }   // outro clipe, ou a Baixa: sem caixa
    const reset = f._maskSrc !== c || !!f._boxReset; f._boxReset = false; f._maskSrc = c; f._segClip = c; f._segKind = kind;
    // 12-37: Média e Alta recortam só na caixa onde há pessoa (f._box, em fração do clipe, de cima para baixo); a cada 4 pedidos vai
    // também o clipe inteiro para o detector refazer a caixa
    const det = kind === 'ppmattingv2' && ((f._segN = (f._segN || 0) + 1) % 4 === 1), box = kind === 'ppmattingv2' ? f._box : null;
    f._segBusy = true;
    const tb0 = performance.now();
    // nativo: o quadro reduzido é pedido à placa (leitura assíncrona) e vai ao processo quando ela terminar (pollReads);
    // WebGPU (reserva): bitmap para o worker
    if (this.native) {   // o motor lê o quadro na cadeia de efeitos (a entrada deste efeito), no próximo render; pollReads manda ao processo
      f._segWant = { W, H, meta: { W, H, kind, q, reset, det, box, ts: this.engine.segMedidas ? { pede: (performance.timeOrigin + performance.now()) } : undefined }, fail: () => { f._segBusy = (f._segInflight || 0) > 0; } };
      return true;
    }
    let bitmap; try { bitmap = await createImageBitmap(src, { resizeWidth: W, resizeHeight: H, resizeQuality: 'medium' }); } catch (e) { f._segBusy = false; return false; }
    this.tBitmap = (this.tBitmap || 0) + (performance.now() - tb0 - (this.tBitmap || 0)) * 0.2;   // tempo do createImageBitmap (medição)
    this.send(f, { W, H, kind, q, reset }, bitmap, null);
    return true;
  }
  // manda o quadro ao worker (e dele ao nativo): bitmap ou pixels prontos
  send(f, m, bitmap, rgba) {
    const p = f.params || {}, id = this.nextId++;   // id do pedido
    this.pending.set(id, f); f._segSent = performance.now(); f._segInflight = (f._segInflight || 0) + 1;
    (this.metas || (this.metas = new Map())).set(id, { rect: m.rect, img: m.img });   // 12-36: onde o clipe está e a imagem que o modelo viu
    const rr = m.rect || { w: 1, h: 1 }, asp = (this.engine.canvas.width * rr.w) / (this.engine.canvas.height * rr.h);
    if (m.clip) f._clipAsp = (this.engine.canvas.width * m.clip.w) / (this.engine.canvas.height * m.clip.h);   // proporção do clipe na tela (para a caixa)
    const det = m.detBuf || null; if (m.ts) m.ts.envia = (performance.timeOrigin + performance.now());   // 12-38: carimbos de tempo por etapa (só com engine.segMedidas, um vetor que a medição liga)
    this.worker.postMessage({ type: 'run', id, fx: f._segId, bitmap, rgba, W: m.W, H: m.H, kind: m.kind, q: m.q, ratio: this.rvm.ratio, reset: m.reset, native: this.native, det, dW: m.dW, dH: m.dH, ts: m.ts,
      // alt/area: o pedaço do clipe que a máscara cobre (a caixa da pessoa): borda e pontinhos seguem medidos no clipe, como sem a caixa
      params: { alta: m.q >= 2, tsmooth: Math.min(0.98, Math.max(0, p.tsmooth ?? 0)), fill: p.fill >= 0.5, specks: Math.max(0, p.specks || 0), hard: p.hard >= 0.5, soft: Math.max(0, p.soft || 0), refine: Math.max(0, p.refine || 0), aspect: asp, alt: m.clip ? (rr.h || 1) / m.clip.h : 1, area: m.clip ? ((rr.w || 1) * (rr.h || 1)) / (m.clip.w * m.clip.h) : 1 } }, [...(rgba ? [rgba.buffer] : [bitmap]), ...(det ? [det.buffer] : [])]);
  }
  // leituras da placa à espera (em ordem, por efeito): quando a placa terminou a mais antiga, os pixels vão ao processo;
  // leitura que não termina em 1 s é descartada
  pollReads() {
    this.pollT = null; if (!this.reads.size) return;
    for (const f of this.reads) {
      const q = f._segReads || [];
      while (q.length) {
        const { rd, meta } = q[0]; let rgba = null;
        if (meta.ts && !meta.ts.poll) meta.ts.poll = (performance.timeOrigin + performance.now());   // 12-38: primeira vez que a janela olhou a leitura
        if (meta.detRd && !meta.detBuf) {   // 12-37: o clipe inteiro para o detector, lido junto; espera os dois
          let b = null; try { b = this.engine.pollReadClipFrame(meta.detRd); } catch (e) { b = null; }
          if (b) { meta.detBuf = b; meta.detRd = null; }
          else if (performance.now() - rd.t0 > 1000) { this.engine.cancelReadClipFrame(meta.detRd); meta.detRd = null; }
          else break;
        }
        try { rgba = this.engine.pollReadClipFrame(rd); } catch (e) { rgba = null; }
        if (rgba) { if (meta.ts) meta.ts.placa = (performance.timeOrigin + performance.now()); q.shift(); this.tBitmap = (this.tBitmap || 0) + (performance.now() - rd.t0 - (this.tBitmap || 0)) * 0.2; this.send(f, meta, null, rgba); continue; }
        if (performance.now() - rd.t0 > 1000) { q.shift(); this.engine.cancelReadClipFrame(rd); continue; }
        break;   // a placa ainda não acabou esta; as seguintes vêm depois dela
      }
      if (!q.length) { this.reads.delete(f); f._segBusy = (f._segInflight || 0) > 0; }
    }
    if (this.reads.size) this.pollSoon();
  }
  // 12-37: caixa onde o modelo vai olhar. Junta as pessoas achadas, amplia 1,3× e leva à proporção 480:384 (na proporção do clipe na
  // tela); se não couber no clipe, é o clipe inteiro (o caminho de sempre: só muda quando a pessoa é pequena no quadro). Para não
  // tremer, a caixa só muda quando a nova sai da atual ou fica bem menor; sem pessoa em duas leituras seguidas, volta ao clipe inteiro.
  // Trocar de caixa zera a memória da suavidade (a máscara anterior estava noutro enquadramento).
  caixa(f, boxes) {
    const A = f._clipAsp || 16 / 9, MG = 1.3, PR = 480 / 384;
    let alvo = null;
    if (boxes && boxes.length) {
      let x0 = 1, y0 = 1, x1 = 0, y1 = 0; for (const b of boxes) { x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
      let cx = (x0 + x1) / 2 * A, cy = (y0 + y1) / 2, w = (x1 - x0) * A * MG, h = (y1 - y0) * MG;
      if (w / h < PR) w = h * PR; else h = w / PR;
      if (w < A * 0.98 && h < 0.98) {
        const X0 = Math.min(Math.max(cx - w / 2, 0), A - w), Y0 = Math.min(Math.max(cy - h / 2, 0), 1 - h);
        alvo = [X0 / A, Y0, (X0 + w) / A, Y0 + h];
      }
      f._semPessoa = 0;
    } else if ((f._semPessoa = (f._semPessoa || 0) + 1) < 2) return;   // uma leitura sem ninguém ainda não desfaz a caixa
    const cur = f._box;
    if (!alvo && !cur) return;
    if (alvo && cur) {
      const dentro = alvo[0] >= cur[0] && alvo[1] >= cur[1] && alvo[2] <= cur[2] && alvo[3] <= cur[3];
      const ar = b => (b[2] - b[0]) * (b[3] - b[1]);
      if (dentro && ar(alvo) > 0.5 * ar(cur)) return;
    }
    f._box = alvo; f._boxReset = true;
  }
  pollSoon() { if (this.pollT == null) this.pollT = setTimeout(() => this.pollReads(), 2); }
  upload(f, mask, W, H) {
    const gl = this.gl;
    if (!f._maskTex) {
      f._maskTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, f._maskTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.bindTexture(gl.TEXTURE_2D, f._maskTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, W, H, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, mask);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }
  // a cada quadro: para cada clipe no ar com o efeito, manda um quadro quando passou 1/fps do modelo escolhido
  tick(layers, liveClip, now) {
    if (this.fatal) return;
    // pedido que não volta em 3 s: libera o efeito; se o nativo falhar três vezes seguidas, cai para a WebGPU
    for (const [id, f] of this.pending) if (performance.now() - f._segSent > 3000) { this.pending.delete(id); f._segInflight = Math.max(0, (f._segInflight || 0) - 1); f._segBusy = false; if (this.native && ++this.natFails >= 3) { this.native = false; this.err = 'Modelo nativo parou de responder; usando WebGPU'; this.saiuPor = 'sem resposta em 3 s (' + new Date().toISOString() + ')'; } }
    for (const L of layers) {
      const c = liveClip(L); if (!c) continue;
      for (const f of [...(c.fx || []), ...(L.fx || [])]) {
        if (f.id !== 'backgroundremoval' || f.bypass) continue;
        if (!this.worker) this.start();
        if (!this.ready) continue;
        if (this.quality(f) >= 1 && !this.gpu && !this.avisou) { this.avisou = true; this.err = 'Qualidade Média/Alta precisa de WebGPU; usando a Baixa'; }
        const kind = this.kindOf(f); f._segSeen = performance.now() / 1000;
        const fps = this.fpsOf(kind);
        const emVoo = (f._segReads ? f._segReads.length : 0) + (f._segInflight || 0) + (f._segWant ? 1 : 0);   // leituras na placa + pedidos no processo + pedido à espera do render
        if (emVoo >= (this.native ? 3 : 1) || now - (f._maskAt || 0) < 1 / fps) continue;
        f._maskAt = now; this.run(c, f, kind);
      }
    }
  }
}
