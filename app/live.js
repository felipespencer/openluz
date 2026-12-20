// Transmitir ao vivo (plano 15-02, maquete transmitir-mockup.html aprovada em 2026-12-02): a imagem escolhida
// (Composição, um projetor já mapeado ou o recorte do meio em pé) e o som saem ao vivo para YouTube, Instagram, Twitch,
// Facebook ou Restream. A página grava em H.264 + Opus (MediaRecorder, codificado pela placa quando dá) e manda os
// pedaços ao processo principal, onde o ffmpeg embarcado converte só o som para AAC e envia por RTMP/RTMPS
// (live-main.js). A chave fica cifrada no PC, fora do arquivo da composição.
import { el } from './panel.js';
import { openDialog } from './menus.js';

// serviço → [nome, endereço, onde achar a chave, banda recomendada em Mbps (1080p)]
export const SERVICOS = {
  youtube: ['YouTube', 'rtmp://a.rtmp.youtube.com/live2', 'Pegue a chave no YouTube Studio › Transmitir ao vivo. Ela fica guardada só neste PC.', [4.5, 9]],
  // o Instagram dá um endereço diferente a cada live: não há um fixo para deixar preenchido (o antigo nem existia; 15-03)
  instagram: ['Instagram (Live Producer)', '', 'No Instagram, Criar › Vídeo ao vivo mostra a URL e a chave (mudam a cada live): cole as duas aqui. Depois de Ao vivo, clique em “Transmitir ao vivo” lá também.', [2.5, 4.5]],
  twitch: ['Twitch', 'rtmp://live.twitch.tv/app', 'A chave fica no painel do criador da Twitch › Transmissão.', [3, 6]],
  facebook: ['Facebook', 'rtmps://live-api-s.facebook.com:443/rtmp/', 'No Facebook, Vídeo ao vivo › Software de transmissão mostra a chave.', [3, 6]],
  restream: ['Restream (várias redes de uma vez)', 'rtmp://live.restream.io/live', 'O Restream (pago) recebe uma live só e repassa para as redes que você ligar no site dele. A chave fica em restream.io › Configurações de transmissão.', [4.5, 9]],
  outro: ['Outro (RTMP)', 'rtmp://', 'Cole o endereço RTMP ou RTMPS do serviço e a chave.', [2, 12]],
};
const PADRAO = () => ({ destino: 'dois', servico: 'youtube', urls: {}, fmt: 'deitado', oque: 'comp', tela: '', res: 1080, fps: 30, banda: 6, som: 'clipes', venc: 'auto' });
const ABPS = 160;   // kbps do som (AAC)
// desenha a fonte no quadro w×h: inteira com faixas pretas, ou cobrindo e cortando as sobras (recorte do meio).
// A live e a prévia da janela usam esta mesma função, para a prévia não mostrar outra coisa (15-03).
function encaixa(g, src, w, h, cobre) {
  const sw = src.width || 1, sh = src.height || 1, k = cobre ? Math.max(w / sw, h / sh) : Math.min(w / sw, h / sh), dw = sw * k, dh = sh * k;
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

export class Live {
  // ctx: { compCanvas, screens(), screenCanvas(sc), audio, desktop, toast, onChange(), fechaSaidas(), abreSaidas(), saidasAbertas() }
  constructor(ctx) {
    this.c = ctx; this.o = PADRAO(); this.fase = 'parado'; this.info = {}; this.tela = null; this.temChave = {};
    this.id = null; this.rec = null; this.fila = Promise.resolve(); this.t0 = 0; this.tentativas = 0; this.timer = null;
    const D = ctx.desktop; this.disponivel = !!(D && D.live);
    if (this.disponivel) {
      D.live.config().then(c => { Object.assign(this.o, c.opts || {}); if (c.opts && !c.opts.somV) this.o.som = { pc: 'tudo', pcmic: 'tudomic' }[this.o.som] || this.o.som; this.o.somV = 2;   // até o 15-04 o som do PC já trazia os clipes
      this.temChave = c.temChave || {}; }).catch(() => { });
      D.live.onEstado((s) => this.estado(s));
    }
  }
  quadro() { if (this.pinta) this.pinta(); if (this.previa) this.previa(); }
  get noAr() { return this.fase === 'no-ar' || this.fase === 'conectando' || this.fase === 'voltando'; }
  url() { return this.o.urls[this.o.servico] || SERVICOS[this.o.servico][1]; }
  tamanho() { const p = this.o.res === 720; return this.o.fmt === 'empe' ? (p ? [720, 1280] : [1080, 1920]) : (p ? [1280, 720] : [1920, 1080]); }
  salvarOpts() { if (this.disponivel) this.c.desktop.live.salvar({ opts: this.o }).catch(() => { }); }
  tempo() { const s = Math.max(0, Math.floor((performance.now() - this.t0) / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }

  // a imagem da live: a fonte (Composição ou um projetor) desenhada no tamanho pedido, encaixada ou recortada
  fonte() {
    if (this.o.oque === 'tela') { const sc = this.c.screens().find(s => String(s.id) === String(this.o.tela)) || this.c.screens()[0]; if (sc) { this.tela = sc; return this.c.screenCanvas(sc); } }
    this.tela = null; return this.c.compCanvas;
  }
  montaCanvas() {
    const src = this.fonte(), [w, h] = this.tamanho(), cobre = this.o.oque === 'meio';
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d', { alpha: false });
    const pinta = () => encaixa(g, src, w, h, cobre);
    this.cv = cv;
    // a live anda junto com o motor: cada quadro pronto da composição (app.js chama quadro()) vira um quadro da live,
    // pedido à mão (requestFrame). Live mais rápida que o motor (60 com composição a 30) repete o quadro no meio do
    // intervalo; mais lenta (30 com 60) pula um sim, um não. Um relógio próprio batia com o motor e alternava repetido e pulado.
    cv.comecar = (track) => {
      const passo = 1000 / this.o.fps; let ult = -1e9, motorAnt = 0, dup = [];
      const emite = () => { if (this.pinta !== quadro) return; pinta(); try { track.requestFrame(); } catch { } };
      const quadro = () => {
        const t = performance.now(), dm = motorAnt ? t - motorAnt : passo; motorAnt = t;
        if (t - ult < passo - 4) return;   // live mais lenta que o motor: este fica de fora
        ult = t; for (const d of dup) clearTimeout(d); dup = [];
        emite();
        const extra = Math.min(3, Math.round(dm / passo) - 1);   // live mais rápida: repete no meio
        for (let i = 1; i <= extra; i++) dup.push(setTimeout(emite, passo * i));
      };
      this.pinta = quadro; emite();
    };
    return cv;
  }

  // prévia da janela Transmitir (15-03): o mesmo encaixe da live, num canvas pequeno, só com a janela aberta e a 15 quadros/s.
  // No ar mostra o próprio quadro que está saindo; parado, o que sairia com as opções de agora.
  abrePrevia(pv) {
    const g = pv.getContext('2d', { alpha: false }); let ult = 0;
    this.previa = () => {
      const t = performance.now(); if (t - ult < 66) return; ult = t;
      const w = pv.width, h = pv.height;
      if (this.noAr && this.cv) encaixa(g, this.cv, w, h, false);
      else { const src = this.fonte(); if (src) encaixa(g, src, w, h, this.o.oque === 'meio'); }
      this.previaN = (this.previaN || 0) + 1;
    };
  }
  fechaPrevia() { this.previa = null; if (!this.noAr) this.tela = null; }
  // upload da internet, medido pelo processo principal (uma vez por sessão e no "Medir de novo")
  medeUpload() {
    if (!this.disponivel || !this.c.desktop.live.upload || (this.up && this.up.medindo)) return Promise.resolve();
    this.up = { medindo: true };
    return this.c.desktop.live.upload().then(m => { this.up = { mbps: m || 0 }; }, () => { this.up = { mbps: 0 }; });
  }

  // ---------- som da live (15-04): mesinha com chave, volume e medidor por entrada ----------
  // o.som é o valor guardado (clipes, pc, mic, dois = clipes+mic, pcmic, tudo = pc+clipes, tudomic, sem); as chaves só leem e escrevem esse valor.
  // As três ligam juntas: o som do PC é capturado sem o do próprio OpenLuz, que entra por Clipes (não dobra).
  somTem(k) { const v = this.o.som; return (k === 'pc' ? ['pc', 'pcmic', 'tudo', 'tudomic'] : k === 'clipes' ? ['clipes', 'dois', 'tudo', 'tudomic'] : ['mic', 'dois', 'pcmic', 'tudomic']).includes(v); }
  somPoe(k, on) {
    const t = { pc: this.somTem('pc'), clipes: this.somTem('clipes'), mic: this.somTem('mic'), [k]: on };
    this.o.som = t.pc ? (t.clipes ? 'tudo' : 'pc') + (t.mic ? 'mic' : '') : t.clipes ? (t.mic ? 'dois' : 'clipes') : t.mic ? 'mic' : 'sem';
  }
  // Windows antigo não separa o OpenLuz do resto: lá o som do PC já traz os clipes, e a entrada deles cala para não dobrar
  ganho(k) { if (!this.somTem(k) || (k === 'clipes' && this.pcTrazClipes && this.mx && this.mx.pc.src)) return 0; return this.vol(k); }
  vol(k) { const v = this.o.vol && this.o.vol[k]; return typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(1.5, v)) : 1; }
  // a mesa vive enquanto alguém usa: a janela aberta ('janela') ou a live no ar ('live'). Nada dela toca nas caixas.
  somEntra(quem) {
    (this.somUsos = this.somUsos || new Set()).add(quem);
    if (!this.mx) {
      const a = this.c.audio, ac = a.ensure(), mk = () => { const g = ac.createGain(), an = ac.createAnalyser(); an.fftSize = 8192; g.connect(an); return { g, an }; };
      const saida = mk(), dest = ac.createMediaStreamDestination(); saida.g.connect(dest);
      this.mx = { ac, dest, saida, pc: mk(), clipes: mk(), mic: mk(), buf: new Float32Array(8192)   /* 170 ms: cobre todo o intervalo entre duas leituras do medidor (100 ms), sem perder pico */ };
      for (const k of ['pc', 'clipes', 'mic']) { this.mx[k].g.gain.value = 0; this.mx[k].g.connect(saida.g); }
    }
    return this.somAjusta();
  }
  somSai(quem) {
    if (!this.somUsos) return; this.somUsos.delete(quem); if (this.somUsos.size) return;
    this.somFila = (this.somFila || Promise.resolve()).then(() => {
      const m = this.mx; if (!m || (this.somUsos && this.somUsos.size)) return;
      this.somLarga(m, 'pc'); this.somLarga(m, 'mic');
      if (m.clipes.on) { try { this.c.audio.master.disconnect(m.clipes.g); } catch { } }
      for (const k of ['pc', 'clipes', 'mic', 'saida']) { try { m[k].g.disconnect(); } catch { } }
      this.mx = null;
    });
  }
  somLarga(m, k) { const c = m[k]; try { if (c.src) c.src.disconnect(); } catch { } try { if (c.stream) for (const t of c.stream.getTracks()) t.stop(); } catch { } c.src = null; c.stream = null; }
  // põe a mesa de acordo com as opções: volumes na hora; pega ou larga o som do PC e o microfone (um pedido de cada vez)
  somAjusta() {
    const m = this.mx; if (m) for (const k of ['pc', 'clipes', 'mic']) m[k].g.gain.setTargetAtTime(this.ganho(k), m.ac.currentTime, 0.02);
    return this.somFila = (this.somFila || Promise.resolve()).then(() => this.somAjusta1()).catch(() => { });
  }
  async somAjusta1() {
    const m = this.mx; if (!m) return; const a = this.c.audio, o = this.o, D = this.c.desktop;
    const vivo = () => this.mx === m;
    if (this.somTem('clipes') && !m.clipes.on) { a.master.connect(m.clipes.g); m.clipes.on = true; }
    else if (!this.somTem('clipes') && m.clipes.on) { try { a.master.disconnect(m.clipes.g); } catch { } m.clipes.on = false; }
    if (this.somTem('pc') && !m.pc.src) {
      try {
        this.pcTrazClipes = (await D.capture.pick({ loopback: true })) !== true;
        // sem estes "false" o Chromium trata o som do PC como voz de chamada: mono, corte de ruído e volume automático (medido, 15-04)
        const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2 } });
        for (const t of s.getVideoTracks()) t.stop();
        if (!vivo() || !this.somTem('pc')) { for (const t of s.getTracks()) t.stop(); return; }
        if (!s.getAudioTracks().length) throw new Error('o Windows não entregou o som');
        m.pc.stream = s; m.pc.src = m.ac.createMediaStreamSource(s); m.pc.src.connect(m.pc.g);
      } catch (e) {
        if (!vivo()) return;
        this.c.toast('Não consegui pegar o som do PC (' + (e.message || e) + '); a live segue com o som dos clipes.');
        this.somPoe('pc', false); this.somPoe('clipes', true); this.salvarOpts(); this.c.onChange(); return this.somAjusta1();
      }
    } else if (!this.somTem('pc') && m.pc.src) this.somLarga(m, 'pc');
    const dev = o.micDev || '';
    if (this.somTem('mic') && (!m.mic.src || m.mic.dev !== dev)) {
      this.somLarga(m, 'mic');
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: { ...(dev ? { deviceId: { exact: dev } } : {}), echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
        if (!vivo() || !this.somTem('mic')) { for (const t of s.getTracks()) t.stop(); return; }
        m.mic.stream = s; m.mic.dev = dev; m.mic.src = m.ac.createMediaStreamSource(s); m.mic.src.connect(m.mic.g);
      } catch (e) { if (!vivo()) return; this.c.toast('Sem microfone: ' + (e.message || e)); this.somPoe('mic', false); this.salvarOpts(); this.c.onChange(); }
    } else if (!this.somTem('mic') && m.mic.src) this.somLarga(m, 'mic');
    for (const k of ['pc', 'clipes', 'mic']) m[k].g.gain.setTargetAtTime(this.ganho(k), m.ac.currentTime, 0.02);
  }
  // pico de uma entrada ('pc', 'clipes', 'mic') ou da mistura ('saida'), de 0 a 1 ou mais (acima de 1 distorce)
  nivel(k) { const m = this.mx; if (!m) return 0; m[k].an.getFloatTimeDomainData(m.buf); let p = 0; for (let i = 0; i < m.buf.length; i++) { const v = Math.abs(m.buf[i]); if (v > p) p = v; } return p; }
  async microfones() { try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications').map(d => [d.deviceId, d.label || 'Microfone']); } catch { return []; } }

  async start() {
    if (!this.disponivel || this.noAr) return;
    if (this.o.destino === 'projetores') { this.c.toast('Destino "Só projetores": escolha "Só a live" ou "Live e projetores" para entrar ao vivo.'); return; }
    if (!/^rtmps?:\/\/[^\/\s]+/i.test(this.url())) { this.fase = 'erro'; this.info = { msg: 'cole no Endereço a URL que o ' + SERVICOS[this.o.servico][0].split(' (')[0] + ' mostra (começa com rtmp:// ou rtmps://)' }; this.c.toast('Não entrou ao vivo: ' + this.info.msg); this.c.onChange(); return; }
    if (!this.temChave[this.o.servico]) { this.c.toast('Falta a chave da live do ' + SERVICOS[this.o.servico][0] + '.'); return; }
    this.tentativas = 0; this.t0 = performance.now(); this.info = {}; this.fase = 'conectando'; this.c.onChange();
    if (this.o.destino === 'live' && this.c.saidasAbertas()) { this.fechouSaidas = true; this.c.fechaSaidas(); }
    await this.liga();
  }
  async liga() {
    const o = this.o, D = this.c.desktop;
    try {
      const cv = this.montaCanvas(), stream = cv.captureStream(0); this.stream = stream; cv.comecar(stream.getVideoTracks()[0]);
      // som (15-04): a trilha da mesa de som da live vai sempre (muda quando nada está ligado), para uma entrada ligada no meio valer na hora
      await this.somEntra('live');
      if (this.mx) for (const t of this.mx.dest.stream.getAudioTracks()) stream.addTrack(t);
      const comSom = stream.getAudioTracks().length > 0;
      const mime = comSom ? 'video/x-matroska;codecs=avc1,opus' : 'video/x-matroska;codecs=avc1';
      // o codificador da placa (pelo MediaRecorder) conta a banda como se fossem 30 qps: a 60 ele mandava o dobro (15-02, medido)
    const vbps = Math.max(1e6, o.banda * 1e6 - (ABPS * 1000)) * Math.min(1, 30 / o.fps);
      // quadro-chave a cada 2 s: os serviços pedem no máximo 4 (o Chromium que não conhece a opção a ignora)
      this.rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: vbps, audioBitsPerSecond: 128000, videoKeyFrameIntervalDuration: 2000, bitrateMode: 'constant' });   // banda fixa: sem isso a placa passava do dobro do pedido em imagem movimentada (15-02)
      const venc = o.venc === 'placa' ? 'h264_nvenc' : o.venc === 'processador' ? 'libx264' : 'copy';
      this.id = await D.live.begin({ servico: o.servico, url: this.url(), fps: o.fps, audio: comSom, abps: ABPS, venc, vbps: o.banda - ABPS / 1000 });
      const id = this.id;
      this.rec.ondataavailable = (e) => {
        if (!e.data || !e.data.size || this.id !== id) return; const parte = e.data;
        this.fila = this.fila.then(async () => { if (this.id !== id) return; try { const f = await D.live.chunk(id, new Uint8Array(await parte.arrayBuffer())); this.atraso = f; } catch { } });
      };
      this.rec.start(250);
    } catch (e) { this.solta(); this.fase = 'erro'; this.info = { msg: e.message || String(e) }; this.c.toast('Não entrou ao vivo: ' + this.info.msg); this.voltaSaidas(); this.c.onChange(); }
  }
  // estado mandado pelo processo principal (progresso do ffmpeg, queda, fim)
  estado(s) {
    if (s.id !== this.id) return;
    if (s.fase === 'no-ar') { this.fase = 'no-ar'; this.tentativas = 0; this.info = s; }
    else if (s.fase === 'caiu' && this.fase !== 'parado') {
      // a internet ou o serviço caiu: solta o gravador e tenta de novo, esperando cada vez mais (até 30 s)
      this.solta(); this.tentativas++; this.fase = 'voltando'; this.info = { msg: s.msg };
      const espera = Math.min(30, 2 ** Math.min(this.tentativas, 5)); this.info.espera = espera;
      this.c.toast('A live caiu: ' + s.msg + '. Tentando de novo em ' + espera + ' s.');
      this.timer = setTimeout(() => { if (this.fase === 'voltando') this.liga(); }, espera * 1000);
    } else if (s.fase === 'parado') { /* fim pedido por stop() */ }
    this.c.onChange();
  }
  solta() {
    this.pinta = null;
    const id = this.id; this.id = null;
    try { if (this.rec && this.rec.state !== 'inactive') this.rec.stop(); } catch { } this.rec = null;
    if (id != null) this.fila.then(() => this.c.desktop.live.end(id)).catch(() => { });
    try { if (this.stream) for (const t of this.stream.getVideoTracks()) t.stop(); } catch { } this.stream = null;
    this.cv = null;
    this.somSai('live');
    this.tela = null;
  }
  voltaSaidas() { if (this.fechouSaidas) { this.fechouSaidas = false; this.c.abreSaidas(); } }
  stop() {
    clearTimeout(this.timer); if (this.fase === 'parado') return;
    this.solta(); this.fase = 'parado'; this.info = {}; this.voltaSaidas(); this.c.onChange();
  }
  // texto da saúde da live (janela e dica da barra)
  saude() {
    const i = this.info;
    if (this.fase === 'conectando') return 'Conectando ao ' + SERVICOS[this.o.servico][0] + '…';
    if (this.fase === 'voltando') return 'Caiu (' + (i.msg || 'sem resposta') + '). Tentando de novo…';
    if (this.fase === 'erro') return 'Não entrou ao vivo: ' + (i.msg || '');
    if (this.fase !== 'no-ar') return 'Pronto para entrar ao vivo.';
    const mb = ((i.kbps || 0) / 1000).toFixed(1).replace('.', ','), lento = (this.atraso || 0) > 4e6;
    return 'No ar há ' + this.tempo() + ' · saindo ' + mb + ' Mbps · ' + (i.perdidos || 0) + ' quadros perdidos' + (lento ? ' · a internet não está acompanhando: baixe a banda' : '');
  }
}

