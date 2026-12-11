// Reprodutor próprio de vídeo, como o do Resolume: lê o MP4/MOV (mp4box.js), decodifica os
// quadros com WebCodecs (placa de vídeo) e guarda os últimos num cache. Tocar para a frente,
// para trás, pular, esfregar e mudar a velocidade viram só "qual quadro mostrar agora".
// Usado nos arquivos preparados (.proj.mp4: H.264 todo intra, cada quadro é chave). Em
// arquivos comuns também funciona, mas a ré precisa decodificar o grupo de quadros inteiro.
//
// Imita a interface do <video> (currentTime, paused, play, pause, playbackRate, ended) para
// o transporte em clips.js não precisar saber qual dos dois está por baixo.
//
// Híbrido (2026-10-14): tocando para a frente a 1x, quem mostra o quadro é o <video> escondido
// (a decodificação de vídeo do Windows, a mesma dos clipes comuns; `live`). O WebCodecs só entra
// em pausa, pulo, esfregar, ré e velocidade diferente de 1x. Três decodificadores WebCodecs o
// tempo todo derrubavam o processo de GPU (na placa) ou ficavam para trás (por software).
// 2026-12-05 (12-34): o WebCodecs volta para a placa por padrão; com o híbrido, ele só trabalha fora da 1x.
import * as MP4Box from './vendor/mp4box.all.mjs';

const CACHE = 45;        // quadros decodificados guardados (1,5 s a 30 fps); cada um é um quadro inteiro na placa
const DATA_CACHE = 240;  // amostras comprimidas guardadas (8 s a 30 fps); o resto fica no disco
const PREFETCH = 24;     // amostras lidas adiantado na direção em que toca
const PONTE = 0.25;      // segundos que a volta do loop do Lízu tocando pelo <video> sai dos quadros já decodificados (12-34)
const PLACA_MAX = 2;     // vídeos do Lízu decodificando na placa ao mesmo tempo (o resto vai no processador; 12-34)

export class FramePlayer {
  constructor(path, desktop, url) {
    this.path = path; this.desktop = desktop; this.url = url;
    this.samples = []; this.allIntra = false; this.w = 0; this.h = 0; this.fps = 30; this.duration = 0; this.codec = '';
    this.time = 0; this.paused = true; this.playbackRate = 1; this.ended = false; this.ready = false;
    this.cache = new Map(); this.order = []; this.frame = null; this.frameIndex = -1; this.frameId = 0;
    this.decoder = null; this.decodedUpTo = -1; this.pending = null; this.audio = null;
    this.data = new Map(); this.dataOrder = [];   // amostra → bytes comprimidos, só uma janela em volta do que toca
    this.inflight = new Set(); this.lastOutAt = 0; this.pendingAt = 0;   // o que já foi mandado decodificar e ainda não voltou
    this.live = false;   // true = o <video> escondido está mostrando (frente, 1x)
    this.ponte = null;   // volta do loop tocando pelo <video>: os primeiros quadros saem do WebCodecs enquanto o <video> busca o começo (12-34)
    this.ajuste = 0;     // segundos de mídia entre a grade de quadros da composição e o instante real do desenho (app.js, 12-34)
  }
  // lê um trecho do arquivo: pelo processo principal (instalado) ou por Range na URL app://media
  async read(off, len) {
    if (this.desktop && this.path) { const r = await this.desktop.media.readRange(this.path, off, len); return r.data; }
    const r = await fetch(this.url, { headers: { Range: 'bytes=' + off + '-' + (off + len - 1) } }); return r.arrayBuffer();
  }
  get currentTime() { return this.time; }
  set currentTime(t) {
    t = Math.max(0, Math.min(this.duration, t)); const volta = this.live && this.allIntra && t < this.time - 0.5 && this.cache.has(this.indexAt(t));
    this.time = t; this.ended = false;
    if (this.live && this.audio) {   // tocando pelo <video>, o pulo vai para ele
      // volta do loop: o <video> leva alguns quadros para buscar o começo e perdia 2 a 12 deles (12-34). Ele busca um pouco à
      // frente (PONTE s) e espera parado; até o relógio chegar lá, a imagem sai dos quadros do começo já decodificados (preparaVolta)
      if (volta) { const alvo = Math.min(this.duration, t + PONTE); try { this.audio.pause(); this.audio.currentTime = alvo; } catch { } this.ponte = { at: performance.now(), alvo }; this.show(); }
      else { try { this.audio.currentTime = this.time; } catch { } }
    } else this.want();
  }
  // perto do fim de um loop tocando pelo <video>: decodifica os primeiros quadros de onde ele vai voltar (só arquivo todo intra)
  async preparaVolta(t0) {
    if (!this.allIntra || !this.ready || this.preparando || this.decoder.state !== 'configured') return;
    const a = this.indexAt(t0), b = Math.min(this.samples.length - 1, this.indexAt(t0 + PONTE + 0.15)), list = [];
    for (let i = a; i <= b; i++) if (!this.cache.has(i) && !this.inflight.has(i)) list.push(i);
    if (!list.length) return;
    this.preparando = true;
    try { await this.ensure(a, b); if (this.ready && this.decoder.state === 'configured') { for (const i of list) this.feed(this.samples[i]); this.decoder.flush().catch(() => { }); } }
    catch { } finally { this.preparando = false; }
  }
  play() { this.paused = false; this.ended = false; this.want(); return Promise.resolve(); }
  pause() { this.paused = true; if (this.audio) this.audio.pause(); }

