// Gravação da composição (ou de uma tela) em WebM, com o MediaRecorder do navegador, no
// formato do painel Gravar do Resolume: fonte, mídia, preset, início e parada.
export class Recorder {
  // ctx: { compCanvas, screens(), screenCanvas(sc), desktop, toast, onChange(), dir (pasta de destino opcional) }
  constructor(ctx) {
    this.c = ctx; this.state = 'idle'; this.files = []; this.rec = null; this.chunks = []; this.t0 = 0; this.timer = null;
    // after: 'clip' = a gravação vira um clipe na grade (como o Resolume), 'show' = abre a pasta, 'nothing'
    this.opts = { source: 'comp', after: 'clip', media: 'video', preset: 'normal', start: 'now', startSecs: 3, stop: 'manual', stopSecs: 10, res: 'fonte', fps: 30, fmt: 'webm' };   // res/fps/fmt: OUTPUT › Formato das saídas (12-29)
    if (ctx.desktop) ctx.desktop.rec.list(ctx.dir).then(l => { this.files = l; ctx.onChange(); }).catch(() => { });
  }
  screens() { return this.c.screens(); }
  elapsed() { const s = Math.floor((performance.now() - this.t0) / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  // Record: começa já, no próximo disparo ou depois de N segundos
  start() {
    if (this.state !== 'idle') return;
    const o = this.opts;
    if (o.start === 'now') this.begin();
    else { this.state = 'armed'; if (o.start === 'after') this.timer = setTimeout(() => this.begin(), o.startSecs * 1000); this.c.onChange(); }
  }
  // chamado pela grade a cada disparo de clipe
  onTrigger() { if (this.state === 'armed' && this.opts.start === 'trigger') this.begin(); }
  async begin() {
    if (this.state === 'recording' || this.state === 'starting') return;
    clearTimeout(this.timer);
    const o = this.opts; const antes = this.state; this.state = 'starting';   // o microfone demora a responder: um segundo pedido nesse meio-tempo não cria outro gravador
    let canvas = this.c.compCanvas; this.tela = null;
    // gravando uma tela, ela passa a ser desenhada mesmo com a janela de saída fechada (o laço olha recorder.tela); antes o arquivo saía vazio
    if (o.source.startsWith('screen:')) { const sc = this.screens().find(s => String(s.id) === o.source.slice(7)); if (sc) { canvas = this.c.screenCanvas(sc); this.tela = sc; } }
    // resolução diferente da fonte: um canvas do tamanho pedido recebe a fonte encaixada a cada quadro
    this.escala = null;
    if (o.res && o.res !== 'fonte') {
      const [w, h] = o.res.split('x').map(Number);
      if (w && h && (w !== canvas.width || h !== canvas.height)) {
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), src = canvas;
        const pinta = () => { if (this.escala !== pinta) return; const k = Math.min(w / src.width, h / src.height), dw = src.width * k, dh = src.height * k; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh); requestAnimationFrame(pinta); };
        this.escala = pinta; pinta(); canvas = cv;
      }
    }
    this.cvGravado = { w: canvas.width, h: canvas.height };
    const stream = canvas.captureStream(o.fps || 30); this.stream = stream;
    if (o.media === 'video+mic') { try { const mic = await navigator.mediaDevices.getUserMedia({ audio: true }); for (const t of mic.getAudioTracks()) stream.addTrack(t); } catch (e) { this.c.toast('Sem microfone: ' + e.message); } }
    const bps = { high: 20e6, normal: 8e6, low: 3e6 }[o.preset] || 8e6;
    // VP8 primeiro: codifica mais leve que o VP9 e não rouba quadros da composição enquanto grava
    const mime = ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)) || '';
    this.chunks = []; this.disco = null; this.fila = Promise.resolve(); this.erroDisco = '';
    try { this.rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: bps }); } catch (e) { this.c.toast('Não consegui gravar: ' + e.message); this.state = 'idle'; this.tela = null; this.c.onChange(); return; }
    // no programa instalado, cada segundo gravado vai direto para o arquivo (na ordem); sem ele (navegador), fica na memória como antes
    const D = this.c.desktop;
    if (D && D.rec && D.rec.begin) {
      const d = new Date(), pad = (n) => String(n).padStart(2, '0');
      this.nome = `gravacao-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.webm`;
      try { this.disco = await D.rec.begin(this.nome, this.c.dir); } catch (e) { this.disco = null; }
    }
    this.rec.ondataavailable = (e) => {
      if (!e.data || !e.data.size) return;
      if (this.disco == null) { this.chunks.push(e.data); return; }
      const id = this.disco, parte = e.data;
      this.fila = this.fila.then(async () => { if (this.erroDisco) return; try { await D.rec.chunk(id, new Uint8Array(await parte.arrayBuffer())); } catch (err) { this.erroDisco = err.message || String(err); this.c.toast('A gravação parou de ir para o disco: ' + this.erroDisco); } });
    };
    this.rec.onstop = () => this.finish();
    this.rec.start(1000); this.t0 = performance.now(); this.state = 'recording';
    if (o.stop === 'after') this.timer = setTimeout(() => this.stop(), o.stopSecs * 1000);
    this.tick = setInterval(() => this.c.onChange(), 1000);
    this.c.onChange();
  }
  stop() {
    clearTimeout(this.timer); clearInterval(this.tick);
    if (this.state === 'armed') { this.state = 'idle'; this.c.onChange(); return; }
    if (this.rec && this.rec.state !== 'inactive') this.rec.stop();
  }
  // chamado pela grade quando o último clipe no ar acaba
  onAllEnded() { if (this.state === 'recording' && this.opts.stop === 'ended') this.stop(); }
  async finish() {
    this.state = 'idle'; this.tela = null; this.escala = null;
    try { if (this.stream) for (const t of this.stream.getTracks()) t.stop(); } catch { } this.stream = null;   // solta o microfone e a captura do canvas
    if (this.disco != null) {   // gravação em pedaços: espera o último pedaço chegar ao disco e fecha o arquivo
      const id = this.disco; this.disco = null;
      try {
        await this.fila; const info = await this.c.desktop.rec.end(id);
        if (!info.size) this.c.toast('A gravação saiu vazia: ' + info.name);
        else {
          if (this.opts.fmt === 'mp4' && this.c.desktop.rec.mp4) { this.c.toast('Convertendo para MP4…'); try { const m = await this.c.desktop.rec.mp4(info.path); Object.assign(info, m); } catch (e) { this.c.toast('Ficou em WebM (não converteu: ' + e.message + ')'); } } this.files.push(info); this.c.toast('Gravado: ' + info.name + ' (' + (info.size / 1e6).toFixed(1) + ' MB)'); if (this.opts.after === 'show') this.c.desktop.rec.show(info.path); if (this.opts.after === 'clip' && this.c.toClip) await this.c.toClip(info.path, info.name, null); }
      } catch (e) { this.c.toast('Não consegui salvar: ' + e.message); }
      this.c.onChange(); return;
    }
    const blob = new Blob(this.chunks, { type: 'video/webm' }); this.chunks = [];
    const d = new Date(), pad = (n) => String(n).padStart(2, '0');
    const name = `gravacao-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.webm`;
    if (this.c.desktop) {
      try {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const info = await this.c.desktop.rec.save(name, bytes, this.c.dir);
        this.files.push(info); this.c.toast('Gravado: ' + info.name + ' (' + (info.size / 1e6).toFixed(1) + ' MB)');
        if (this.opts.after === 'show') this.c.desktop.rec.show(info.path);
        if (this.opts.after === 'clip' && this.c.toClip) await this.c.toClip(info.path, info.name, null);
      } catch (e) { this.c.toast('Não consegui salvar: ' + e.message); }
    } else if (this.opts.after === 'clip' && this.c.toClip) {
      await this.c.toClip('', name, new File([blob], name, { type: 'video/webm' }));
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    }
    this.c.onChange();
  }
}