// ---------- janela OUTPUT › Transmitir… ----------
export function liveDialog(live) {
  const o = live.o, D = live.c.desktop;
  let chave = null, verChave = false, aberto = true;
  // a cada segundo só o texto da saúde muda; a janela só é refeita quando a fase muda (refazer tudo fechava a lista aberta e tirava o cursor do campo)
  let sdNo = null, faseVista = live.fase;
  const tick = setInterval(() => { if (!aberto) return; if (live.fase !== faseVista) dlg.redo(); else if (sdNo) sdNo.textContent = live.saude(); }, 1000);
  // prévia: os nós ficam fora do build para o redo (a cada segundo no ar) não recriar o canvas
  const palco = el('div', 'livePalco'), moldura = el('div', 'livePrevia'), pv = document.createElement('canvas'), pvTxt = el('span', '', '');
  moldura.append(pv, pvTxt); palco.appendChild(moldura); live.abrePrevia(pv);
  // som: medidores atualizados sem refazer a janela (verde bom, amarelo alto, vermelho estourando)
  let meds = {}, dbNo = null, estNo = null, mics = [], picos = [], mudo = 0; const cai = {};
  live.somEntra('janela'); live.microfones().then(l => { mics = l; if (aberto && l.length) dlg.redo(); });
  const pos = (lin) => lin <= 0.001 ? 0 : Math.max(0, Math.min(1, (20 * Math.log10(lin) + 45) / 51));   // −45 a +6 dB na barra: amarelo em −9, vermelho em 0 (dali em diante distorce)
  const medTick = setInterval(() => {
    if (!aberto) return;
    for (const k of ['pc', 'clipes', 'mic', 'saida']) { const alvo = pos(live.nivel(k)); cai[k] = alvo > (cai[k] || 0) ? alvo : (cai[k] || 0) * 0.85 + alvo * 0.15; if (meds[k]) meds[k].style.clipPath = 'inset(0 ' + (100 - cai[k] * 100).toFixed(1) + '% 0 0)'; }
    const s = live.nivel('saida'); picos.push(s); if (picos.length > 20) picos.shift(); const pico = Math.max(...picos); mudo = pico < 0.001 ? mudo + 1 : 0;
    if (dbNo) dbNo.textContent = pico < 0.001 ? '—' : ((v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v))(Math.round(20 * Math.log10(pico))) + ' dB';
    if (estNo) {
      const [cls, txt] = live.o.som === 'sem' ? ['aviso', 'Nada ligado: a live vai muda.'] : mudo > 30 ? ['aviso', 'Não está chegando som. Confira se tem algo tocando e os volumes.'] : pico >= 1 ? ['aviso', 'Alto demais: vai distorcer. Baixe um dos volumes.'] : mudo ? ['', 'Silêncio agora.'] : pico < 0.03 ? ['aviso', 'Som baixo: aumente um dos volumes.'] : pico > 0.355 ? ['bom', 'Som forte, sem distorcer.'] : ['bom', 'Som bom.'];
      if (estNo.textContent !== txt) { estNo.textContent = txt; estNo.className = 'dtext nota liveSomEst ' + cls; }
    }
  }, 100);
  const mede = () => { live.medeUpload().then(() => { if (aberto) dlg.redo(); }); if (aberto && dlg) dlg.redo(); };
  const dlg = openDialog({
    title: 'Transmitir ao vivo', width: 600, cls: 'liveDlg', onClose: () => { aberto = false; clearInterval(tick); clearInterval(medTick); live.somSai('janela'); live.fechaPrevia(); live.salvarOpts(); },
    build: (body, K, redo) => {
      const muda = (f) => (v) => { f(v); live.salvarOpts(); };
      const S = SERVICOS[o.servico], vivo = live.noAr;
      body.appendChild(K.phead('Para onde sai a imagem', ''));
      body.appendChild(K.pseg('Destino', 'Destino|Só projetores: sem live, igual a hoje. Só a live: os projetores apagam enquanto a live está no ar (a montagem não se perde). Live e projetores: os dois ao mesmo tempo.', [['projetores', 'Só projetores'], ['live', 'Só a live'], ['dois', 'Live e projetores']], o.destino, muda(v => { o.destino = v; })));
      body.appendChild(el('p', 'dtext nota', ['Sem live: igual a hoje.', 'Os projetores ficam apagados enquanto a live está no ar e voltam quando ela para.', 'Os projetores continuam como estão e a live sai junto.'][['projetores', 'live', 'dois'].indexOf(o.destino)]));
      body.appendChild(K.phead('Serviço', ''));
      body.appendChild(K.pselect('Serviço', 'Serviço|Para onde vai a live.', Object.entries(SERVICOS).map(([k, v]) => [k, v[0]]), o.servico, (v) => {
        o.servico = v; chave = null; verChave = false;
        if (v === 'instagram') {   // o Instagram quer em pé, 30 quadros/s e no máximo uns 4,5 Mbps
          o.fmt = 'empe'; const antes = o.banda + '/' + o.fps; o.banda = Math.min(o.banda, 4); o.fps = 30;
          if (antes !== o.banda + '/' + o.fps) live.c.toast('Instagram: banda em ' + String(o.banda).replace('.', ',') + ' Mbps e 30 quadros/s, que é o que ele aceita.');
        }
        live.salvarOpts(); redo();
      }));
      const semFixo = !/^rtmps?:\/\/[^\/\s]+/i.test(S[1]);
      const rEnd = K.ptext('Endereço', semFixo ? 'Endereço|O endereço RTMP ou RTMPS que o serviço mostra junto com a chave. Cole aqui.' : 'Endereço|O endereço RTMP ou RTMPS do serviço. Já vem preenchido; mude só se o serviço mandar outro.', live.url(), (v) => { o.urls[o.servico] = v.trim(); live.salvarOpts(); });
      const iEnd = rEnd.querySelector('input'); if (iEnd && semFixo) iEnd.placeholder = o.servico === 'instagram' ? 'cole aqui a URL que o Instagram mostra' : 'cole aqui o endereço rtmp:// ou rtmps://';
      body.appendChild(rEnd);
      // chave: campo de senha; a página só vê a chave guardada quando a pessoa clica em Mostrar
      const box = el('div', 'pv liveChave'), inp = el('input'); inp.type = verChave ? 'text' : 'password'; inp.className = 'txt'; inp.autocomplete = 'off'; inp.spellcheck = false;
      inp.placeholder = live.temChave[o.servico] ? 'guardada neste PC' : 'cole aqui a chave da transmissão';
      if (chave != null) inp.value = chave;
      inp.onkeydown = (e) => e.stopPropagation();
      inp.oninput = () => { chave = inp.value; };
      inp.onchange = () => { chave = inp.value.trim(); D.live.salvar({ servico: o.servico, chave }).then(() => { live.temChave[o.servico] = !!chave; }).catch(e => live.c.toast('Não guardei a chave: ' + e.message)); };
      const ver = el('button', '', verChave ? 'Esconder' : 'Mostrar'); ver.type = 'button';
      ver.onclick = async () => { verChave = !verChave; if (verChave && chave == null && live.temChave[o.servico]) chave = await D.live.verChave(o.servico); redo(); };
      box.append(inp, ver); body.appendChild(K.prow('Chave da transmissão', 'Chave|Guardada cifrada só neste PC; não vai no arquivo da composição. Quem tiver a chave transmite no seu canal: não mande para ninguém.', box));
      body.appendChild(el('p', 'dtext nota', S[2]));
      body.appendChild(K.phead('Imagem', ''));
      body.appendChild(K.pseg('Formato', 'Formato|Deitado para YouTube, Twitch e Facebook; em pé para o Instagram.', [['deitado', 'Deitado 16:9'], ['empe', 'Em pé 9:16']], o.fmt, muda(v => { o.fmt = v; })));
      const telas = live.c.screens();
      const oque = [['comp', 'Igual à Composição'], ...telas.map(s => ['tela:' + s.id, 'Igual a um projetor (' + (s.name || 'Tela ' + s.id) + ')']), ['meio', 'Recorte do meio da Composição']];
      body.appendChild(K.pselect('Imagem da live', 'Imagem da live|O que a live mostra.', oque, o.oque === 'tela' ? 'tela:' + o.tela : o.oque, muda(v => { if (v.startsWith('tela:')) { o.oque = 'tela'; o.tela = v.slice(5); } else o.oque = v; })));
      body.appendChild(el('p', 'dtext nota', { comp: 'A live mostra a Composição inteira, sem o mapeamento dos projetores' + (o.fmt === 'empe' ? ' (em pé, com faixas pretas em cima e embaixo).' : '.'), tela: 'A live mostra exatamente o que sai nesse projetor, já com o mapeamento e os recortes da Saída avançada.', meio: 'A live mostra só o centro da Composição, cortando os lados: serve para a live em pé encher a tela do celular.' }[o.oque]));
      // prévia na moldura fixa: o quadro que a live manda, deitado ou em pé
      { const [pw, ph] = live.tamanho(), pe = o.fmt === 'empe', W = pe ? 112 : 298, H = pe ? 198 : 168, r = Math.min(2, window.devicePixelRatio || 1), cw = Math.round(W * r), ch = Math.round(H * r);
        moldura.style.width = W + 'px'; moldura.style.height = H + 'px'; if (pv.width !== cw || pv.height !== ch) { pv.width = cw; pv.height = ch; }
        pvTxt.textContent = pw + '×' + ph; body.appendChild(palco); }
      body.appendChild(K.pseg('Resolução', 'Resolução|720p pesa menos no PC e na internet.', [['1080', '1080p'], ['720', '720p (PC fraco)']], String(o.res), muda(v => { o.res = +v; })));
      body.appendChild(K.pseg('Quadros/s', 'Quadros/s da live|Acima dos quadros/s da composição, repete quadros.', [['30', '30'], ['60', '60']], String(o.fps), muda(v => { o.fps = +v; })));
      const [w, h] = live.tamanho(); body.appendChild(K.prow('Sai em', '', el('span', 'pinfo', w + '×' + h + ' a ' + o.fps + ' qps')));
      body.appendChild(K.phead('Banda de saída', ''));
      body.appendChild(K.pnum('Banda', 'Banda|Quantos megabits por segundo a live manda. Precisa caber na sua internet (upload) com folga.', o.banda, { min: 1.5, max: 12, step: 0.5, dec: 1, unit: ' Mbps' }, muda(v => { o.banda = Math.round(v * 2) / 2; })));
      // sua internet: upload medido (uma vez por sessão; "Medir de novo" repete)
      const up = live.up || {}, net = el('div', 'pv liveNet'), nTxt = el('span', up.mbps ? 'ok' : '', up.medindo ? 'medindo…' : up.mbps ? 'upload medido: ' + up.mbps.toFixed(1).replace('.', ',') + ' Mbps' : live.up ? 'não consegui medir' : '—');
      const nBt = el('button', '', 'Medir de novo'); nBt.type = 'button'; nBt.disabled = !!up.medindo; nBt.onclick = mede;
      net.append(nTxt, nBt); body.appendChild(K.prow('Sua internet', 'Sua internet|Quanto a sua internet consegue enviar (upload). Para medir, o programa envia 2 MB de dados vazios a um servidor de teste.', net));
      const [lo, hi] = S[3], p720 = o.res === 720, pouco = o.banda < (p720 ? lo * 0.6 : lo), demais = up.mbps > 0 && o.banda > up.mbps * 0.75, alto = o.servico === 'instagram' && o.banda > hi;
      body.appendChild(el('p', 'dtext nota' + (pouco || demais || alto ? ' aviso' : ''),
        demais ? 'Perto do limite da sua internet: a live pode travar. Baixe a banda.'
          : alto ? 'O Instagram aceita até ' + String(hi).replace('.', ',') + ' Mbps: com mais que isso ele pode recusar a live. Baixe a banda.'
            : pouco ? 'Pouca banda para ' + (p720 ? '720p' : '1080p') + ': a imagem fica borrada nos movimentos.'
              : 'Boa para ' + (p720 ? '720p' : '1080p') + '. O ' + S[0].split(' (')[0] + ' recomenda de ' + String(lo).replace('.', ',') + ' a ' + String(hi).replace('.', ',') + ' Mbps.'));
      body.appendChild(K.phead('Som', ''));
      meds = {};
      const canal = (k, nome, dica, extra) => {
        const on = live.somTem(k), box = el('div', 'pv liveCanal' + (on ? '' : ' off')), ch = el('button', 'liveLiga' + (on ? ' on' : ''), ''); ch.type = 'button'; ch.title = on ? 'Desligar' : 'Ligar'; ch.setAttribute('aria-pressed', String(on)); ch.setAttribute('aria-label', nome);
        ch.onclick = () => { live.somPoe(k, !on); live.salvarOpts(); live.somAjusta(); redo(); };
        const vol = el('input'); vol.type = 'range'; vol.min = 0; vol.max = 150; vol.step = 1; vol.value = Math.round(live.vol(k) * 100); vol.title = 'Volume na live';
        const pct = el('span', 'livePct', vol.value + '%');
        vol.oninput = () => { (o.vol = o.vol || {})[k] = vol.value / 100; pct.textContent = vol.value + '%'; live.somAjusta(); };
        vol.onchange = () => live.salvarOpts(); vol.onkeydown = (e) => e.stopPropagation();
        const med = el('div', 'liveMed'), bar = el('i'); med.appendChild(bar); meds[k] = bar;
        const linha = el('div', 'liveLinha'); linha.append(ch, vol, pct); box.append(linha, med); if (extra) box.appendChild(extra);
        body.appendChild(K.prow(nome, dica, box));
      };
      canal('pc', 'Som do PC', 'Som do PC|O navegador, o Spotify e os outros programas deste PC. O som do OpenLuz entra pela chave Clipes.');
      canal('clipes', 'Clipes', 'Clipes|O som dos clipes do OpenLuz. Pode ligar junto com o Som do PC e o Microfone.');
      const selMic = el('select'); for (const [id, nome] of [['', 'Microfone padrão do Windows'], ...mics]) { const op = el('option', '', nome); op.value = id; selMic.appendChild(op); }
      selMic.value = mics.some(m => m[0] === o.micDev) ? o.micDev : ''; selMic.onchange = () => { o.micDev = selMic.value; live.salvarOpts(); live.somAjusta(); };
      canal('mic', 'Microfone', 'Microfone|A sua voz, ou qualquer entrada de som do PC.', selMic);
      const sBox = el('div', 'pv liveCanal'), sLin = el('div', 'liveLinha'), sMed = el('div', 'liveMed grande'), sBar = el('i'); sMed.appendChild(sBar); meds.saida = sBar; dbNo = el('span', 'livePct', '—'); sLin.append(sMed, dbNo); sBox.appendChild(sLin);
      body.appendChild(K.prow('Vai na live', 'Vai na live|A mistura que a live recebe. Verde: bom. Amarelo: alto. Vermelho: estourando, vai distorcer.', sBox));
      estNo = el('p', 'dtext nota liveSomEst', ''); body.appendChild(estNo);
      body.appendChild(el('p', 'dtext nota', 'Vale na hora, mesmo com a live no ar. O que sai nas caixas não muda.'));
      body.appendChild(K.phead('Codificar', ''));
      body.appendChild(K.pselect('Codificador', 'Codificador|Automático: o vídeo é codificado pela placa de vídeo pelo próprio programa e vai direto. As outras opções recodificam (mais pesado), só para quando o serviço reclamar.', [['auto', 'Automático (placa de vídeo, leve)'], ['placa', 'Recodificar na placa NVIDIA (NVENC)'], ['processador', 'Recodificar no processador (mais pesado)']], o.venc, muda(v => { o.venc = v; })));
      // pé: saúde e o botão
      const pe = el('div', 'livePe'), sd = el('div', 'liveSaude', live.saude());
      sdNo = sd; faseVista = live.fase;
      const bt = el('button', 'liveBotao' + (vivo ? ' parar' : ''), vivo ? '■ Parar a live' : '● Ao vivo'); bt.type = 'button';
      bt.disabled = !vivo && o.destino === 'projetores';
      bt.onclick = async () => { if (live.noAr) live.stop(); else { if (chave != null) { await D.live.salvar({ servico: o.servico, chave: chave.trim() }).catch(() => { }); live.temChave[o.servico] = !!chave.trim(); } await live.start(); } redo(); };
      pe.append(sd, bt); body.appendChild(pe);
    },
    buttons: [{ label: 'Fechar', primary: true }],
  });
  if (!live.up) mede();
  return dlg;
}