  async load() {
    // lê o começo do arquivo em pedaços de 2 MB até o mp4box ter o cabeçalho (moov); os arquivos
    // preparados têm o moov na frente (+faststart). A tabela de amostras diz onde cada quadro
    // está no disco; os bytes só são lidos quando o quadro vai ser decodificado.
    const file = MP4Box.createFile(); let track = null, trak = null, err = null;
    file.onError = (e) => { err = new Error('MP4: ' + e); };
    file.onReady = (info) => { track = info.videoTracks && info.videoTracks[0]; if (track) trak = file.getTrackById(track.id); else err = new Error('o arquivo não tem vídeo'); };
    let pos = 0; const CH = 2 * 1024 * 1024, LIMIT = 512 * 1024 * 1024;
    while (!track && !err && pos < LIMIT) {
      const ab = await this.read(pos, CH); if (!ab || !ab.byteLength) break;
      let mb = ab; try { mb = MP4Box.MP4BoxBuffer.fromArrayBuffer(ab, pos); } catch { ab.fileStart = pos; }
      const next = file.appendBuffer(mb); pos = typeof next === 'number' && next > pos ? next : pos + ab.byteLength;
    }
    if (err) throw err; if (!track || !trak || !trak.samples || !trak.samples.length) throw new Error('não consegui ler o MP4');
    this.w = track.video.width; this.h = track.video.height; this.codec = track.codec; this.timescale = track.timescale;
    this.duration = track.duration / track.timescale; this.fps = track.nb_samples / Math.max(0.001, this.duration);
    this.samples = trak.samples.map(s => ({ t: s.cts / s.timescale, dur: s.duration / s.timescale, key: !!s.is_sync, off: s.offset, size: s.size })).sort((a, b) => a.t - b.t);
    this.samples.forEach((s, i) => s.i = i);
    this.allIntra = this.samples.every(s => s.key);
    // descrição do codec (avcC/hvcC/vpcC/av1C) para o VideoDecoder
    const entry = trak.mdia.minf.stbl.stsd.entries[0];
    const box = entry.avcC || entry.hvcC || entry.vpcC || entry.av1C;
    let description;
    if (box) { const ds = new MP4Box.DataStream(undefined, 0, (MP4Box.Endianness && MP4Box.Endianness.BIG_ENDIAN) ?? false); box.write(ds); description = new Uint8Array(ds.buffer, 8); }
    // no máximo PLACA_MAX vídeos decodificando na placa ao mesmo tempo, os outros no processador: com 2 do 4K na ré, 2 Background
    // Removal e as duas saídas, a placa engasgava e o programa parava (1 a 2 qps por vários segundos; 12-34)
    // e só os que passam de Full HD a 30 qps em pixels por segundo: até isso o processador dá conta (ré e 2x com 0 repetidos);
    // a placa fica para o 4K e para o 1080p60 (que no processador, a 2x, repetia 48 e pulava 57 em 5 s)
    // 12-35: com o recorte de fundo ligado (FramePlayer.comIA) nenhum vai para a placa, como no Resolume 7.29
    const naPlaca = !window.__projSoftDecode && !FramePlayer.comIA && this.w * this.h * Math.min(120, this.fps || 30) > 1920 * 1080 * 30 * 1.2 && FramePlayer.naPlaca < (window.__projPlacaMax ?? PLACA_MAX);
    if (naPlaca) { FramePlayer.naPlaca++; this.ocupaPlaca = true; }
    this.config = { codec: this.codec, codedWidth: this.w, codedHeight: this.h, hardwareAcceleration: naPlaca ? 'prefer-hardware' : 'prefer-software', optimizeForLatency: true };   // na placa é o padrão desde 2026-12-05 (app.js); um erro da placa passa só este vídeo para o processador (newDecoder)
    if (description) this.config.description = description;
    if (!(await VideoDecoder.isConfigSupported(this.config)).supported) { this.config.hardwareAcceleration = 'no-preference'; if (!(await VideoDecoder.isConfigSupported(this.config)).supported) throw new Error('codec não suportado: ' + this.codec); }
    this.newDecoder();
    this.ready = true; this.want();
    await new Promise(r => { const t0 = Date.now(); const chk = () => (this.frame || Date.now() - t0 > 4000) ? r() : setTimeout(chk, 20); chk(); });
    return this;
  }
  // garante os bytes das amostras a..b (uma leitura só quando estão em sequência no arquivo)
  async ensure(a, b) {
    const S = this.samples, miss = [];
    for (let i = Math.max(0, a); i <= Math.min(S.length - 1, b); i++) if (!this.data.has(i)) miss.push(i);
    if (!miss.length) return;
    let lo = Infinity, hi = -1; for (const i of miss) { lo = Math.min(lo, S[i].off); hi = Math.max(hi, S[i].off + S[i].size); }
    if (hi - lo <= 48 * 1024 * 1024) { const ab = await this.read(lo, hi - lo); for (const i of miss) this.data.set(i, new Uint8Array(ab, S[i].off - lo, S[i].size)); }
    else for (const i of miss) this.data.set(i, new Uint8Array(await this.read(S[i].off, S[i].size)));
    for (const i of miss) this.dataOrder.push(i);
    while (this.dataOrder.length > DATA_CACHE) this.data.delete(this.dataOrder.shift());
  }
  newDecoder() {
    if (this.decoder) { try { this.decoder.close(); } catch { } }
    // 12-35: vale também para a cópia de clipe (clips.js copia a config) e para a troca de quem já tocava na placa (setIA)
    if (FramePlayer.comIA && this.config.hardwareAcceleration === 'prefer-hardware') { this.config.hardwareAcceleration = 'prefer-software'; this.soltaPlaca(); }
    FramePlayer.vivos.add(this);
    this.decoder = new VideoDecoder({
      output: (vf) => this.onFrame(vf),
      error: (e) => { console.warn('VideoDecoder', e); this.decodedUpTo = -1; this.pending = null;
        // na placa por padrão (12-34): se ela falhar neste vídeo, ele passa para o processador e os outros seguem na placa
        if (this.config.hardwareAcceleration === 'prefer-hardware') { this.config.hardwareAcceleration = 'prefer-software'; this.soltaPlaca(); this.caiuPlaca = (this.caiuPlaca || 0) + 1; this.erroPlaca = String(e && (e.message || e)).slice(0, 200); console.warn('Lízu: placa falhou em ' + (this.path || this.url) + '; segue no processador'); queueMicrotask(() => { try { this.newDecoder(); this.want(); } catch { } }); } },
    });
    this.decoder.configure(this.config); this.decodedUpTo = -1; this.inflight.clear(); this.lastOutAt = performance.now();
  }
  indexAt(t) {   // amostra cujo tempo contém t
    // relógio bem na divisa entre dois quadros (depois de um pulo para um segundo redondo, andando de quadro em quadro): o erro de
    // arredondamento decidia ora um, ora o outro, e a ré do Lízu saía repetido-pulado-repetido (35 + 34 em 6 s; 12-34). Meio
    // milissegundo a mais faz a divisa cair sempre no quadro que começa ali
    t += 5e-4;
    const s = this.samples; let lo = 0, hi = s.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m].t <= t) lo = m; else hi = m - 1; }
    return lo;
  }
  onFrame(vf) {
    const idx = Math.round(vf.timestamp / 1e6 * 1000);   // o timestamp carrega o índice (ver want)
    this.inflight.delete(idx); this.lastOutAt = performance.now();
    if (this.cache.has(idx)) { this.cache.get(idx).close(); this.order = this.order.filter(i => i !== idx); }
    this.cache.set(idx, vf); this.order.push(idx);
    while (this.order.length > CACHE) { const old = this.order.shift(); if (old !== this.frameIndex) { const f = this.cache.get(old); if (f) f.close(); this.cache.delete(old); } else this.order.push(old); }
    if (this.pending != null && idx === this.pending) this.pending = null;
    this.show();
  }
  show() {
    // o quadro é o do instante da grade da composição (e não o do desenho, que cai na batida do monitor uns ms depois):
    // sem isso, tocando por aqui (ré, velocidade, pausa) saía quadro repetido seguido de pulado (12-34)
    const idx = this.indexAt(Math.max(0, Math.min(this.duration, this.time - this.ajuste)));
    // mostra o quadro pedido; se ainda não chegou, o vizinho do lado já passado (para a frente, o anterior; na ré, o seguinte),
    // para a imagem nunca voltar e avançar de novo (12-34); sem nenhum desses perto, o mais perto já decodificado
    let best = this.cache.has(idx) ? idx : -1;
    if (best < 0) { const back = this.reverse; let bd = Infinity, bl = -1, ld = Infinity;
      for (const k of this.cache.keys()) { const d = Math.abs(k - idx); if (d < bd) { bd = d; best = k; } if ((back ? k > idx : k < idx) && d < ld) { ld = d; bl = k; } }
      if (bl >= 0 && ld <= 6) best = bl; else if (bd > 6) best = -1;
      // decodificador atrás do relógio (4K a 2x: chega tudo mais de 6 quadros atrasado): mostra o mais novo que chegou, desde que
      // ande para a frente do que está na tela; antes a imagem congelava no último quadro (andou 12 de 238 em 5 s; 12-34)
      if (best < 0 && bl >= 0 && (this.frameIndex < 0 || (back ? bl < this.frameIndex : bl > this.frameIndex))) best = bl; }
    if (best >= 0 && best !== this.frameIndex) { this.frame = this.cache.get(best); this.frameIndex = best; this.frameId++; }
  }
  // pede ao decodificador o quadro do tempo atual
  want() {
    if (!this.ready || !this.samples.length) return;
    const idx = this.indexAt(this.time);
    if (this.cache.has(idx)) { this.show(); if (!this.paused || this.reverse) this.adianta(idx); return; }
    const now = performance.now();
    if (this.pending === idx && now - this.pendingAt < 400) return;   // já pedido há pouco; se não voltar em 400 ms, pede de novo
    this.pending = idx; this.pendingAt = now;
    this.decodeAt(idx).catch((e) => { console.warn('decode', e.message || e); if (this.pending === idx) this.pending = null; });
  }
  // tocando (ou na ré) com o quadro de agora já pronto: pede os próximos antes de precisar. Sem isso o lote seguinte só era
  // pedido quando o quadro já faltava e chegava tarde (ré do Lízu: 5 a 17 quadros repetidos em 6 s; 12-34). Só arquivo todo intra
  async adianta(idx) {
    if (!this.allIntra || this.adiantando || !this.ready) return;
    const S = this.samples, back = this.reverse || this.playbackRate < 0, list = this.proximos(idx, 6).filter(i => i !== idx && !this.cache.has(i) && !this.inflight.has(i));
    if (list.length < 3) return;
    this.adiantando = true;
    try {
      const lo = Math.min(...list), hi = Math.max(...list);
      await this.ensure(back ? Math.max(0, lo - PREFETCH) : lo, back ? hi : Math.min(S.length - 1, hi + PREFETCH));
      if (!this.ready || this.decoder.state !== 'configured' || this.decoder.decodeQueueSize > 10) return;
      for (const i of list) if (!this.cache.has(i) && !this.inflight.has(i)) this.feed(S[i]);
      this.decoder.flush().catch(() => { });
    } catch { } finally { this.adiantando = false; }
  }
  // os quadros que os próximos n desenhos da composição vão pedir: a 2x só um em cada dois, a 4x um em cada quatro. Decodificar
  // todos os vizinhos gastava o decodificador com quadros que nunca aparecem e o 4K ficava para trás (12-34)
  proximos(idx, n) {
    const back = this.reverse || this.playbackRate < 0, passo = Math.abs(this.playbackRate || 1) / (globalThis.__motorQps || 30), out = [idx];   // __motorQps: qps da composição (app.js)
    if (this.paused && !this.reverse) return out;
    for (let k = 1; out.length <= n && k <= n * 4; k++) { const i = this.indexAt(Math.max(0, Math.min(this.duration, this.time + (back ? -1 : 1) * k * passo))); if (i !== out[out.length - 1] && i >= 0 && i < this.samples.length) out.push(i); if ((back && i === 0) || (!back && i === this.samples.length - 1)) break; }
    return out;
  }
  feed(s) { this.decoder.decode(new EncodedVideoChunk({ type: s.key ? 'key' : 'delta', timestamp: Math.round(s.i * 1e3), duration: Math.round(s.dur * 1e6), data: this.data.get(s.i) })); this.inflight.add(s.i); }
  async decodeAt(idx) {
    const S = this.samples, back = this.playbackRate < 0 || this.reverse;
    // vigia: decodificador que ficou mudo com fila cheia é recriado (acontece no modo por software sob carga)
    if (this.decoder.state !== 'configured' || (this.decoder.decodeQueueSize > 0 && performance.now() - this.lastOutAt > 1500)) this.newDecoder();
    if (this.allIntra) {
      // cada quadro é chave: pede o quadro de agora e, tocando, um ou dois adiante; nunca deixa a fila crescer.
      // Se o decodificador está atrasado, este quadro é solto e o próximo pedido pega o quadro atual.
      // o de agora e os 6 que os próximos desenhos vão pedir (2 adiante deixava a ré chegar atrasada às vezes; 12-34)
      const list = this.proximos(idx, 6).filter(i => !this.cache.has(i) && !this.inflight.has(i));
      if (!list.length) return;
      const pre = back ? Math.max(0, idx - PREFETCH) : Math.min(S.length - 1, idx + PREFETCH);
      await this.ensure(Math.min(idx, pre), Math.max(idx, pre));
      if (this.pending !== idx || !this.ready || this.decoder.state !== 'configured') return;
      if (this.decoder.decodeQueueSize > 10) return;
      try { for (const i of list) if (!this.cache.has(i) && !this.inflight.has(i)) this.feed(S[i]); this.decoder.flush().catch(() => { }); }   // o flush faz a placa soltar o quadro em vez de segurá-lo
      catch (e) { console.warn('decode', e.message); this.newDecoder(); this.pending = null; }
      return;
    }
    // arquivo comum: decodifica do quadro chave anterior até o pedido (e, na ré, o grupo inteiro)
    let k = idx; while (k > 0 && !S[k].key) k--;
    const seq = this.decodedUpTo === idx - 1;
    const a = seq ? idx : k, b = Math.min(S.length - 1, Math.max(idx, k + (back ? 60 : 0)));
    const pre = back ? Math.max(0, a - PREFETCH) : Math.min(S.length - 1, b + PREFETCH);
    await this.ensure(Math.min(a, pre), Math.max(b, pre));
    if (this.pending !== idx || !this.ready) return;
    try {
      if (seq && this.decoder.state === 'configured') { feedOne(this, S[idx]); this.decodedUpTo = idx; }
      else { if (this.decoder.state !== 'configured' || this.decodedUpTo >= 0) this.newDecoder(); for (let i = a; i <= b; i++) feedOne(this, S[i]); this.decodedUpTo = b; }
      this.decoder.flush().catch(() => { });
    } catch (e) { console.warn('decode', e.message); this.newDecoder(); this.pending = null; }
  }
  // chamado a cada quadro do laço com o tempo passado; o transporte (clips.js) cuida de entrada/saída/modo
  advance(dt, reverse) {
    this.reverse = reverse;
    const a = this.audio;
    if (this.ponte) {
      // o relógio chegou onde o <video> espera parado e ele já tem o quadro: solta o <video> (ou passou 1,5 s, ou alguém parou/inverteu)
      this.time = Math.min(this.duration, this.time + dt * this.playbackRate);
      const pronto = a && !a.seeking && a.readyState >= 2, chegou = pronto && this.time >= this.ponte.alvo - 0.5 / (this.fps || 30);
      if (chegou || this.paused || reverse || !a || performance.now() - this.ponte.at > 1500) {
        this.ponte = null;
        if (a && !this.paused && !reverse) { if (!chegou) { try { a.currentTime = this.time; } catch { } } a.play().catch(() => { }); }
      } else { this.want(); return; }
    }
    const live = !!a && a.readyState >= 2 && !this.paused && !reverse && Math.abs(this.playbackRate - 1) < 0.02;
    if (live) {
      // o <video> toca sozinho e dita o tempo; o WebCodecs descansa
      if (!this.live) { try { if (Math.abs(a.currentTime - this.time) > 0.05) a.currentTime = this.time; } catch { } }
      this.live = true;
      // terminou: fica parado no fim para o transporte (clips.js) decidir; play() num <video> terminado volta ao começo sozinho,
      // e o vai e volta e o "uma vez" do arquivo preparado viravam loop (12-34)
      if (a.paused && !a.ended) a.play().catch(() => { });
      this.time = Math.min(this.duration, a.currentTime);
      if (a.ended || this.time >= this.duration - 1e-3) this.ended = true;
      this.frameIndex = this.indexAt(this.time);
      return;
    }
    if (this.live) { this.live = false; this.frameIndex = -1; }
    if (a && !a.paused) a.pause();
    if (!this.paused && !reverse) { this.time = Math.min(this.duration, this.time + dt * this.playbackRate); if (this.time >= this.duration - 1e-3) this.ended = true; }
    this.want();
  }
  thumb(size = 240) {
    const f = this.frame; if (!f) return '';
    const k = Math.min(size / this.w, size / this.h), c = document.createElement('canvas'); c.width = Math.max(2, Math.round(this.w * k)); c.height = Math.max(2, Math.round(this.h * k));
    try { c.getContext('2d').drawImage(f, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.75); } catch { return ''; }
  }
  soltaPlaca() { if (this.ocupaPlaca) { this.ocupaPlaca = false; FramePlayer.naPlaca = Math.max(0, FramePlayer.naPlaca - 1); } }
  close() { this.soltaPlaca(); FramePlayer.vivos.delete(this); for (const f of this.cache.values()) f.close(); this.cache.clear(); this.data.clear(); this.dataOrder = []; this.ready = false; this.frame = null; if (this.decoder) { try { this.decoder.close(); } catch { } } if (this.audio) { this.audio.pause(); this.audio.src = ''; } }
}
FramePlayer.naPlaca = 0;   // quantos decodificam na placa agora (PLACA_MAX)
// 12-35: decodificação na placa junto com o recorte de fundo (DirectML na mesma placa) derrubava o processo de GPU do
// Chromium (código 34, contexto perdido) em 5 de 8 rodadas da cena de efeitos, e mesmo sem cair parava camada; pelo
// processador, 0 de 3 e sem camada parada. O Resolume 7.29 faz o mesmo: decodifica no processador e deixa a placa para a
// composição e a IA. Enquanto houver recorte (app.js confere a cada segundo), todo Lízu decodifica no processador.
FramePlayer.comIA = false;
FramePlayer.vivos = new Set();   // reprodutores com decodificador aberto (para trocar de placa para processador na hora)
FramePlayer.setIA = (on) => {
  on = !!on; if (on === FramePlayer.comIA) return; FramePlayer.comIA = on;
  if (on) for (const p of FramePlayer.vivos) if (p.decoder && p.config && p.config.hardwareAcceleration === 'prefer-hardware') queueMicrotask(() => { try { p.newDecoder(); p.want(); } catch { } });
};
const feedOne = (p, s) => p.feed(s);
export const isPrepared = (name) => /\.proj\.(mp4|mov)$/i.test(name || '');

