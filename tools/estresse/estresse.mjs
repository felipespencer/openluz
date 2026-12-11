// 12-34: stress test de vídeo e áudio do OpenLuz, com as duas saídas abertas nos projetores.
// Abre o dev (ou o instalado com EXE=...) com pasta de dados isolada e CDP na 9333, põe os clipes de prova (gera-clipes.mjs) na grade
// e mede, quadro a quadro do motor, o número estampado no vídeo (window.__tap no laço de desenho) e, no áudio, um analisador no master.
// Uso: [CENAS=toca,loop,...] [FORMATOS=h264-1080p30,...] [UMA=1] [EXE=...] node tools/estresse/estresse.mjs
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
const AQUI = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const PROJ = path.resolve(AQUI, '..', '..'), CLIPES = path.join(AQUI, 'clipes'), SAI = path.join(AQUI, 'saida'); fs.mkdirSync(SAI, { recursive: true });
const INST = process.env.EXE || '', UMA = !!process.env.UMA;
const CENAS = (process.env.CENAS || 'toca,loop,disparo,re,vaievolta,velocidade,troca,camadas,sinc,tom,volume').split(',');
const EXE = INST || path.join(PROJ, 'node_modules/electron/dist/electron.exe'), IMG = path.basename(EXE);
const UD = path.join(SAI, 'userdata'), PORT = 9333, base = 'http://127.0.0.1:' + PORT;
const STAMP = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
const arq = (n) => { const p = ['.mp4', '', '.mov', '.webm'].map(e => path.join(CLIPES, n + e)).find(f => fs.existsSync(f) && fs.statSync(f).isFile()); if (!p) throw new Error('falta o clipe ' + n + ' (rode gera-clipes.mjs)'); return p; };
const FORMATOS = (process.env.FORMATOS || 'h264-1080p30,h264-1080p60,h264-4k30,h264-gop1s-1080p30,hevc-4k30,hevc-4k60,vp9-1080p30.webm,prores-1080p30.mov,intra-1080p30.proj,h264-1366x768,h264-retrato-1080x1920,pesado-h264-1080p30,pesado-h264-1080p60,pesado-h264-4k30,pesado-hevc-4k30,pesado-hevc-4k60,pesado-intra-1080p30.proj').split(',');
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const paginas = async () => (await (await fetch(base + '/json')).json()).filter(p => p.type === 'page');
let excecoes = [];
async function liga(pg, escuta) { const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } else if (escuta && d.method === 'Runtime.exceptionThrown') excecoes.push(String(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 300)); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  return { ws, send }; }
const linhas = [], resultados = []; const diz = (s) => { console.log(s); linhas.push(s); fs.writeFileSync(path.join(SAI, `estresse-${STAMP}.txt`), linhas.join('\n') + '\n'); };
const memoria = () => { try { const t = execFileSync('tasklist', ['/FI', 'IMAGENAME eq ' + IMG, '/FO', 'CSV', '/NH']).toString('latin1'); let kb = 0; for (const l of t.split('\n')) { const m = l.match(/"([\d.,]+) K"\s*$/); if (m) kb += +m[1].replace(/[.,]/g, ''); } return Math.round(kb / 1024); } catch { return -1; } };
const anota = (cena, fmt, ok, medida, nota = '') => { resultados.push({ cena, fmt, ok, medida, nota }); diz(`| ${ok ? 'passa' : '**REPROVA**'} | ${cena} | ${fmt} | ${medida} | ${nota} |`); fs.writeFileSync(path.join(SAI, `estresse-${STAMP}.json`), JSON.stringify(resultados, null, 1)); };

