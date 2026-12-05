// 12-34: stress test com vídeos REAIS (baixa-reais.ps1: YouTube, Creative Commons, 4K e Full HD), com as duas saídas abertas.
// Cada vídeo toca como veio (VP9/AV1/H.264 do YouTube) e depois convertido no Lízu (.proj.mp4, H.264 todo intra), lado a lado.
// Sem número estampado: o quadro mostrado vem do próprio vídeo — requestVideoFrameCallback (mediaTime do quadro apresentado) no
// <video>, frameIndex no reprodutor do Lízu —, lido a cada quadro do motor (window.__tap). Som: buraco súbito no master.
// Uso: [SO=spring,charge] [CENAS=toca,loop,re,velocidade,camadas,som] [UMA=1] node tools/estresse/reais.mjs
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
const AQUI = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const PROJ = path.resolve(AQUI, '..', '..'), REAIS = path.join(AQUI, 'clipes', 'reais'), SAI = path.join(AQUI, 'saida'); fs.mkdirSync(SAI, { recursive: true });
const UMA = !!process.env.UMA, CENAS = (process.env.CENAS || 'toca,loop,re,velocidade,camadas,som').split(',');
const FF = path.join(PROJ, 'tools', 'ffmpeg', 'ffmpeg.exe');
const EXE = path.join(PROJ, 'node_modules/electron/dist/electron.exe'), IMG = path.basename(EXE);
const UD = path.join(SAI, 'userdata-reais'), PORT = 9333, base = 'http://127.0.0.1:' + PORT;
const STAMP = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-'), LOG = path.join(SAI, `reais-${STAMP}.txt`);
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const so = process.env.SO ? process.env.SO.split(',') : null;
const ORIGINAIS = fs.readdirSync(REAIS).filter(n => /\.(mp4|webm|mkv|mov)$/i.test(n) && !/\.proj\.mp4$/i.test(n) && !/\.part$/.test(n) && (!so || so.some(s => n.startsWith(s)))).sort();
const sonda = (p) => { let t = ''; try { execFileSync(FF, ['-hide_banner', '-i', p], { stdio: ['ignore', 'ignore', 'pipe'] }); } catch (e) { t = String(e.stderr); }
  const v = t.match(/Video: (\w+).*?, (\d{3,5})x(\d{3,5}).*?, ([\d.]+) fps/), b = t.match(/bitrate: (\d+) kb\/s/), a = /Audio:/.test(t);
  return v ? { codec: v[1], w: +v[2], h: +v[3], fps: +v[4], kbps: b ? +b[1] : 0, som: a } : null; };
const linhas = []; const diz = (s) => { console.log(s); linhas.push(s); fs.writeFileSync(LOG, linhas.join('\n') + '\n'); };
const memoria = () => { try { const t = execFileSync('tasklist', ['/FI', 'IMAGENAME eq ' + IMG, '/FO', 'CSV', '/NH']).toString('latin1'); let kb = 0; for (const l of t.split('\n')) { const m = l.match(/"([\d.,]+) K"\s*$/); if (m) kb += +m[1].replace(/[.,]/g, ''); } return Math.round(kb / 1024); } catch { return -1; } };
const resultados = []; const anota = (cena, nome, ok, medida, nota = '') => { resultados.push({ cena, nome, ok, medida, nota }); diz(`| ${ok ? 'passa' : '**REPROVA**'} | ${cena} | ${nome} | ${medida} | ${nota} |`); };
let excecoes = [];
async function liga(pg) { const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') excecoes.push(String(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 300)); };
  // conexão que cai ou pedido que não volta em 90 s vira erro (antes o node saía mudo, código 13, com a promessa pendurada)
  const falha = (txt) => ({ result: { exceptionDetails: { text: txt } } });
  ws.onclose = (e) => { for (const r of w.values()) r(falha('a conexão CDP fechou (código ' + e.code + ')')); w.clear(); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; const t = setTimeout(() => { if (w.has(i)) { w.delete(i); r(falha(method + ' sem resposta em 90 s')); } }, 90000); w.set(i, (d) => { clearTimeout(t); r(d); }); ws.send(JSON.stringify({ id: i, method, params })); }); return { ws, send }; }