// GIF animado (e WebP/AVIF animados): o ImageDecoder do navegador dá cada quadro por índice,
// então o clipe vira um "vídeo" com a mesma interface do FramePlayer: transporte, ré, pulo e
// velocidade. GIF parado (um quadro só) continua sendo imagem (ver clips.js).
export class GifPlayer {
  constructor(url) {
    this.url = url; this.w = 0; this.h = 0; this.duration = 0; this.fps = 0; this.codec = 'gif'; this.allIntra = true;
    this.samples = []; this.time = 0; this.paused = true; this.playbackRate = 1; this.ended = false; this.ready = false;
    this.cache = new Map(); this.order = []; this.frame = null; this.frameIndex = -1; this.frameId = 0; this.pending = null; this.audio = null;
  }
  get currentTime() { return this.time; }
  set currentTime(t) { this.time = Math.max(0, Math.min(this.duration, t)); this.ended = false; this.want(); }
  play() { this.paused = false; this.ended = false; this.want(); return Promise.resolve(); }
  pause() { this.paused = true; }
  async load() {
    const r = await fetch(this.url); const type = (r.headers.get('content-type') || 'image/gif').split(';')[0];
    const buf = await r.arrayBuffer();
    if (typeof ImageDecoder === 'undefined') throw new Error('este navegador não decodifica GIF por quadro');
    this.decoder = new ImageDecoder({ data: buf, type, preferAnimation: true });
    await this.decoder.tracks.ready; await this.decoder.completed;
    const track = this.decoder.tracks.selectedTrack; this.frames = track ? track.frameCount : 1;
    // uma passada para medir cada quadro (o navegador guarda os decodificados)
    let t = 0;
    for (let i = 0; i < this.frames; i++) {
      const { image } = await this.decoder.decode({ frameIndex: i, completeFramesOnly: true });
      if (!i) { this.w = image.displayWidth; this.h = image.displayHeight; }
      const dur = Math.max(0.02, (image.duration || 100000) / 1e6);   // GIF sem atraso: 20 ms, como os navegadores
      this.samples.push({ i, t, dur, key: true }); t += dur;
      if (i < this.frames - 1 || this.frames === 1) image.close(); else this.onFrame(image, i);
    }
    this.duration = t; this.fps = this.frames / Math.max(0.001, t);
    this.ready = true; this.time = 0; this.want();
    await new Promise(r => { const t0 = Date.now(); const chk = () => (this.frameIndex === 0 || Date.now() - t0 > 3000) ? r() : setTimeout(chk, 10); chk(); });
    return this;
  }
  indexAt(t) { const s = this.samples; let lo = 0, hi = s.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m].t <= t) lo = m; else hi = m - 1; } return lo; }
  onFrame(vf, idx) {
    if (this.cache.has(idx)) { this.cache.get(idx).close(); this.order = this.order.filter(i => i !== idx); }
    this.cache.set(idx, vf); this.order.push(idx);
    while (this.order.length > CACHE) { const old = this.order.shift(); if (old !== this.frameIndex) { const f = this.cache.get(old); if (f) f.close(); this.cache.delete(old); } else this.order.push(old); }
    this.show();
  }
  show() {
    const idx = this.indexAt(this.time);
    let best = this.cache.has(idx) ? idx : -1;
    if (best < 0) { let bd = Infinity; for (const k of this.cache.keys()) { const d = Math.abs(k - idx); if (d < bd) { bd = d; best = k; } } if (bd > 6) best = -1; }
    if (best >= 0 && best !== this.frameIndex) { this.frame = this.cache.get(best); this.frameIndex = best; this.frameId++; }
  }
  want() {
    if (!this.ready) return;
    const idx = this.indexAt(this.time);
    if (this.cache.has(idx)) { this.show(); return; }
    if (this.pending === idx) return;
    this.pending = idx;
    this.decoder.decode({ frameIndex: idx, completeFramesOnly: true }).then(({ image }) => { if (this.pending === idx) this.pending = null; this.onFrame(image, idx); }).catch(() => { if (this.pending === idx) this.pending = null; });
  }
  advance(dt, reverse) {
    if (!this.paused && !reverse) { this.time = Math.min(this.duration, this.time + dt * this.playbackRate); if (this.time >= this.duration - 1e-3) this.ended = true; }
    this.want();
  }
  thumb(size = 240) {
    const f = this.frame; if (!f) return '';
    const k = Math.min(size / this.w, size / this.h), c = document.createElement('canvas'); c.width = Math.max(2, Math.round(this.w * k)); c.height = Math.max(2, Math.round(this.h * k));
    try { c.getContext('2d').drawImage(f, 0, 0, c.width, c.height); return c.toDataURL('image/png'); } catch { return ''; }
  }
  clone() { const g = new GifPlayer(this.url); g.decoder = this.decoder; g.frames = this.frames; g.samples = this.samples; Object.assign(g, { w: this.w, h: this.h, duration: this.duration, fps: this.fps }); g.ready = true; g.want(); return g; }
  close() { for (const f of this.cache.values()) f.close(); this.cache.clear(); this.frame = null; /* o decodificador é compartilhado pelas cópias; fica aberto */ }
}
export const isAnimName = (n) => /\.(gif|webp|avif)$/i.test(n || '');
