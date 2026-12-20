// 15-02: bateria da live. Abre o OpenLuz de desenvolvimento ESCONDIDO (PROJ_ESCONDIDO: janelas transparentes, nada
// aparece na tela) com pasta de dados própria, põe um clipe de prova (número do quadro em binário + 440 Hz) e transmite
// para um "serviço de mentira": o próprio ffmpeg escutando RTMP em 127.0.0.1. Depois confere o arquivo que chegou.
// Uso: node tools/live-check.mjs            (todas as rodadas)
//      SO=formatos node tools/live-check.mjs (uma rodada: basico | formatos | queda | chave | janela | carga)
//      ALGODAO=1 ...                         (no modo leve, --algodao)
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const PROJ = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const FF = path.join(PROJ, 'tools/ffmpeg/ffmpeg.exe'), FP = process.env.FFPROBE || 'ffprobe';
const CLIPE = path.join(PROJ, 'tools/estresse/clipes/' + (process.env.CLIPE || 'tom-h264-1080p30') + '.mp4');
const PORT = +(process.env.PROJ_CDP || 9333), base = 'http://127.0.0.1:' + PORT, RTMP = 19360, CHAVE = 'chave-de-teste-7Qx2';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'live-check-')), UD = path.join(TMP, 'dados');
const SO = process.env.SO || '';
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let falhas = 0; const check = (n, ok, x = '') => { if (!ok) falhas++; console.log((ok ? 'OK    ' : 'FALHA ') + n + (x !== '' ? '  — ' + x : '')); };
// clipe de ruído (enche a banda do codificador): feito aqui na primeira vez
if (!fs.existsSync(CLIPE) && /ruido-1080p30/.test(CLIPE)) execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:r=30,noise=alls=60:allf=t', '-f', 'lavfi', '-i', 'sine=f=440:r=48000', '-t', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', '20M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', CLIPE]);
if (!fs.existsSync(CLIPE)) { console.log('falta o clipe de prova: node tools/estresse/gera-clipes.mjs'); process.exit(2); }
try { await fetch(base + '/json'); console.log('PAROU: porta ' + PORT + ' ocupada (feche o OpenLuz de desenvolvimento)'); process.exit(2); } catch { }