// dentro da página: a cada quadro do motor, qual quadro do vídeo da camada 0 estava pronto para subir
const TAP = `(() => {
  window.__reg = []; window.__grava = false; window.__fps = 30;
  const gancho = (v) => { if (!v || v.__gancho) return; v.__gancho = true; const f = (n, md) => { v.__mt = md.mediaTime; v.__pf = md.presentedFrames; v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); };
  window.__quadro = (k) => { if (!k) return -2; const p = k.player; if (p && !p.live) return p.frameIndex; const v = p ? p.audio : k.el; gancho(v); return v && v.__mt != null ? Math.round(v.__mt * window.__fps) : -1; };
  window.__tap = (eng, now) => { if (!window.__grava) return; const L = window.projecionista.state.layers[0];
    window.__reg.push([Math.round(now * 1e4) / 10, window.__quadro(L && L.clips[0])]); };
  window.__aud = { blocos: [], pronto: false, err: '' };
  window.__ligaAudio = async (P) => { const A = P.audio; const ac = A.ctx; if (!ac) { window.__aud.err = 'sem AudioContext'; return false; } if (window.__aud.pronto) return true;
    const code = "class S extends AudioWorkletProcessor { process(i){ const c = i[0] && i[0][0]; if (c) { let s = 0; for (let k = 0; k < c.length; k++) s += c[k]*c[k]; this.port.postMessage([currentTime, Math.sqrt(s/c.length)]); } return true; } } registerProcessor('sonda', S);";
    try { await ac.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'application/javascript' }))); } catch (e) { window.__aud.err = 'worklet: ' + e.message; return false; }
    const n = new AudioWorkletNode(ac, 'sonda'); const z = ac.createGain(); z.gain.value = 0; A.master.connect(n); n.connect(z); z.connect(ac.destination);
    n.port.onmessage = (m) => { if (window.__grava) window.__aud.blocos.push(m.data); }; window.__aud.pronto = true; return true; };
  // brilho médio de uma linha no meio da composição (tela preta = vídeo não subiu)
  window.__brilho = (eng) => { const gl = eng.gl, W = eng.W, H = eng.H, b = new Uint8Array(W * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, H >> 1, W, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); let s = 0; for (let i = 0; i < b.length; i += 4) s += b[i] + b[i + 1] + b[i + 2]; return Math.round(s / (W * 3)); };
  return 1; })()`;