// ---- o que roda dentro da página: leitor do número estampado e analisador de áudio
const TAP = `(() => {
  const BITS = 12; window.__reg = []; window.__alvo = null;   // __alvo: { x0, y0, w, h } do clipe dentro da composição (em pixels do motor)
  // leitura assíncrona (WebGL2: readPixels para um buffer na placa + fence, lido dois ou três quadros depois): um readPixels
  // síncrono por quadro obrigava o laço a esperar a placa e criava solavancos que o programa sozinho não tem
  const fila = [], livres = [];
  const decodifica = (buf, W, a, now) => {
    const lum = (r, x) => { const i = Math.max(0, Math.min(W - 1, Math.floor(x))) * 4; return (buf[r * W * 4 + i] + buf[r * W * 4 + i + 1] + buf[r * W * 4 + i + 2]) / 3; };
    let n = 0, ok = true;
    for (let k = 0; k < BITS; k++) { const x = a.x0 + (BITS - 1 - k + 0.5) * a.w / BITS, v1 = lum(0, x), v2 = lum(1, x); const bit = v1 > 128; if ((v2 > 128) === bit || Math.abs(v1 - 128) < 50 || Math.abs(v2 - 128) < 50) ok = false; if (bit) n |= 1 << k; }
    const fl = lum(2, a.x0 + a.w * 0.25);
    window.__reg.push([Math.round(now * 1e4) / 10, ok ? n : -1, fl > 200 ? 1 : 0, Math.round(fl)]);
  };
  const colhe = (gl, tudo) => {
    while (fila.length) { const q = fila[0]; const st = gl.clientWaitSync(q.sync, 0, 0); if (!tudo && st === gl.TIMEOUT_EXPIRED) break;
      if (tudo && st === gl.TIMEOUT_EXPIRED) gl.clientWaitSync(q.sync, gl.SYNC_FLUSH_COMMANDS_BIT, 50e6);
      fila.shift(); gl.deleteSync(q.sync); const buf = new Uint8Array(q.W * 4 * 3);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, q.pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, buf); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      livres.push(q.pbo); decodifica(buf, q.W, q.a, q.now); }
  };
  window.__colhe = (eng) => colhe(eng.gl, true);
  window.__tap = (eng, now) => {
    const gl = eng.gl; colhe(gl, false);
    const a = window.__alvo; if (!a || !window.__grava) return; const W = eng.W, H = eng.H, bh = a.h / 18;
    let pbo = livres.pop(); if (!pbo) pbo = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); if (!pbo._t || pbo._t !== W) { gl.bufferData(gl.PIXEL_PACK_BUFFER, W * 4 * 3, gl.STREAM_READ); pbo._t = W; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    [a.y0 + bh * 0.5, a.y0 + bh * 1.5, a.y0 + a.h * 0.8].forEach((y, r) => gl.readPixels(0, Math.max(0, Math.min(H - 1, H - 1 - Math.floor(y))), W, 1, gl.RGBA, gl.UNSIGNED_BYTE, r * W * 4));
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    fila.push({ pbo, sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), W, a: { ...a }, now }); gl.flush();
  };
  // áudio: AudioWorklet no fim da cadeia (master), resumo a cada 128 amostras: tempo do contexto, RMS, maior salto entre amostras
  window.__aud = { blocos: [], pronto: false, err: '' };
  window.__ligaAudio = async (P) => {
    const A = P.audio; if (!A.ctx) A.ensure ? A.ensure() : null; const ac = A.ctx; if (!ac) { window.__aud.err = 'sem AudioContext'; return false; }
    if (window.__aud.pronto) return true;
    const code = "class S extends AudioWorkletProcessor { process(i){ const c = i[0] && i[0][0]; if (c) { let s = 0, d = 0, p = this.ult || 0; for (let k = 0; k < c.length; k++) { s += c[k]*c[k]; const j = Math.abs(c[k]-p); if (j > d) d = j; p = c[k]; } this.ult = p; this.port.postMessage([currentTime, Math.sqrt(s/c.length), d]); } return true; } } registerProcessor('sonda', S);";
    try { await ac.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'application/javascript' }))); }
    catch (e) { window.__aud.err = 'worklet: ' + e.message; return false; }
    const n = new AudioWorkletNode(ac, 'sonda'); const z = ac.createGain(); z.gain.value = 0; A.master.connect(n); n.connect(z); z.connect(ac.destination);
    n.port.onmessage = (m) => { if (window.__grava) window.__aud.blocos.push(m.data); };
    window.__aud.pronto = true; window.__aud.ac = ac; return true;
  };
  window.__mapaTempo = () => { const ac = window.__aud.ac; if (!ac) return null; const o = ac.getOutputTimestamp(); return { ctx: o.contextTime, perf: o.performanceTime, lat: ac.outputLatency || 0, base: ac.baseLatency || 0 }; };
  return 1; })()`;