// ---- servidor RTMP de mentira: grava o que chega num .flv ----
function servidor(nome) {
  const out = path.join(TMP, nome + '.flv');
  const p = spawn(FF, ['-hide_banner', '-loglevel', 'error', '-listen', '1', '-timeout', '60', '-i', `rtmp://127.0.0.1:${RTMP}/live/${CHAVE}`, '-c', 'copy', '-y', out], { stdio: 'ignore' });
  const fim = new Promise(r => p.on('close', r));
  return { out, p, fim, mata: () => { try { p.kill(); } catch { } } };
}
const probe = (f) => JSON.parse(execFileSync(FP, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', f]).toString());
// números dos quadros (faixa de 12 bits no topo, ver tools/estresse/gera-clipes.mjs); só serve para a Composição inteira
function numeros(f, W, H) {
  const bh = Math.round(H / 18), fr = W * 2 * bh, y1 = Math.floor(bh * 0.5), y2 = Math.floor(bh * 1.5), bw = W / 12, n = [];
  return new Promise((ok, erro) => {
    const p = spawn(FF, ['-v', 'error', '-i', f, '-vf', `crop=${W}:${2 * bh}:0:0,format=gray`, '-f', 'rawvideo', 'pipe:1']);
    let resto = Buffer.alloc(0);
    p.stdout.on('data', (d) => {
      const raw = resto.length ? Buffer.concat([resto, d]) : d; let o = 0;
      for (; o + fr <= raw.length; o += fr) {
        let v = 0, bom = true;
        for (let k = 0; k < 12; k++) { const x = Math.floor((11 - k + 0.5) * bw), a = raw[o + y1 * W + x] > 128, b = raw[o + y2 * W + x] > 128; if (a === b) bom = false; if (a) v |= 1 << k; }
        n.push(bom ? v : -1);
      }
      resto = Buffer.from(raw.subarray(o));
    });
    p.on('error', erro); p.on('close', () => ok(n));
  });
}
// som: frequência (cruzamentos por zero) e nível do canal esquerdo
function tom(f) {
  const raw = execFileSync(FF, ['-v', 'error', '-i', f, '-vn', '-ac', '1', '-ar', '48000', '-f', 'f32le', 'pipe:1'], { maxBuffer: 1 << 30 });
  const s = new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.length / 4)); const a = s.subarray(48000, s.length - 48000);   // tira o começo e o fim
  let z = 0, q = 0; for (let i = 1; i < a.length; i++) { if ((a[i - 1] < 0) !== (a[i] < 0)) z++; q += a[i] * a[i]; }
  return { hz: z / 2 / (a.length / 48000), rms: Math.sqrt(q / a.length) };
}
function qpsReal(f) {
  const t = execFileSync(FP, ['-v', 'error', '-select_streams', 'v', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', f]).toString().trim().split('\n').map(Number).filter(x => !isNaN(x)).sort((a, b) => a - b);
  const m = t.filter(x => x > 2 && x < t[t.length - 1] - 1); return m.length > 1 ? (m.length - 1) / (m[m.length - 1] - m[0]) : 0;
}
function bitrateVideo(f) {
  const t = execFileSync(FP, ['-v', 'error', '-select_streams', 'v', '-show_entries', 'packet=size,pts_time', '-of', 'csv=p=0', f]).toString().trim().split('\n').map(l => l.split(',').map(Number));
  const meio = t.filter(([pt]) => pt > 3);   // o começo enche o buffer do codificador
  if (meio.length < 2) return 0; const dur = meio[meio.length - 1][0] - meio[0][0];
  return meio.reduce((s, [, b]) => s + b, 0) * 8 / dur / 1e6;
}

// ---- programa escondido ----
fs.mkdirSync(UD, { recursive: true }); fs.writeFileSync(path.join(UD, '.migrado-de-openlume'), '');
const app = spawn(path.join(PROJ, 'node_modules/electron/dist/electron.exe'), ['.', `--remote-debugging-port=${PORT}`, ...(process.env.ALGODAO ? ['--algodao'] : [])], { cwd: PROJ, env: { ...process.env, PROJ_USERDATA: UD, PROJ_ESCONDIDO: '1' }, stdio: 'ignore' });
const mataApp = () => { try { execFileSync('taskkill', ['/PID', String(app.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { } };
let ws, send, ev = [];
async function conecta() {
  let pg; for (let i = 0; i < 80 && !pg; i++) { await wait(500); try { pg = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz'); } catch { } }
  if (!pg) throw new Error('janela do OpenLuz não apareceu');
  ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } else if (d.method) ev.push(d); };
  send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
}
async function js(expr) {
  const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, L = window.__live, espera = (ms) => new Promise(r => setTimeout(r, ms)); ${expr} })()`, awaitPromise: true, returnByValue: true });
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
  return r.result.result.value;
}
// eventos de verdade (pointerdown/up) pelo CDP, como um clique de mouse
async function clica(sel, texto) {
  const r = await js(`const el = [...document.querySelectorAll(${JSON.stringify(sel)})].find(e => !${JSON.stringify(texto || '')} || e.textContent.includes(${JSON.stringify(texto || '')})); if (!el) return null; el.scrollIntoView({ block: 'center' }); const b = el.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2];`);
  if (!r) throw new Error('não achei ' + sel + ' ' + (texto || ''));
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r[0], y: r[1], button: 'left', clickCount: 1 });
  await wait(250);
}
async function digita(txt) { await send('Input.insertText', { text: txt }); await wait(100); }
// prepara a live e transmite SEGS segundos para o servidor de mentira
async function transmite(nome, opts, segs = 12) {
  const s = servidor(nome); await wait(600);
  await js(`Object.assign(L.o, ${JSON.stringify(opts)}); L.o.urls = { ...L.o.urls, [L.o.servico]: 'rtmp://127.0.0.1:${RTMP}/live' }; await L.start(); return L.fase;`);
  let fase = ''; for (let i = 0; i < 40 && fase !== 'no-ar'; i++) { await wait(250); fase = await js('return L.fase;'); }
  await wait(segs * 1000);
  const info = await js('return { fase: L.fase, info: L.info, saude: L.saude() };');
  const t0 = Date.now(); await js('L.stop(); return 1;');
  await Promise.race([s.fim, wait(6000)]); const fechou = Date.now() - t0; s.mata();
  return { ...s, entrou: fase === 'no-ar', info, fechou };
}

let codigo = 0;
try {
  await conecta(); await wait(6000);
  await js(`for (const b of document.querySelectorAll('.dlgOver button')) if (/Pular|Cancelar|Fechar/.test(b.textContent)) b.click(); return 1;`);
  check('abriu escondido (janela transparente)', true);
  const ok = await js(`try { return await P.putPath(0, 0, ${JSON.stringify(CLIPE)}, 'tom.mp4') ? (P.trigger(0, 0), 'ok') : [...document.querySelectorAll('.toast, #toast')].map(t => t.textContent).join(' | ') || 'falso'; } catch (e) { return 'erro ' + e.message; }`); check('clipe de prova no ar', ok === 'ok', ok);
  await wait(1500);
  check('item Transmitir no menu OUTPUT existe', await js(`return !!L && L.disponivel;`));
  // a chave guardada pelo mesmo caminho da janela (cifrada pelo Windows)
  await js(`await window.projDesktop.live.salvar({ servico: 'youtube', chave: ${JSON.stringify(CHAVE)} }); L.temChave.youtube = true; return 1;`);

  if (SO === 'raf') {
    console.log(await js(`let n = 0, t0 = performance.now(); await new Promise(r => { const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); }); return 'rAF ' + (n / 2).toFixed(1) + '/s, motor ' + P.loopQps() + ' qps, composição ' + P.state.settings.fps + ' qps';`));
  }
  if (!SO || SO === 'basico') {
    const r = await transmite('basico', { servico: 'youtube', destino: 'dois', fmt: 'deitado', oque: 'comp', res: 1080, fps: 30, banda: 6, som: 'clipes', venc: 'auto' }, 15);
    check('básico: entrou no ar', r.entrou, JSON.stringify(r.info.info));
    check('básico: Parar fecha o envio em ≤ 3 s', r.fechou <= 3500, r.fechou + ' ms');
    if (fs.existsSync(r.out)) {
      const p = probe(r.out), v = p.streams.find(s => s.codec_type === 'video'), a = p.streams.find(s => s.codec_type === 'audio');
      check('básico: H.264 1920×1080', v && v.codec_name === 'h264' && v.width === 1920 && v.height === 1080, v && `${v.codec_name} ${v.width}×${v.height} ${v.profile}`);
      check('básico: AAC 48 kHz estéreo', a && a.codec_name === 'aac' && +a.sample_rate === 48000 && a.channels === 2, a && `${a.codec_name} ${a.sample_rate} ${a.channels}`);
      const n = (await numeros(r.out, 1920, 1080)).filter(x => x >= 0), passos = n.slice(1).map((x, i) => x - n[i]);
      const um = passos.filter(d => d === 1).length, rep = passos.filter(d => d === 0).length, pulo = passos.filter(d => d > 1).length, volta = passos.filter(d => d < 0 && d > -500).length;
      check('básico: os quadros do clipe chegam em ordem (≥ 95% avançam 1)', n.length > 100 && um / passos.length >= 0.95, `${n.length} lidos, ${um} +1, ${rep} repetidos, ${pulo} pulos, ${volta} para trás`);
      const t = tom(r.out); check('básico: o tom de 440 Hz chega', Math.abs(t.hz - 440) < 6 && t.rms > 0.02, t.hz.toFixed(1) + ' Hz, nível ' + t.rms.toFixed(3));
      const qr = qpsReal(r.out); check('básico: 30 qps (contados)', Math.abs(qr - 30) < 1, qr.toFixed(2));
      const kf = execFileSync(FP, ['-v', 'error', '-select_streams', 'v', '-skip_frame', 'nokey', '-show_entries', 'frame=pts_time', '-of', 'csv=p=0', r.out]).toString().trim().split('\n').map(Number).filter(x => !isNaN(x));
      const passo = Math.max(...kf.slice(1).map((t, i) => t - kf[i]));
      check('básico: quadro-chave a cada ≤ 4 s (pedido dos serviços)', kf.length >= 3 && passo <= 4.05, kf.length + ' chaves, maior passo ' + passo.toFixed(2) + ' s');
      console.log('      banda medida no vídeo: ' + bitrateVideo(r.out).toFixed(2) + ' Mbps (pedido 6 − som)');
    } else check('básico: o servidor recebeu', false);
  }
  if (!SO || SO === 'formatos') {
    for (const [nome, o, W, H] of [['em-pe-1080', { fmt: 'empe', oque: 'meio', res: 1080, fps: 30, banda: 4 }, 1080, 1920], ['deitado-720-60', { fmt: 'deitado', oque: 'comp', res: 720, fps: 60, banda: 4.5 }, 1280, 720], ['projetor', { fmt: 'deitado', oque: 'tela', tela: '', res: 1080, fps: 30, banda: 6 }, 1920, 1080]]) {
      if (nome === 'projetor') { const id = await js('return String(P.state.screens[0].id);'); o.tela = id; }
      const r = await transmite(nome, { servico: 'youtube', destino: 'dois', som: 'clipes', venc: 'auto', ...o }, 8);
      if (!fs.existsSync(r.out)) { check(nome + ': o servidor recebeu', false, JSON.stringify(r.info)); continue; }
      const v = probe(r.out).streams.find(s => s.codec_type === 'video'), qr = qpsReal(r.out);
      { const mb = bitrateVideo(r.out), alvo = o.banda - 0.16;   // só o clipe de ruído enche a banda; o de prova é simples e gasta menos
        if (/ruido/.test(CLIPE)) check(`${nome}: banda ${mb.toFixed(2)} Mbps, pedido ${alvo.toFixed(2)} (±15 %)`, Math.abs(mb / alvo - 1) <= 0.15);
        else console.log(`      banda medida (${nome}): ${mb.toFixed(2)} Mbps (pedido ${alvo.toFixed(2)}; para conferir use CLIPE=ruido-1080p30)`); }
      check(`${nome}: ${W}×${H} a ${o.fps} qps (contados)`, v.width === W && v.height === H && Math.abs(qr - o.fps) < 1.5, `${v.width}×${v.height} ${qr.toFixed(2)} qps`);
    }
    // codificador de reserva (recodifica no ffmpeg pela placa NVIDIA)
    const r = await transmite('nvenc', { servico: 'youtube', destino: 'dois', fmt: 'deitado', oque: 'comp', res: 1080, fps: 30, banda: 6, som: 'clipes', venc: 'placa' }, 8);
    const v = fs.existsSync(r.out) && probe(r.out).streams.find(s => s.codec_type === 'video');
    check('recodificar na placa (NVENC): chega H.264 1080p', v && v.codec_name === 'h264' && v.height === 1080, v ? v.width + '×' + v.height : JSON.stringify(r.info));
    if (v && /ruido/.test(CLIPE)) { const mb = bitrateVideo(r.out); check(`NVENC: banda ${mb.toFixed(2)} Mbps, pedido 5.84 (±15 %)`, Math.abs(mb / 5.84 - 1) <= 0.15); }
    // sem som: entra silêncio no lugar
    const r2 = await transmite('sem-som', { servico: 'youtube', destino: 'dois', fmt: 'deitado', oque: 'comp', res: 720, fps: 30, banda: 3, som: 'sem', venc: 'auto' }, 6);
    const a2 = fs.existsSync(r2.out) && probe(r2.out).streams.find(s => s.codec_type === 'audio');
    check('sem som: vai uma faixa AAC muda (as redes pedem áudio)', a2 && a2.codec_name === 'aac' && tom(r2.out).rms < 0.001, a2 ? 'nível ' + tom(r2.out).rms.toFixed(4) : 'sem faixa');
  }
  if (!SO || SO === 'queda') {
    // a internet cai no meio: o servidor some; a live tenta de novo e volta quando ele reaparece
    const s1 = servidor('queda-1'); await wait(600);
    await js(`Object.assign(L.o, { servico: 'youtube', destino: 'dois', fmt: 'deitado', oque: 'comp', res: 720, fps: 30, banda: 3, som: 'clipes', venc: 'auto' }); L.o.urls.youtube = 'rtmp://127.0.0.1:${RTMP}/live'; await L.start(); return 1;`);
    await wait(6000); check('queda: no ar antes da queda', (await js('return L.fase;')) === 'no-ar');
    s1.mata(); await wait(2500);
    const f1 = await js('return L.fase;'); check('queda: percebeu e tenta voltar (etiqueta "voltando…")', f1 === 'voltando', f1 + ' · ' + (await js(`return document.getElementById('liveT').textContent;`)));
    const s2 = servidor('queda-2'); let f2 = ''; for (let i = 0; i < 80 && f2 !== 'no-ar'; i++) { await wait(500); f2 = await js('return L.fase;'); }
    check('queda: voltou ao ar sozinha', f2 === 'no-ar', f2); await wait(5000);
    await js('L.stop(); return 1;'); await Promise.race([s2.fim, wait(6000)]); s2.mata();
    const d = fs.existsSync(s2.out) ? +probe(s2.out).format.duration : 0; check('queda: a segunda ligação gravou imagem', d > 3, d.toFixed(1) + ' s');
    check('queda: parada, a etiqueta AO VIVO some', await js(`return document.getElementById('liveTag').hidden;`));
  }
  if (!SO || SO === 'chave') {
    const log = fs.existsSync(path.join(UD, 'openluz.log')) ? fs.readFileSync(path.join(UD, 'openluz.log'), 'utf8') : '';
    check('chave fora do registro (log)', !log.includes(CHAVE), log.includes('••••') ? 'aparece mascarada como ••••' : 'nenhuma live no registro ainda');
    const lj = fs.readFileSync(path.join(UD, 'live.json'), 'utf8'); check('chave cifrada em live.json', !lj.includes(CHAVE) && /"youtube":\s*"/.test(lj));
    const comp = await js(`return JSON.stringify(serializeAgora());`.replace('serializeAgora()', "(window.__serializa ? window.__serializa() : Object.values(localStorage).join(''))"));
    check('chave fora da composição', !String(comp).includes(CHAVE));
  }
  if (!SO || SO === 'janela') {
    // a janela com eventos de verdade: OUTPUT › Transmitir…, destino, serviço Instagram vira em pé, chave, Ao vivo e Parar
    await clica('#menubar .mb', 'OUTPUT'); await clica('.menu .mi', 'Transmitir');
    check('janela: abriu pelo menu', await js(`return !!document.querySelector('.liveDlg');`));
    await clica('.liveDlg .seg button', 'Só a live'); check('janela: destino "Só a live" marcado', await js(`return L.o.destino;`) === 'live');
    await js(`const s = [...document.querySelectorAll('.liveDlg select')][0]; s.value = 'instagram'; s.dispatchEvent(new Event('change')); return 1;`);
    check('janela: Instagram põe em pé 9:16', await js(`return L.o.fmt;`) === 'empe');
    await js(`const s = [...document.querySelectorAll('.liveDlg select')][0]; s.value = 'youtube'; s.dispatchEvent(new Event('change')); return 1;`);
    await clica('.liveDlg .seg button', 'Deitado'); await clica('.liveDlg .seg button', '720p'); await clica('.liveDlg .seg button', 'Live e projetores');
    await js(`L.o.urls.youtube = 'rtmp://127.0.0.1:${RTMP}/live'; return 1;`);
    await clica('.liveDlg .liveChave input'); await digita('outra-chave-ignorada');
    check('janela: a chave digitada fica escondida (campo de senha)', await js(`return document.querySelector('.liveDlg .liveChave input').type;`) === 'password');
    await js(`const i = document.querySelector('.liveDlg .liveChave input'); i.value = ''; i.dispatchEvent(new Event('input')); return 1;`);
    await clica('.liveDlg .liveChave input'); await digita(CHAVE); await js(`document.querySelector('.liveDlg .liveChave input').dispatchEvent(new Event('change')); return 1;`);
    const s = servidor('janela'); await wait(600);
    await clica('.liveDlg .liveBotao');
    let f = ''; for (let i = 0; i < 40 && f !== 'no-ar'; i++) { await wait(250); f = await js('return L.fase;'); }
    check('janela: "● Ao vivo" entra no ar', f === 'no-ar', f);
    await wait(3000);
    check('janela: AO VIVO na barra com o tempo', await js(`const t = document.getElementById('liveTag'); return !t.hidden && /\\d\\d:\\d\\d/.test(document.getElementById('liveT').textContent);`));
    check('janela: o ponto do AO VIVO não pisca', await js(`return getComputedStyle(document.querySelector('#liveTag i')).animationName === 'none' && getComputedStyle(document.getElementById('liveTag')).animationName === 'none';`));
    check('janela: saúde mostra a banda', /Mbps/.test(await js(`return document.querySelector('.liveDlg .liveSaude').textContent;`)));
    await clica('.liveDlg .liveBotao', 'Parar'); await Promise.race([s.fim, wait(6000)]); s.mata();
    check('janela: "Parar a live" para', await js('return L.fase;') === 'parado');
    await js(`for (const b of document.querySelectorAll('.dlgOver .dfoot button')) b.click(); return 1;`);
  }
  if (!SO || SO === 'carga') {
    // 4 camadas no ar + 2 saídas (escondidas) + live 1080p30 durante CARGA segundos: o motor não pode cair
    const segs = +(process.env.CARGA || 60);
    await js(`for (let i = 1; i < 4; i++) { if (!P.state.layers[i]) break; await P.putPath(i, 0, ${JSON.stringify(CLIPE)}, 'tom' + i + '.mp4'); P.trigger(i, 0); } return 1;`);
    // segunda tela pela Saída avançada e as duas saídas abertas (escondidas: janelas transparentes, fora de tela cheia)
    if ((await js('return P.state.screens.length;')) < 2) { await clica('#btnAO'); await wait(800); await clica('#aoAdd'); await clica('#aoAddMenu [data-add="screen"]'); await wait(400); await clica('#aoOk'); await wait(800); }
    if (!(await js('return P.state.screens.some(s => s.win && !s.win.closed);'))) await clica('#btnOut');
    await wait(3000);
    const nOut = await js('return P.state.screens.filter(s => s.win && !s.win.closed).length;'); check('carga: duas saídas abertas (escondidas)', nOut >= 2, nOut);
    const hzSaidas = () => js(`return await Promise.all(P.state.screens.filter(s => s.win && !s.win.closed).map(s => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) s.win.requestAnimationFrame(f); else r(Math.round(n / 2)); }; s.win.requestAnimationFrame(f); })));`);
    // base: o mesmo motor, mesmas saídas, sem a live (o motor já oscila perto de 30 sem nada a mais)
    const base0 = []; for (let t = 0; t < Math.min(60, segs); t += 5) { await wait(5000); base0.push(await js(`return P.loopQps();`)); }
    const hz0 = await hzSaidas(); console.log('      saídas sem live: ' + hz0.join(' / ') + ' quadros/s');
    const s = servidor('carga'); await wait(600);
    await js(`Object.assign(L.o, { servico: 'youtube', destino: 'dois', fmt: 'deitado', oque: 'comp', res: 1080, fps: 30, banda: 6, som: 'clipes', venc: 'auto' }); L.o.urls.youtube = 'rtmp://127.0.0.1:${RTMP}/live'; await L.start(); return 1;`);
    const qps = []; for (let t = 0; t < segs; t += 5) { await wait(5000); qps.push(await js(`return P.loopQps();`)); }
    const hz = await hzSaidas(); const info = await js('return { fase: L.fase, info: L.info };');
    await js('L.stop(); return 1;'); await Promise.race([s.fim, wait(6000)]); s.mata();
    // janelas escondidas com o monitor desligado andam a ~31 (o Windows segura): vale não cair em relação a sem live
    check(`carga ${segs} s: saídas no fim iguais a sem live (≥ 59 com o monitor ligado)`, hz.length >= 2 && Math.min(...hz) >= Math.min(59, Math.min(...hz0) - 1), hz.join(' / ') + ' (sem live ' + hz0.join(' / ') + ')');
    const q = qps.filter(x => x > 0), b0 = base0.filter(x => x > 0), med = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    console.log(`      motor sem live: média ${med(b0).toFixed(1)}, mín ${Math.min(...b0)}  (${b0.join(' ')})`);
    console.log(`      motor com live: média ${med(q).toFixed(1)}, mín ${Math.min(...q)}`);
    check(`carga ${segs} s: a live não derruba o motor (média até 1 qps abaixo de sem live, nunca < 25)`, q.length && med(q) >= med(b0) - 1 && Math.min(...q) >= 25, q.join(' '));
    check(`carga ${segs} s: ficou no ar até o fim, sem perder quadros no envio`, info.fase === 'no-ar' && !info.info.perdidos, JSON.stringify(info.info));
    if (fs.existsSync(s.out)) { const n = (await numeros(s.out, 1920, 1080)).filter(x => x >= 0), p = n.slice(1).map((x, i) => x - n[i]); console.log('      quadros na live: ' + n.length + ', +1: ' + p.filter(d => d === 1).length + ', repetidos: ' + p.filter(d => d === 0).length + ', pulos: ' + p.filter(d => d > 1).length); }
  }
} catch (e) { codigo = 1; console.log('PAROU', e.message); }
try { ws && ws.close(); } catch { }
mataApp(); await wait(1000);
try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { }
console.log(codigo ? '\nPAROU' : falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK'); process.exit(codigo || (falhas ? 1 : 0));