try { await fetch(base + '/json'); console.log('PAROU: porta 9333 ocupada (a maratona ainda roda?)'); process.exit(2); } catch { }
if (!ORIGINAIS.length) { console.log('nenhum vídeo em ' + REAIS + ' (rode baixa-reais.ps1)'); process.exit(2); }
fs.rmSync(UD, { recursive: true, force: true }); fs.mkdirSync(UD, { recursive: true }); fs.writeFileSync(path.join(UD, '.migrado-de-openlume'), '');
const app = spawn(EXE, ['.', `--remote-debugging-port=${PORT}`], { cwd: PROJ, env: { ...process.env, PROJ_USERDATA: UD }, stdio: 'ignore' });
const mata = () => { try { execFileSync('taskkill', ['/PID', String(app.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { } };
let codigo = 0;
try {
  let pg; for (let i = 0; i < 80 && !pg; i++) { await wait(500); try { pg = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz'); } catch { } }
  if (!pg) throw new Error('janela do OpenLuz não apareceu');
  await wait(7000);
  const { ws, send } = await liga(pg); await send('Runtime.enable'); await send('Page.bringToFront'); await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Page.enable'); await send('Page.setBypassCSP', { enabled: true }); await send('Page.reload', { ignoreCache: true }); await wait(8000);
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, C = P.C, D = window.projDesktop; ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
  const click = async (expr) => { const r = await ev(`const e = (${expr}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 };`); if (!r) throw new Error('não achei ' + expr); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); await wait(300); };
  for (let i = 0; i < 3 && await ev(`return document.querySelectorAll('.dlgOver').length;`) > 0; i++) { await click(`[...document.querySelectorAll('.dlgOver button')].find(b => /Pular|Cancelar|Fechar/.test(b.textContent)) || [...document.querySelectorAll('.dlgOver button')].pop()`); await wait(500); }
  await ev(`return ${TAP};`);
  const info = await ev(`return await D.info();`);
  const mon = await ev(`return await D.displays();`), proj = mon.filter(d => !d.primary), nQuer = UMA ? 1 : 2;
  diz('monitores: ' + mon.map(d => `${d.label} ${d.w}×${d.h}${d.primary ? ' (principal)' : ''}`).join(' | '));
  if (proj.length < nQuer) throw new Error(`preciso de ${nQuer} projetor(es); há ${proj.length}`);
  if (!UMA) { await click(`document.querySelector('#btnAO')`); await wait(800); await click(`document.querySelector('#aoAdd')`); await click(`document.querySelector('#aoAddMenu [data-add="screen"]')`); await wait(400); await click(`document.querySelector('#aoOk')`); await wait(800); }
  const nTelas = await ev(`return S.screens.length;`);
  for (let i = 0; i < Math.min(nTelas, proj.length); i++) { await ev(`const s = document.querySelectorAll('#scrList select.dev')[${i}]; s.value = ${JSON.stringify(proj[i].id)}; s.dispatchEvent(new Event('change')); return 1;`); await wait(700); }
  if (!await ev(`return S.screens.some(s => s.win && !s.win.closed);`)) await click(`document.querySelector('#btnOut')`);
  await wait(3000);
  const nOut = await ev(`return S.screens.filter(s => s.win && !s.win.closed).length;`);
  diz(`# Vídeos reais (12-34), ${STAMP}: versão ${info.version} dev; Lízu decodificado ${process.env.SOFT ? 'no processador (SOFT=1)' : 'na placa'}; ${nOut} saída(s) abertas; composição ${await ev(`return P.engine.W + '×' + P.engine.H;`)} a 30 qps`);

  // ---- ferramentas
  const limpa = async () => { await ev(`for (let i = 0; i < S.layers.length; i++) P.eject(i); for (const L of S.layers) for (let c = 0; c < L.clips.length; c++) if (L.clips[c]) { try { P.C.releaseClip(L.clips[c]); if (L.clips[c].player) L.clips[c].player.close(); } catch { } L.clips[c] = null; } return 1;`); await wait(500); };
  const put = async (l, c, p) => { const t0 = Date.now(); await ev(`window.__projSoftDecode = ${process.env.SOFT ? 'true' : 'false'}; return 1;`); const ok = await ev(`return await P.putPath(${l}, ${c}, ${JSON.stringify(p)}, ${JSON.stringify(path.basename(p))});`); return { ok, ms: Date.now() - t0 }; };
  const K = `S.layers[0].clips[0]`;
  const grava = async (ms, fps) => { await ev(`window.__fps = ${fps}; window.__reg = []; window.__aud.blocos = []; window.__grava = true; return 1;`); await wait(ms);
    return ev(`window.__grava = false; const k = ${K}, v = k && (k.player ? k.player.audio : k.el), q = v && v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null; return { reg: window.__reg, aud: window.__aud.blocos, qps: P.loopQps(), perdidosDecoder: q ? q.droppedVideoFrames : null, brilho: window.__brilho(P.engine) };`); };
  // passo esperado por quadro do motor = qps do vídeo / 30 × velocidade; 24 qps a 30 = repete 1 em cada 5 (cadência), nunca pula
  const analisa = (reg, passo, N, dir = 1) => {
    const v = reg.filter(r => r[1] >= 0), inval = reg.length - v.length; let rep = 0, pulo = 0, volta = 0, maxInt = 0;
    let lentos = 0; for (let i = 1; i < reg.length; i++) { const d = reg[i][0] - reg[i - 1][0]; maxInt = Math.max(maxInt, d); if (d > 45) lentos++; }
    const ds = []; for (let i = 1; i < v.length; i++) { let d = (v[i][1] - v[i - 1][1]) * dir; if (N && d < -N / 2) d += N; ds.push(d); }
    for (const d of ds) { if (d === 0) rep++; else if (d < 0) volta++; else if (d > Math.ceil(passo + 0.01)) pulo++; }
    const andou = ds.reduce((a, b) => a + b, 0), esperado = Math.round(passo * ds.length), repEsperado = passo < 1 ? Math.round(ds.length * (1 - passo)) : 0;
    const qps = reg.length > 1 ? Math.round((reg.length - 1) / ((reg[reg.length - 1][0] - reg[0][0]) / 1000) * 10) / 10 : 0;
    const ok = reg.length > 20 && inval <= 2 && volta === 0 && pulo <= 2 && rep <= repEsperado + Math.max(3, ds.length * 0.02) && maxInt <= 50 && qps >= 29 && Math.abs(andou - esperado) <= Math.max(3, esperado * 0.03);
    return { ok, t: `${reg.length} quadros a ${qps} qps; repetidos ${rep}${repEsperado ? ' (cadência ' + repEsperado + ')' : ''}, pulados ${pulo}, para trás ${volta}, sem quadro ${inval}; maior intervalo ${Math.round(maxInt)} ms (${lentos} acima de 45 ms); andou ${andou} de ${esperado}` };
  };
  // som: buraco súbito = bloco quase mudo (< 0,0005) colado num bloco com som (> 0,02); música não cai a zero em 2,7 ms
  const buracos = (aud) => { let n = 0; for (let i = 1; i < aud.length; i++) if ((aud[i][1] < 5e-4 && aud[i - 1][1] > 0.02) || (aud[i - 1][1] < 5e-4 && aud[i][1] > 0.02 && i > 1 && aud[i - 2][1] > 0.02)) n++; return n; };
  const m0 = memoria(); diz(`memória no começo: ${m0} MB\n\n## Os arquivos\n\n| arquivo | codec | resolução | qps | Mb/s | som |\n|---|---|---|---|---|---|`);
  const videos = []; for (const n of ORIGINAIS) { const p = path.join(REAIS, n), s = sonda(p); if (!s) { diz(`| ${n} | ilegível | | | | |`); continue; } videos.push({ nome: n, p, ...s }); diz(`| ${n} | ${s.codec} | ${s.w}×${s.h} | ${s.fps} | ${(s.kbps / 1000).toFixed(1)} | ${s.som ? 'sim' : 'não'} |`); }

  // ---- converte no Lízu (Preparar: H.264 todo intra), medindo o tempo
  diz('\n## Conversão no Lízu\n\n| arquivo | tempo | tamanho | Mb/s |\n|---|---|---|---|');
  for (const v of videos) {
    const alvo = v.p.replace(/\.(mp4|webm|mkv|mov)$/i, '.proj.mp4'); const t0 = Date.now();
    if (!fs.existsSync(alvo)) { try { await ev(`return await D.media.prepare(${JSON.stringify(v.p)}, 'h264');`); } catch (e) { diz(`| ${v.nome} | FALHOU: ${e.message.slice(0, 120)} | | |`); continue; } }
    const s = sonda(alvo); v.lizu = alvo; v.lizuInfo = s;
    diz(`| ${v.nome} | ${Math.round((Date.now() - t0) / 1000)} s${Date.now() - t0 < 1500 ? ' (já existia)' : ''} | ${(fs.statSync(alvo).size / 1e6).toFixed(0)} MB | ${s ? (s.kbps / 1000).toFixed(0) : '?'} |`);
  }

  diz('\n## Tocando (as duas saídas abertas)\n\n| resultado | cena | arquivo | medida | nota |\n|---|---|---|---|---|');
  for (const v of videos) for (const [tipo, p] of [['original', v.p], ['Lízu', v.lizu]]) {
    if (!p) continue; const nome = path.basename(p);
    await limpa(); const r0 = await put(0, 0, p); if (!r0.ok) { anota('abre', nome, false, `não abriu (${r0.ms} ms)`); continue; }
    const dur = await ev(`return ${K}.dur;`), fps = v.fps, N = Math.round(dur * fps); await ev(`P.trigger(0, 0); return 1;`); await wait(1500);
    if (CENAS.includes('toca')) { await ev(`return await window.__ligaAudio(P);`);
      const r = await grava(20000, fps); const a = analisa(r.reg, fps / 30, N); const bur = v.som ? buracos(r.aud) : 0;
      anota(`toca 20 s (${tipo})`, nome, a.ok && r.brilho > 2 && bur === 0, a.t + `; decodificador descartou ${r.perdidosDecoder ?? '—'}; som: ${v.som ? bur + ' buraco(s)' : 'sem trilha'}`, `${v.w}×${v.h} ${v.fps} qps; abriu em ${r0.ms} ms; brilho ${r.brilho}`); }
    if (CENAS.includes('loop')) { await ev(`P.C.seekClip(${K}, ${K}.dur - 1.5); return 1;`); await wait(150);
      const r = await grava(3500, fps); const val = r.reg.filter(x => x[1] >= 0); let i0 = -1; for (let i = 1; i < val.length; i++) if (val[i][1] < val[i - 1][1] - N / 2) { i0 = i; break; }
      if (i0 < 0) anota(`emenda do loop (${tipo})`, nome, false, 'não vi a volta para o começo');
      else { const perd = (N - 1 - val[i0 - 1][1]) + val[i0][1], gap = Math.round(val[i0][0] - val[i0 - 1][0]); anota(`emenda do loop (${tipo})`, nome, perd <= Math.ceil(fps / 30) + 1 && gap <= 50, `último ${val[i0 - 1][1]} de ${N - 1}, primeiro ${val[i0][1]}: ${perd} quadro(s) perdido(s), ${gap} ms`); } }
    if (CENAS.includes('re')) { await ev(`P.C.seekClip(${K}, Math.min(30, ${K}.dur - 2)); P.C.playClip(${K}, -1, 1); return 1;`); await wait(800);
      const r = await grava(6000, fps); const a = analisa(r.reg, fps / 30, 0, -1); anota(`de trás para frente (${tipo})`, nome, a.ok, a.t); await ev(`P.C.playClip(${K}, 1, 1); return 1;`); }
    if (CENAS.includes('velocidade')) { await ev(`const c = ${K}; c.speed = 2; P.C.setRate(c, 1); return 1;`); await wait(800);
      const r = await grava(5000, fps); const a = analisa(r.reg, fps / 30 * 2, N); anota(`2× (${tipo})`, nome, a.ok, a.t); await ev(`const c = ${K}; c.speed = 1; P.C.setRate(c, 1); return 1;`); }
  }

  // ---- muitas camadas com os vídeos reais: originais, depois os do Lízu
  if (CENAS.includes('camadas')) for (const [tipo, n, filtro] of [['originais 4K', 4, v => v.w >= 3800], ['originais 4K', 8, v => v.w >= 3800], ['Lízu 4K', 4, v => v.w >= 3800 && v.lizu], ['Lízu 4K', 8, v => v.w >= 3800 && v.lizu], ['originais Full HD', 8, v => v.w < 2100]]) {
    const vs = videos.filter(filtro); if (!vs.length) continue; await limpa();
    while (await ev(`return S.layers.length;`) < n) { await ev(`document.querySelector('button[title^="Nova camada"]').click(); return 1;`); await wait(200); }
    const lista = Array.from({ length: n }, (_, i) => vs[i % vs.length]);
    for (let i = n - 1; i >= 0; i--) await put(i, 0, /Lízu/.test(tipo) ? lista[i].lizu : lista[i].p);
    for (let i = n - 1; i >= 0; i--) await ev(`P.trigger(${i}, 0); S.layers[${i}].opacity = ${i === 0 ? 1 : 0.5}; return 1;`);
    await wait(3000); const fps = lista[0].fps, N = Math.round((await ev(`return ${K}.dur;`)) * fps);
    const r = await grava(15000, fps); const a = analisa(r.reg, fps / 30, N);
    const paradas = await ev(`const t = []; for (let i = 0; i < ${n}; i++) { const k = S.layers[i].clips[0], m = k && (k.player || k.el); t.push(m ? m.currentTime : -1); } await new Promise(r => setTimeout(r, 1000)); let p = 0; for (let i = 0; i < ${n}; i++) { const k = S.layers[i].clips[0], m = k && (k.player || k.el); if (!m || Math.abs(m.currentTime - t[i]) < 0.3) p++; } return p;`);
    anota(`${n} camadas (${tipo})`, [...new Set(lista.map(x => x.nome))].join(' + '), a.ok && paradas === 0, `${a.t}; camadas paradas ${paradas}; memória ${memoria()} MB`);
  }
  // ---- vários vídeos juntos indo e vindo (vai e volta), 3+ efeitos em cada, os pesados no meio — Background Removal nas
  // duas camadas de cima (as com gente: Tears of Steel). Mede o laço inteiro: qps, intervalos, camadas paradas, máscara do recorte
  if (CENAS.includes('efeitos')) {
    const PES = ['bloom', 'delayrgb', 'trails', 'strokes', 'acuarela', 'gridcloner', 'warpspeed'], LEVES = ['blur', 'radialblur', 'kaleidoscope', 'shiftrgb', 'huerotate', 'displace', 'edgedetection', 'mirror', 'colorize', 'pixelblur', 'shiftglitch'];
    const gente = videos.filter(v => /tears/.test(v.nome)), resto = videos.filter(v => !/tears/.test(v.nome));
    for (const n of (process.env.NFX || '4,8').split(',').map(Number)) {
      await limpa(); while (await ev(`return S.layers.length;`) < n) { await ev(`document.querySelector('button[title^="Nova camada"]').click(); return 1;`); await wait(200); }
      // para achar engasgos: SEMBG=1 tira o Background Removal; SOLIZU=1 põe a versão Lízu em todas as camadas; SEMFX=1 tira os efeitos
      const plano = []; for (let i = 0; i < n; i++) { const v = i < 2 && gente.length ? gente[i % gente.length] : resto[i % resto.length] || videos[i % videos.length]; const lizu = (process.env.SOLIZU || i % 2 === 1) && v.lizu;
        let fx = i < 2 && !process.env.SEMBG ? ['backgroundremoval', PES[i % PES.length], LEVES[i % LEVES.length]] : [PES[i % PES.length], LEVES[i % LEVES.length], LEVES[(i + 4) % LEVES.length]];
        if (process.env.SEMFX) fx = [];
        plano.push({ p: lizu ? v.lizu : v.p, nome: path.basename(lizu ? v.lizu : v.p), fx }); }
      for (let i = n - 1; i >= 0; i--) await put(i, 0, plano[i].p);
      const montou = await ev(`const E = await import(new URL('effects.js', location.href).href); const plano = ${JSON.stringify(plano)}; const fora = [];
        for (let i = 0; i < plano.length; i++) { const c = S.layers[i].clips[0]; if (!c) { fora.push('camada ' + i + ' vazia'); continue; } c.tr.mode = 'bounce'; c.fx = [];
          for (const id of plano[i].fx) { const f = E.mkFx(id); if (f) c.fx.push(f); else fora.push(id); } }
        for (let i = plano.length - 1; i >= 0; i--) { P.trigger(i, 0); S.layers[i].opacity = i === 0 ? 1 : 0.6; }
        // começa cada um num ponto diferente, para as viradas não caírem juntas
        for (let i = 0; i < plano.length; i++) { const c = S.layers[i].clips[0]; if (c) P.C.seekClip(c, (c.dur * (i + 1) / (plano.length + 1))); }
        return fora;`);
      await wait(8000);   // o Background Removal carrega o modelo
      const e0 = excecoes.length, mA = memoria(); const r = await grava(30000, 24);
      const iv = []; for (let i = 1; i < r.reg.length; i++) iv.push(r.reg[i][0] - r.reg[i - 1][0]);
      const qps = r.reg.length > 1 ? Math.round((r.reg.length - 1) / ((r.reg[r.reg.length - 1][0] - r.reg[0][0]) / 1000) * 10) / 10 : 0, maxI = Math.round(Math.max(0, ...iv)), lentos = iv.filter(x => x > 50).length;
      const est = await ev(`const t = [], d = []; for (let i = 0; i < ${n}; i++) { const k = S.layers[i].clips[0], m = k && (k.player || k.el); t.push(m ? m.currentTime : -1); } await new Promise(r => setTimeout(r, 1500));
        let paradas = 0; for (let i = 0; i < ${n}; i++) { const k = S.layers[i].clips[0], m = k && (k.player || k.el); if (!m || Math.abs(m.currentTime - t[i]) < 0.2) { paradas++; d.push(i + ':' + (k ? k.name : '?') + ' t=' + (m ? m.currentTime.toFixed(2) : '?') + (k && k.player ? ' quadro ' + k.player.frameIndex : '')); } }
        const bg = []; for (let i = 0; i < Math.min(2, ${n}); i++) { const k = S.layers[i].clips[0]; const f = k && k.fx.find(x => x.id === 'backgroundremoval'); bg.push(f ? (f._maskTex ? 'com máscara' : 'SEM máscara') : '—'); }
        const dec = 'naPlaca=' + (S.layers.map(L => L.clips[0] && L.clips[0].player).find(Boolean)?.constructor.naPlaca) + ' ' + [...new Set(S.layers.slice(0, ${n}).map(L => L.clips[0] && L.clips[0].player && (L.clips[0].player.config.hardwareAcceleration + (L.clips[0].player.caiuPlaca ? ' (placa falhou: ' + L.clips[0].player.erroPlaca + ')' : ''))).filter(Boolean))].join(' / ');
        return { paradas: paradas ? paradas + ' (' + d.join('; ') + ')' : 0, bg: bg.concat(['Lízu ' + dec]), nfx: S.layers.slice(0, ${n}).reduce((s, L) => s + (L.clips[0] ? L.clips[0].fx.length : 0), 0) };`);
      // VIGIA=s: depois da medida, segue olhando a cada 5 s (qps, cada Lízu: segundos sem quadro novo; <video> preso em seek;
      // tempo de resposta do processo principal) — para achar o congelamento visto em 2026-12-05
      for (let s = 0; s < +(process.env.VIGIA || 0); s += 5) { await wait(5000);
        const v = await ev(`const t0 = performance.now(); await D.info(); const ipc = Math.round(performance.now() - t0), now = performance.now();
          return 'qps ' + P.loopQps() + ' | ipc ' + ipc + ' ms | ' + S.layers.slice(0, ${n}).map((L, i) => { const c = L.clips[0]; if (!c) return i + ' vazia'; const p = c.player;
            return p ? i + ' Lízu q' + p.frameIndex + ' ' + Math.round((now - p.lastOutAt) / 1000) + 's' + (p.pending != null ? ' pend' : '') + ' fila' + p.decoder.decodeQueueSize + ' infl' + p.inflight.size + (p.reverse ? ' ré' : '')
                     : i + ' vid t' + c.el.currentTime.toFixed(1) + (c.el.seeking ? ' SEEK' : '') + ' rs' + c.el.readyState; }).join(' · ');`);
        diz(`  vigia ${s + 5} s: ${v}`); }
      // VIGIA também conta os engasgos de verdade no período: intervalos > 200 ms entre quadros do motor
      if (+(process.env.VIGIA || 0)) { const r2 = await grava(+(process.env.VIGIA) * 1000, 24); const g = []; for (let i = 1; i < r2.reg.length; i++) { const d = r2.reg[i][0] - r2.reg[i - 1][0]; if (d > 200) g.push(Math.round(d)); }
        diz(`  engasgos > 200 ms em ${process.env.VIGIA} s: ${g.length}${g.length ? ' (' + g.slice(0, 12).join(', ') + ' ms)' : ''}; quadros > 50 ms: ${r2.reg.filter((x, i) => i && x[0] - r2.reg[i - 1][0] > 50).length} de ${r2.reg.length}`); }
      const mB = memoria(), ok = qps >= 28 && maxI <= 66 && lentos <= qps * 30 * 0.02 && est.paradas === 0 && est.bg.every(b => b !== 'SEM máscara') && excecoes.length === e0 && !montou.length;
      anota(`${n} camadas indo e vindo, ${est.nfx} efeitos`, plano.map(x => `${x.nome} [${x.fx.join(', ')}]`).join(' + '), ok,
        `${r.reg.length} quadros em 30 s a ${qps} qps; maior intervalo ${maxI} ms; quadros > 50 ms: ${lentos}; camadas paradas ${est.paradas}; recorte: ${est.bg.join(', ')}; memória ${mA} → ${mB} MB; exceções ${excecoes.length - e0}${montou.length ? '; não montou: ' + montou.join(', ') : ''}`);
    }
  }
  const mF = memoria(); diz(`\nmemória: ${m0} → ${mF} MB; exceções na página: ${excecoes.length}${excecoes.length ? ' — ' + [...new Set(excecoes)].slice(0, 5).join(' || ') : ''}`);
  const rep = resultados.filter(r => !r.ok); diz(`\n${resultados.length} medidas, ${rep.length} reprovadas${rep.length ? ': ' + rep.map(r => r.cena + ' / ' + r.nome).join('; ') : ''}`);
  if (await ev(`return S.screens.some(s => s.win && !s.win.closed);`)) { await click(`document.querySelector('#btnOut')`); await wait(1000); }
  ws.close();
} catch (e) { codigo = 1; diz('PAROU: ' + String(e.stack || e.message).slice(0, 800)); }
mata(); await wait(1500); process.exit(codigo);