try { await fetch(base + '/json'); console.log('PAROU: porta 9333 ocupada'); process.exit(2); } catch { }
fs.rmSync(UD, { recursive: true, force: true }); fs.mkdirSync(UD, { recursive: true }); fs.writeFileSync(path.join(UD, '.migrado-de-openlume'), '');
const app = spawn(EXE, INST ? [`--remote-debugging-port=${PORT}`] : ['.', `--remote-debugging-port=${PORT}`], { cwd: INST ? path.dirname(EXE) : PROJ, env: { ...process.env, PROJ_USERDATA: UD }, stdio: 'ignore' });
const mata = () => { try { execFileSync('taskkill', ['/PID', String(app.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { } };
let codigo = 0;
try {
  let pg; for (let i = 0; i < 80 && !pg; i++) { await wait(500); try { pg = (await paginas()).find(p => p.title === 'OpenLuz'); } catch { } }
  if (!pg) throw new Error('janela do OpenLuz não apareceu');
  await wait(7000);
  const { ws, send } = await liga(pg, true);
  await send('Runtime.enable'); await send('Page.bringToFront'); await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  // a política de segurança da página barra o AudioWorklet do analisador (script de blob:); só neste teste ela é ignorada
  await send('Page.enable'); await send('Page.setBypassCSP', { enabled: true }); await send('Page.reload', { ignoreCache: true }); await wait(8000);
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, C = P.C, D = window.projDesktop; ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
  const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...extra });
  const click = async (x, y) => { await mouse('mouseMoved', x, y, { buttons: 0 }); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); await wait(250); };
  const onde = async (expr) => ev(`const e = (${expr}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;`);
  const cl = async (expr) => { const r = await onde(expr); if (!r) throw new Error('não achei na tela: ' + expr.slice(0, 90)); await click(r.x, r.y); };

  const info = await ev(`return await D.info();`);
  diz(`# Stress test de vídeo e áudio (12-34), ${STAMP}: versão ${info.version}, ${info.packaged ? 'instalado' : 'desenvolvimento'}; ${UMA ? 'UMA saída' : 'DUAS saídas'}`);
  for (let i = 0; i < 3 && await ev(`return document.querySelectorAll('.dlgOver').length;`) > 0; i++) { await cl(`[...document.querySelectorAll('.dlgOver button')].find(b => /Pular|Cancelar|Fechar/.test(b.textContent)) || [...document.querySelectorAll('.dlgOver button')].pop()`); await wait(500); }
  await ev(`return ${TAP};`);
  // ---- saídas nos projetores (como o carga.mjs do 12-19)
  const mon = await ev(`return await D.displays();`), proj = mon.filter(d => !d.primary);
  diz('monitores: ' + mon.map(d => `${d.label} ${d.w}×${d.h}${d.primary ? ' (principal)' : ''}`).join(' | '));
  const nQuer = UMA ? 1 : 2; if (proj.length < nQuer) throw new Error(`preciso de ${nQuer} projetor(es) ligado(s); há ${proj.length}`);
  if (!UMA) { await cl(`document.querySelector('#btnAO')`); await wait(800); await cl(`document.querySelector('#aoAdd')`); await cl(`document.querySelector('#aoAddMenu [data-add="screen"]')`); await wait(400); await cl(`document.querySelector('#aoOk')`); await wait(800); }
  const nTelas = await ev(`return S.screens.length;`);
  for (let i = 0; i < Math.min(nTelas, proj.length); i++) { await ev(`const s = document.querySelectorAll('#scrList select.dev')[${i}]; s.value = ${JSON.stringify(proj[i].id)}; s.dispatchEvent(new Event('change')); return 1;`); await wait(700); }
  if (!await ev(`return S.screens.some(s => s.win && !s.win.closed);`)) await cl(`document.querySelector('#btnOut')`);
  await wait(3000);
  const nOut = (await paginas()).filter(p => p.url.includes('output.html')).length;
  diz(`saídas abertas: ${nOut}`); if (nOut < nQuer) throw new Error('esperava ' + nQuer + ' saída(s)');
  diz('\n| resultado | cena | formato | medida | nota |\n|---|---|---|---|---|');

  // ---- ferramentas
  const put = async (l, c, nome) => { const p = arq(nome); const t0 = Date.now(); let ok = await ev(`return await P.putPath(${l}, ${c}, ${JSON.stringify(p)}, ${JSON.stringify(path.basename(p))});`);
    let aviso = ok ? '' : await ev(`return document.querySelector('#toast')?.textContent || '';`);
    if (!ok && /Preparando/.test(aviso)) { for (let i = 0; i < 180 && !ok; i++) { await wait(1000); ok = await ev(`return !!S.layers[${l}].clips[${c}];`); } aviso = 'preparado sozinho em ' + Math.round((Date.now() - t0) / 1000) + ' s'; }
    return { ok, ms: Date.now() - t0, aviso }; };
  const clipe = (l, c) => `S.layers[${l}].clips[${c}]`;
  const alvo = async (l, c) => ev(`const k = ${clipe(l, c)}, W = P.engine.W, H = P.engine.H, a = k.w / k.h; let w = W, h = H; if (a < W / H) w = H * a; else h = W / a; window.__alvo = { x0: (W - w) / 2, y0: (H - h) / 2, w, h }; return { w: k.w, h: k.h, dur: k.dur, fps: k.player ? k.player.fps : null };`);
  const grava = async (ms, durante) => { await ev(`window.__reg = []; window.__aud.blocos = []; window.__grava = true; return 1;`); const t0 = Date.now(); if (durante) await durante(); const falta = ms - (Date.now() - t0); if (falta > 0) await wait(falta);
    const r = await ev(`window.__grava = false; window.__colhe(P.engine); return { reg: window.__reg, aud: window.__aud.blocos, mapa: window.__mapaTempo(), qps: P.loopQps() };`); return r; };
  // análise do número quadro a quadro: passo esperado por quadro do motor = qps do clipe / qps do motor × velocidade
  const analisa = (reg, passo, { comLoop = false, N = 0, dir = 1 } = {}) => {
    const v = reg.filter(r => r[1] >= 0), inval = reg.length - v.length; let rep = 0, pulo = 0, volta = 0, pior = 0, maxInt = 0;
    for (let i = 1; i < reg.length; i++) maxInt = Math.max(maxInt, reg[i][0] - reg[i - 1][0]);
    const ds = []; for (let i = 1; i < v.length; i++) { let d = (v[i][1] - v[i - 1][1]) * dir; if (comLoop && N && d < -N / 2) d += N; ds.push(d); }
    for (const d of ds) { if (d === 0) rep++; else if (d < 0) volta++; else if (d > Math.ceil(passo) + (passo % 1 ? 0 : 0)) pulo++; pior = Math.max(pior, Math.abs(d - passo)); }
    const andou = ds.reduce((a, b) => a + b, 0), esperado = passo * ds.length;
    return { quadros: reg.length, inval, rep, pulo, volta, desvio: Math.round(pior * 10) / 10, maxInt: Math.round(maxInt), andou, esperado: Math.round(esperado), qpsMotor: reg.length > 1 ? Math.round((reg.length - 1) / ((reg[reg.length - 1][0] - reg[0][0]) / 1000) * 10) / 10 : 0 };
  };
  const txt = (a) => `${a.quadros} quadros a ${a.qpsMotor} qps; repetidos ${a.rep}, pulados ${a.pulo}, para trás ${a.volta}, ilegíveis ${a.inval}; maior intervalo ${a.maxInt} ms; andou ${a.andou} de ${a.esperado}`;
  const limpa = async () => { await ev(`for (let i = 0; i < S.layers.length; i++) P.eject(i); for (const L of S.layers) for (let c = 0; c < L.clips.length; c++) if (L.clips[c]) { try { P.C.releaseClip(L.clips[c]); } catch { } L.clips[c] = null; } return 1;`); await wait(500); };
  const m0 = memoria(); diz(`memória no começo: ${m0} MB`);

  // ---- 1. cada formato tocando sozinho (12 s), e a emenda do loop
  for (const f of FORMATOS) {
    if (!CENAS.includes('toca') && !CENAS.includes('loop')) break;
    await limpa(); let p; try { p = await put(0, 0, f); } catch (e) { anota('abre', f, false, e.message); continue; }
    if (!p.ok) { anota('abre', f, false, `não abriu (${p.ms} ms)`, p.aviso); continue; }
    const k = await alvo(0, 0); const fpsC = k.fps || +(f.match(/[pk](\d\d)(?:\.|$)/) || [0, 30])[1]; const N = Math.round(k.dur * fpsC);
    await ev(`P.trigger(0, 0); return 1;`); await wait(1500);
    if (CENAS.includes('toca')) {
      const r = await grava(12000); const qm = 30; const a = analisa(r.reg, fpsC / qm, { comLoop: true, N });
      const ok = a.inval <= 1 && a.volta === 0 && a.maxInt <= 50 && a.qpsMotor >= 29 && Math.abs(a.andou - a.esperado) <= Math.max(3, a.esperado * 0.01) && (fpsC <= qm ? a.rep <= 2 && a.pulo === 0 : a.pulo <= 2);
      anota('toca 12 s', f, ok, txt(a), `${k.w}×${k.h} ${fpsC} qps; abriu em ${p.ms} ms${p.aviso ? ' (' + p.aviso + ')' : ''}`);
    }
    if (CENAS.includes('loop')) for (let volta = 0; volta < +(process.env.VOLTAS || 1); volta++) {   // VOLTAS=20: a emenda medida 20 vezes (12-34)
      await ev(`P.C.seekClip(${clipe(0, 0)}, ${clipe(0, 0)}.dur - 1.5); return 1;`); await wait(200);
      const r = await grava(3500); const v = r.reg.filter(x => x[1] >= 0);
      let i0 = -1; for (let i = 1; i < v.length; i++) if (v[i][1] < v[i - 1][1] - N / 2) { i0 = i; break; }
      if (i0 < 0) { anota('emenda do loop', f, false, 'não vi a volta para o começo em 3,5 s', `N=${N}`); }
      else { const ult = v[i0 - 1][1], pri = v[i0][1], tGap = v[i0][0] - v[i0 - 1][0]; const ilegiveis = r.reg.filter(x => x[0] > v[i0 - 1][0] && x[0] < v[i0][0]).length;
        let rep = 0; for (let i = Math.max(1, i0 - 5); i < Math.min(v.length, i0 + 6); i++) if (i !== i0 && v[i][1] === v[i - 1][1]) rep++;
        const perdidos = (N - 1 - ult) + pri; const ok = perdidos <= Math.ceil(fpsC / 30) + 1 && rep <= 1 && ilegiveis === 0 && tGap <= 50;
        const gem = await ev(`return ${clipe(0, 0)}._gemeoUlt || ''; `);
        anota('emenda do loop', f, ok, (gem ? `[${gem}] ` : '') + `último antes ${ult} de ${N - 1}, primeiro depois ${pri}; ${perdidos} quadro(s) perdido(s), ${rep} repetido(s) em volta, ${ilegiveis} ilegível(is), ${Math.round(tGap)} ms na emenda`); }
    }
  }

  // ---- 2. disparo, ré, vai e volta, velocidade, troca rápida (nos três de base)
  const BASE = (process.env.BASE || 'h264-1080p30,intra-1080p30.proj,pesado-h264-4k30,pesado-hevc-4k30').split(',');
  if (CENAS.some(c => ['disparo', 're', 'vaievolta', 'velocidade', 'troca'].includes(c))) for (const f of BASE) {
    await limpa(); const p = await put(0, 0, f); if (!p.ok) { anota('abre', f, false, 'não abriu'); continue; }
    const k = await alvo(0, 0); const fpsC = k.fps || +(f.match(/[pk](\d\d)(?:\.|$)/) || [0, 30])[1], N = Math.round(k.dur * fpsC);
    if (CENAS.includes('disparo')) {
      const lat = []; for (let i = 0; i < 8; i++) { await ev(`P.C.seekClip(${clipe(0, 0)}, 6 + ${i}); return 1;`); await wait(600);
        const r = await grava(900, async () => { await wait(150); await ev(`window.__marca = performance.now(); P.trigger(0, 0); return 1;`); });
        const t = await ev(`return window.__marca;`); const depois = r.reg.filter(x => x[0] >= t); const j = depois.findIndex(x => x[1] >= 0 && x[1] <= 2);
        lat.push(j < 0 ? 99 : j); }
      const ok = Math.max(...lat) <= 2; anota('disparo de novo (8×)', f, ok, `quadros do motor até mostrar o começo: ${lat.join(', ')}`);
    }
    if (CENAS.includes('re')) {
      await ev(`P.trigger(0, 0); return 1;`); await wait(500); await ev(`P.C.seekClip(${clipe(0, 0)}, 15); P.C.playClip(${clipe(0, 0)}, -1, 1); return 1;`); await wait(800);
      const fase = [];   // diagnóstico (12-34): onde o relógio do reprodutor cai dentro do quadro (0 = na divisa) a cada desenho
      const r = await grava(6000, async () => { for (let i = 0; i < 40; i++) { fase.push(await ev(`const p = ${clipe(0, 0)}.player; return p ? +(((p.time - p.ajuste) * p.fps) % 1).toFixed(2) : null;`)); await wait(97); } });
      const a = analisa(r.reg, fpsC / 30, { dir: -1 }); const ok = a.inval <= 1 && a.volta === 0 && a.pulo <= 2 && a.maxInt <= 50 && a.rep <= 3;
      anota('de trás para frente 6 s', f, ok, txt(a), fase[0] != null ? 'fase ' + fase.slice(0, 20).join(' ') : ''); await ev(`P.C.playClip(${clipe(0, 0)}, 1, 1); return 1;`);
    }
    if (CENAS.includes('vaievolta')) {
      await ev(`const c = ${clipe(0, 0)}; c.tr.mode = 'bounce'; P.trigger(0, 0); return 1;`); await wait(400); await ev(`P.C.seekClip(${clipe(0, 0)}, ${clipe(0, 0)}.dur - 1.5); return 1;`); await wait(100);
      const r = await grava(4000); const v = r.reg.filter(x => x[1] >= 0); let topo = -1; for (let i = 1; i < v.length - 1; i++) if (v[i][1] >= v[i - 1][1] && v[i][1] >= v[i + 1][1] && v[i][1] > N - 20) { topo = i; break; }
      const desce = topo >= 0 ? analisa(r.reg.filter(x => x[0] > v[topo][0] + 100), fpsC / 30, { dir: -1 }) : null;
      const ok = topo >= 0 && N - 1 - v[topo][1] <= 2 && desce && desce.volta === 0 && desce.inval <= 1 && desce.maxInt <= 50 && desce.rep <= 3 && Math.abs(desce.andou - desce.esperado) <= Math.max(3, desce.esperado * 0.05);
      anota('vai e volta (virada no fim)', f, ok, topo < 0 ? 'não virou' : `virou no quadro ${v[topo][1]} de ${N - 1}; depois: ${txt(desce)}`);
      await ev(`${clipe(0, 0)}.tr.mode = 'loop'; P.C.playClip(${clipe(0, 0)}, 1, 1); return 1;`);
    }
    if (CENAS.includes('velocidade')) for (const sp of [0.25, 0.5, 2, 4]) {
      await ev(`const c = ${clipe(0, 0)}; c.speed = ${sp}; P.trigger(0, 0); P.C.setRate(c, 1); return 1;`); await wait(800);
      const r = await grava(5000); const a = analisa(r.reg, fpsC / 30 * sp, { comLoop: true, N }); const ok = a.inval <= 1 && a.volta === 0 && a.maxInt <= 50 && Math.abs(a.andou - a.esperado) <= Math.max(3, a.esperado * 0.03);
      anota(`velocidade ${sp}×`, f, ok, txt(a)); await ev(`const c = ${clipe(0, 0)}; c.speed = 1; P.C.setRate(c, 1); return 1;`);
    }
    if (CENAS.includes('troca')) {
      await put(0, 1, f); const e0 = excecoes.length, mA = memoria();
      const r = await grava(30000, async () => { const t0 = Date.now(); let i = 0; while (Date.now() - t0 < 29000) { await ev(`P.trigger(0, ${i % 2}); return 1;`); i++; await wait(100); } });
      await wait(3000); const mB = memoria(); await ev(`P.trigger(0, 0); return 1;`); await wait(1500);
      const r2 = await grava(5000); const a = analisa(r2.reg, fpsC / 30, { comLoop: true, N }); const vazias = r.reg.filter(x => x[1] < 0).length;
      const ok = excecoes.length === e0 && a.inval <= 1 && a.maxInt <= 50 && mB - mA < 300;
      anota('troca 10×/s por 30 s', f, ok, `quadros sem imagem legível durante a troca ${vazias} de ${r.reg.length}; motor ${r.qps} qps; memória ${mA} → ${mB} MB; depois toca: ${txt(a)}`, `${excecoes.length - e0} exceção(ões)`);
    }
  }

  // ---- 3. muitas camadas de vídeo juntas (o número lido é o da camada de cima)
  // uso real: 8 e 16 camadas de 1080p (comum, pesado, Lízu, VP9, 60 qps); limite da máquina: 4 e 8 com 4K a 100–150 Mb/s
  const MIX1080 = ['pesado-h264-1080p30', 'h264-1080p30', 'intra-1080p30.proj', 'vp9-1080p30.webm', 'h264-1080p60', 'h264-gop1s-1080p30'];
  const MIX4K = ['pesado-h264-1080p30', 'pesado-h264-4k30', 'pesado-hevc-4k30', 'pesado-intra-1080p30.proj', 'pesado-h264-1080p60', 'h264-1080p30'];
  const RODADAS = process.env.MIX ? [[+(process.env.NCAM || 8), process.env.MIX.split(',')]] : [[8, MIX1080], [16, MIX1080], [4, MIX4K], [8, MIX4K]];
  if (CENAS.includes('camadas')) for (const [n, base] of RODADAS) {
    await limpa(); while (await ev(`return S.layers.length;`) < n) { await ev(`document.querySelector('button[title^="Nova camada"]').click(); return 1;`); await wait(200); }
    const lista = Array.from({ length: n }, (_, i) => base[i % base.length]);
    for (let i = n - 1; i >= 0; i--) await put(i, 0, lista[i]);
    await alvo(0, 0); const N = Math.round((await ev(`return ${clipe(0, 0)}.dur;`)) * 30);
    for (let i = n - 1; i >= 0; i--) await ev(`P.trigger(${i}, 0); S.layers[${i}].opacity = ${i === 0 ? 1 : 0.5}; return 1;`);
    await wait(3000); const r = await grava(15000); const a = analisa(r.reg, 1, { comLoop: true, N });
    const andando = await ev(`const vs = []; for (let i = 0; i < ${n}; i++) { const k = S.layers[i].clips[0]; const m = k && (k.player || k.el); vs.push(m ? m.currentTime : -1); } await new Promise(r => setTimeout(r, 1000)); let paradas = 0; for (let i = 0; i < ${n}; i++) { const k = S.layers[i].clips[0]; const m = k && (k.player || k.el); if (!m || Math.abs(m.currentTime - vs[i]) < 0.3) paradas++; } return paradas;`);
    const ok = a.qpsMotor >= 28 && a.maxInt <= 60 && a.inval <= 2 && andando === 0;
    anota(`${n} camadas de vídeo (${base === MIX4K ? 'com 4K pesado' : '1080p'})`, lista.slice(0, 6).join(' + '), ok, `${txt(a)}; camadas paradas: ${andando}; memória ${memoria()} MB`);
  }

  // ---- 4. áudio: sincronia (clique × flash), buraco/estalo no tom, volume e mudo
  if (CENAS.some(c => ['sinc', 'tom', 'volume'].includes(c))) {
    await limpa();
    const ligaAudio = async () => { const ok = await ev(`return await window.__ligaAudio(P);`); if (!ok) throw new Error('analisador de áudio: ' + await ev(`return window.__aud.err;`)); };
    if (CENAS.includes('sinc')) for (const f of ['sinc-h264-1080p30', 'sinc-intra-1080p30.proj', 'sinc-hevc-4k30']) {
      await limpa(); await put(0, 0, f); await alvo(0, 0); await ev(`P.trigger(0, 0); return 1;`); await wait(1200); await ligaAudio();
      const r = await grava(+(process.env.SINC_S || 60) * 1000); const m = r.mapa; const sr = 48000;
      const flashes = []; for (let i = 1; i < r.reg.length; i++) if (r.reg[i][2] && !r.reg[i - 1][2]) flashes.push(r.reg[i][0]);
      const cliques = []; let quieto = 0; for (const [t, rms] of r.aud) { if (rms > 0.05 && quieto > 20) cliques.push((t - m.ctx) * 1000 + m.perf); quieto = rms > 0.05 ? 0 : quieto + 1; }
      const pares = []; for (const fl of flashes) { const c = cliques.reduce((b, x) => Math.abs(x - fl) < Math.abs(b - fl) ? x : b, Infinity); if (Math.abs(c - fl) < 400) pares.push(Math.round(c - fl)); }
      const med = pares.length ? pares.slice().sort((a, b) => a - b)[pares.length >> 1] : NaN, ini = pares.slice(0, 5), fim = pares.slice(-5), media = (x) => x.reduce((a, b) => a + b, 0) / (x.length || 1);
      // referência: a imagem medida é a do desenho; até virar luz ela ainda passa pela janela de saída (1–2 batidas do monitor
      // dela) e pelo projetor (~20–50 ms). Som até 90 ms depois do desenho chega junto com a luz; deriva no máximo 20 ms
      const deriva = Math.round(media(fim) - media(ini)), ok = pares.length >= flashes.length * 0.9 && med >= -10 && med <= 90 && Math.abs(deriva) <= 20;
      anota('sincronia som × imagem', f, ok, `${pares.length} pares de ${flashes.length} flashes/${cliques.length} cliques; som − imagem: mediana ${med} ms, começo ${Math.round(media(ini))}, fim ${Math.round(media(fim))} (deriva ${deriva} ms)`, `som: instante em que sai da placa (getOutputTimestamp, latência ${Math.round((m.lat + m.base) * 1000)} ms já dentro); imagem: instante do desenho da composição, antes da janela de saída e do projetor`);
    }
    if (CENAS.includes('tom')) for (const [f, sp] of [['tom-h264-1080p30', 1], ['tom-mp3-h264-1080p30', 1], ['tom-h264-1080p30', 2]]) {
      await limpa(); await put(0, 0, f); await alvo(0, 0); await ev(`const c = ${clipe(0, 0)}; c.speed = ${sp}; P.trigger(0, 0); P.C.setRate(c, 1); return 1;`); await wait(1200); await ligaAudio();
      const r = await grava(45000 / sp); const rms = r.aud.map(b => b[1]); const ref = rms.slice().sort((a, b) => a - b)[Math.floor(rms.length * 0.5)];
      let buracos = 0, dentro = 0, maior = 0; const ts = []; for (const [t, v] of r.aud) { if (v < ref * 0.5) { dentro++; if (dentro === 1) ts.push(t); } else { if (dentro) { buracos++; maior = Math.max(maior, dentro); } dentro = 0; } }
      const amp = ref * Math.SQRT2, estalos = r.aud.filter(b => b[2] > Math.max(0.3 * amp, amp * 2 * Math.PI * 440 * sp / 48000 * 3)).length;
      const loops = Math.floor(45 / 20); const ok = buracos === 0 && estalos === 0;
      anota(`tom contínuo${sp !== 1 ? ' a ' + sp + '×' : ''} (${loops} voltas do loop)`, f, ok, `${r.aud.length} blocos; nível ${ref.toFixed(3)}; buracos (−6 dB) ${buracos}${buracos ? `, o maior ${(maior * 128 / 48).toFixed(1)} ms, em ${ts.slice(0, 6).map(t => (t - r.aud[0][0]).toFixed(2) + ' s').join(', ')}` : ''}; estalos ${estalos}`);
    }
    if (CENAS.includes('volume')) {
      await limpa(); await put(0, 0, 'tom-h264-1080p30'); await alvo(0, 0); await ev(`P.trigger(0, 0); return 1;`); await wait(1200); await ligaAudio();
      const r = await grava(4000, async () => { await wait(1000); await ev(`window.__m1 = window.__aud.ac.currentTime; S.layers[0].volume = 0; return 1;`); await wait(1000); await ev(`window.__m2 = window.__aud.ac.currentTime; S.layers[0].volume = 1; return 1;`); await wait(800); await ev(`window.__m3 = window.__aud.ac.currentTime; const c = ${clipe(0, 0)}; c.audio.mute = true; P.C.applyAudio(c); return 1;`); });
      const [m1, m2, m3] = await ev(`return [window.__m1, window.__m2, window.__m3];`);
      const nivel = (a, b) => { const x = r.aud.filter(q => q[0] >= a && q[0] < b).map(q => q[1]); return x.length ? x.reduce((s, v) => s + v, 0) / x.length : -1; };
      const antes = nivel(m1 - 0.5, m1), zero = nivel(m1 + 0.1, m2), volta = nivel(m2 + 0.1, m3), mudo = nivel(m3 + 0.1, m3 + 0.6);
      const ok = antes > 0.03 && zero < antes * 0.02 && volta > antes * 0.8 && mudo < antes * 0.02;
      anota('volume da camada e mudo do clipe', 'tom-h264-1080p30', ok, `nível ${antes.toFixed(3)} → volume 0: ${zero.toFixed(4)} → volume 1: ${volta.toFixed(3)} → mudo: ${mudo.toFixed(4)} (100 ms depois de cada mudança)`);
    }
  }

  const mF = memoria();
  diz(`\nmemória: ${m0} → ${mF} MB; exceções na página: ${excecoes.length}${excecoes.length ? ' — ' + [...new Set(excecoes)].slice(0, 6).join(' || ') : ''}`);
  const rep = resultados.filter(r => !r.ok); diz(`\n${resultados.length} medidas, ${rep.length} reprovadas${rep.length ? ': ' + rep.map(r => r.cena + ' / ' + r.fmt).join('; ') : ''}`);
  if (await ev(`return S.screens.some(s => s.win && !s.win.closed);`)) { await cl(`document.querySelector('#btnOut')`); await wait(1000); }
  ws.close();
} catch (e) { codigo = 1; diz('PAROU: ' + String(e.stack || e.message).slice(0, 800)); }
mata(); await wait(1500); process.exit(codigo);
