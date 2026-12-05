// 12-34: maratona — horas seguidas com as duas saídas abertas, quatro camadas pesadas (4K h264, 4K HEVC, intra, 1080p com som)
// e troca de clipe a cada 20 s em todas as camadas. A cada 5 min: qps do motor, maior intervalo entre quadros, número estampado
// andando, som vivo no master, memória, exceções e saídas abertas. Uso: [HORAS=3] node tools/estresse/maratona.mjs
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
const AQUI = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const PROJ = path.resolve(AQUI, '..', '..'), CLIPES = path.join(AQUI, 'clipes'), SAI = path.join(AQUI, 'saida'); fs.mkdirSync(SAI, { recursive: true });
const HORAS = +(process.env.HORAS || 3), INST = process.env.EXE || '';
const EXE = INST || path.join(PROJ, 'node_modules/electron/dist/electron.exe'), IMG = path.basename(EXE);
const UD = path.join(SAI, 'userdata-maratona'), PORT = 9333, base = 'http://127.0.0.1:' + PORT;
const STAMP = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-'), LOG = path.join(SAI, `maratona-${STAMP}.txt`);
const arq = (n) => ['.mp4', '', '.mov', '.webm'].map(e => path.join(CLIPES, n + e)).find(f => fs.existsSync(f) && fs.statSync(f).isFile());
const GRADE = [['sinc-h264-1080p30', 'tom-h264-1080p30'], ['pesado-h264-4k30', 'pesado-hevc-4k60'], ['pesado-hevc-4k30', 'pesado-h264-1080p60'], ['pesado-intra-1080p30.proj', 'h264-gop1s-1080p30']];
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const paginas = async () => (await (await fetch(base + '/json')).json()).filter(p => p.type === 'page');
const exc = [];
async function liga(pg) { const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') exc.push(String(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 300)); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); }); return { ws, send }; }
const diz = (s) => { console.log(s); fs.appendFileSync(LOG, s + '\n'); };
const memoria = () => { try { const t = execFileSync('tasklist', ['/FI', 'IMAGENAME eq ' + IMG, '/FO', 'CSV', '/NH']).toString('latin1'); let kb = 0; for (const l of t.split('\n')) { const m = l.match(/"([\d.,]+) K"\s*$/); if (m) kb += +m[1].replace(/[.,]/g, ''); } return Math.round(kb / 1024); } catch { return -1; } };

try { await fetch(base + '/json'); console.log('PAROU: porta 9333 ocupada'); process.exit(2); } catch { }
fs.rmSync(UD, { recursive: true, force: true }); fs.mkdirSync(UD, { recursive: true }); fs.writeFileSync(path.join(UD, '.migrado-de-openlume'), '');
const app = spawn(EXE, INST ? [`--remote-debugging-port=${PORT}`] : ['.', `--remote-debugging-port=${PORT}`], { cwd: INST ? path.dirname(EXE) : PROJ, env: { ...process.env, PROJ_USERDATA: UD }, stdio: 'ignore' });
const mata = () => { try { execFileSync('taskkill', ['/PID', String(app.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { } };
let codigo = 0;
try {
  let pg; for (let i = 0; i < 80 && !pg; i++) { await wait(500); try { pg = (await paginas()).find(p => p.title === 'OpenLuz'); } catch { } }
  if (!pg) throw new Error('janela do OpenLuz não apareceu');
  await wait(7000);
  const { ws, send } = await liga(pg); await send('Runtime.enable'); await send('Page.bringToFront'); await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, C = P.C, D = window.projDesktop; ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
  const click = async (expr) => { const r = await ev(`const e = (${expr}); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 };`); if (!r) throw new Error('não achei ' + expr); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); await wait(300); };
  for (let i = 0; i < 3 && await ev(`return document.querySelectorAll('.dlgOver').length;`) > 0; i++) { await click(`[...document.querySelectorAll('.dlgOver button')].find(b => /Pular|Cancelar|Fechar/.test(b.textContent)) || [...document.querySelectorAll('.dlgOver button')].pop()`); await wait(500); }
  const info = await ev(`return await D.info();`);
  const mon = await ev(`return await D.displays();`), proj = mon.filter(d => !d.primary); if (proj.length < 2) throw new Error('preciso dos dois projetores ligados');
  await click(`document.querySelector('#btnAO')`); await wait(800); await click(`document.querySelector('#aoAdd')`); await click(`document.querySelector('#aoAddMenu [data-add="screen"]')`); await wait(400); await click(`document.querySelector('#aoOk')`); await wait(800);
  for (let i = 0; i < 2; i++) { await ev(`const s = document.querySelectorAll('#scrList select.dev')[${i}]; s.value = ${JSON.stringify(proj[i].id)}; s.dispatchEvent(new Event('change')); return 1;`); await wait(700); }
  if (!await ev(`return S.screens.some(s => s.win && !s.win.closed);`)) await click(`document.querySelector('#btnOut')`);
  while (await ev(`return S.layers.length;`) < GRADE.length) { await ev(`document.querySelector('button[title^="Nova camada"]').click(); return 1;`); await wait(200); }
  for (let l = 0; l < GRADE.length; l++) for (let c = 0; c < 2; c++) { const p = arq(GRADE[l][c]); if (!p) throw new Error('falta ' + GRADE[l][c]); if (!await ev(`return await P.putPath(${l}, ${c}, ${JSON.stringify(p)}, ${JSON.stringify(path.basename(p))});`)) throw new Error('não abriu ' + p); }
  for (let l = GRADE.length - 1; l >= 0; l--) await ev(`P.trigger(${l}, 0); S.layers[${l}].opacity = ${l === 0 ? 1 : 0.5}; return 1;`);
  // leitor do número da camada de cima (só valida que a imagem anda) e intervalos entre quadros; som: RMS do master
  await ev(`window.__iv = []; let ant = 0, nq = 0; const BITS = 12; let row = null; window.__lido = [];
    window.__tap = (eng, now) => { if (ant) window.__iv.push((now - ant) * 1000); ant = now; if (window.__iv.length > 20000) window.__iv.splice(0, 10000);
      if (++nq % 10) return;   // a leitura (síncrona) só a cada 10 quadros: o intervalo entre quadros é medido em todos
      const gl = eng.gl, W = eng.W, H = eng.H; if (!row) row = new Uint8Array(W * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, H - 1 - Math.floor(H / 36), W, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
      let n = 0; for (let k = 0; k < BITS; k++) { const i = Math.floor((BITS - 1 - k + 0.5) * W / BITS) * 4; if (row[i] + row[i + 1] + row[i + 2] > 384) n |= 1 << k; } window.__lido.push(n); if (window.__lido.length > 4000) window.__lido.splice(0, 2000); };
    const A = P.audio; window.__an = A.analyser; return 1;`);
  diz(`# Maratona (12-34), ${STAMP}: versão ${info.version}${info.packaged ? ' instalada' : ' dev'}; ${HORAS} h; duas saídas; camadas: ${GRADE.map(g => g.join(' / ')).join(' | ')}`);
  diz('| hora | min | qps motor | maior intervalo (ms) | quadros > 50 ms | imagem andando | som (RMS) | memória MB | saídas | exceções |'); diz('|---|---|---|---|---|---|---|---|---|---|');
  const t0 = Date.now(); let col = 0, proxTroca = Date.now() + 20000, proxLog = Date.now() + 5000, mem30 = null; const memIni = memoria();
  while (Date.now() - t0 < HORAS * 3600e3) {
    if (Date.now() >= proxTroca) { col ^= 1; for (let l = 0; l < GRADE.length; l++) await ev(`P.trigger(${l}, ${col}); return 1;`); proxTroca += 20000; }
    if (Date.now() >= proxLog) {
      const r = await ev(`const iv = window.__iv.slice(-9000), li = window.__lido.slice(-30); window.__iv = []; const an = window.__an; let rms = -1; if (an) { const b = new Float32Array(an.fftSize); an.getFloatTimeDomainData(b); rms = Math.sqrt(b.reduce((s, v) => s + v * v, 0) / b.length); }
        const mudou = new Set(li).size; return { qps: P.loopQps(), max: Math.round(Math.max(0, ...iv)), lentos: iv.filter(x => x > 50).length, mudou, rms: Math.round(rms * 1000) / 1000, saidas: S.screens.filter(s => s.win && !s.win.closed).length };`);
      const m = memoria(), min = Math.round((Date.now() - t0) / 60000); if (min >= 30 && mem30 == null) mem30 = m;
      diz(`| ${new Date().toTimeString().slice(0, 5)} | ${min} | ${r.qps} | ${r.max} | ${r.lentos} | ${r.mudou > 10 ? 'sim' : 'NÃO (' + r.mudou + ')'} | ${r.rms} | ${m} | ${r.saidas} | ${exc.length} |`);
      proxLog += 5 * 60e3;
    }
    await wait(1000);
  }
  const mF = memoria(); diz(`\nmemória: começo ${memIni} MB, aos 30 min ${mem30} MB, fim ${mF} MB (${mem30 ? Math.round((mF / mem30 - 1) * 100) + '% depois da primeira meia hora' : ''}); exceções ${exc.length}${exc.length ? ': ' + [...new Set(exc)].slice(0, 5).join(' || ') : ''}`);
  if (await ev(`return S.screens.some(s => s.win && !s.win.closed);`)) await click(`document.querySelector('#btnOut')`);
  ws.close();
} catch (e) { codigo = 1; diz('PAROU: ' + String(e.stack || e.message).slice(0, 800)); }
mata(); await wait(1500); process.exit(codigo);
