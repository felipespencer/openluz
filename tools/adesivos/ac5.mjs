// 21-02, AC-5: o efeito Adesivos não pesa no show. Duas saídas abertas nos projetores, um clipe 1080p com rosto e mão em loop,
// 30 s sem o efeito, 2 min com Adesivos (Óculos nos olhos + Estrela na mão), e de novo sem: qps, maior intervalo entre quadros,
// exceções, memória e se o detector para. Mesmo preparo da maratona do 12-34. Uso: node tools/adesivos/ac5.mjs <vídeo 1080p>
// (a imagem vai para as saídas: só com o Felipe longe das telas)
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
const AQUI = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), PROJ = path.resolve(AQUI, '..', '..');
const VID = path.resolve(process.argv[2] || ''); if (!fs.existsSync(VID)) { console.log('uso: node tools/adesivos/ac5.mjs <vídeo>'); process.exit(2); }
const EXE = path.join(PROJ, 'node_modules/electron/dist/electron.exe'), UD = path.join(PROJ, 'tools/estresse/saida/userdata-ac5'), PORT = 9333, base = 'http://127.0.0.1:' + PORT;
const wait = (ms) => new Promise(r => setTimeout(r, ms)), exc = [];
const memoria = () => { try { const t = execFileSync('tasklist', ['/FI', 'IMAGENAME eq electron.exe', '/FO', 'CSV', '/NH']).toString('latin1'); let kb = 0; for (const l of t.split('\n')) { const m = l.match(/"([\d.,]+) K"\s*$/); if (m) kb += +m[1].replace(/[.,]/g, ''); } return Math.round(kb / 1024); } catch { return -1; } };
try { await fetch(base + '/json'); console.log('PAROU: porta 9333 ocupada'); process.exit(2); } catch { }
fs.rmSync(UD, { recursive: true, force: true }); fs.mkdirSync(UD, { recursive: true }); fs.writeFileSync(path.join(UD, '.migrado-de-openlume'), '');
const app = spawn(EXE, ['.', `--remote-debugging-port=${PORT}`], { cwd: PROJ, env: { ...process.env, PROJ_USERDATA: UD }, stdio: 'ignore' });
const mata = () => { try { execFileSync('taskkill', ['/PID', String(app.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { } };
let codigo = 0;
try {
  let pg; for (let i = 0; i < 80 && !pg; i++) { await wait(500); try { pg = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz'); } catch { } }
  if (!pg) throw new Error('janela do OpenLuz não apareceu');
  await wait(7000);
  const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') exc.push(String(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 200)); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable'); await send('Page.bringToFront'); await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, D = window.projDesktop; ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
  const click = async (expr) => { const r = await ev(`const e = (${expr}); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 };`); if (!r) throw new Error('não achei ' + expr); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); await wait(300); };
  for (let i = 0; i < 3 && await ev(`return document.querySelectorAll('.dlgOver').length;`) > 0; i++) { await click(`[...document.querySelectorAll('.dlgOver button')].find(b => /Pular|Cancelar|Fechar/.test(b.textContent)) || [...document.querySelectorAll('.dlgOver button')].pop()`); await wait(500); }
  const proj = (await ev(`return await D.displays();`)).filter(d => !d.primary); if (proj.length < 2) throw new Error('preciso dos dois projetores ligados');
  await click(`document.querySelector('#btnAO')`); await wait(800); await click(`document.querySelector('#aoAdd')`); await click(`document.querySelector('#aoAddMenu [data-add="screen"]')`); await wait(400); await click(`document.querySelector('#aoOk')`); await wait(800);
  for (let i = 0; i < 2; i++) { await ev(`const s = document.querySelectorAll('#scrList select.dev')[${i}]; s.value = ${JSON.stringify(proj[i].id)}; s.dispatchEvent(new Event('change')); return 1;`); await wait(700); }
  if (!await ev(`return S.screens.some(s => s.win && !s.win.closed);`)) await click(`document.querySelector('#btnOut')`);
  if (!await ev(`return await P.putPath(0, 0, ${JSON.stringify(VID)}, ${JSON.stringify(path.basename(VID))});`)) throw new Error('o vídeo não abriu');
  await ev(`P.trigger(0, 0); S.selLayer = 0; P.panels.tab = 'layer'; P.render(); window.__iv = []; let ant = 0; window.__tap = (eng, now) => { if (ant) window.__iv.push((now - ant) * 1000); ant = now; if (window.__iv.length > 20000) window.__iv.splice(0, 10000); }; return 1;`);
  const mede = (fase, t) => ev(`const iv = window.__iv.slice(); window.__iv = []; const m = await import('./adesivos.js'), f = S.layers[0].fx.find(f => f.id === 'adesivos'), inf = f && f._adInfo;
    return { fase: ${JSON.stringify(fase)}, s: ${t}, qps: P.loopQps(), max: Math.round(Math.max(0, ...iv)), lentos: iv.filter(x => x > 50).length, det: m.stats.n + ' pedidos/s ' + m.stats.ms.toFixed(1) + ' ms', achou: inf ? inf.rostos + ' rosto ' + inf.maos + ' mão' : '-', saidas: S.screens.filter(s => s.win && !s.win.closed).length, w: P.engine.W + '×' + P.engine.H };`);
  const linhas = [], roda = async (fase, seg) => { const t0 = Date.now(); while (Date.now() - t0 < seg * 1000) { await wait(10000); const r = await mede(fase, Math.round((Date.now() - t0) / 1000)); r.mem = memoria(); r.exc = exc.length; linhas.push(r); console.log(JSON.stringify(r)); } };
  await wait(3000); await roda('sem', 30);
  await ev(`const m = await import('./adesivos.js'), def = P.EFFECTS.find(e => e.id === 'adesivos'), params = {}; for (const q of def.params) params[q.key] = q.def;
    S.layers[0].fx.push({ id: 'adesivos', params, bypass: false, anim: {}, adesivos: [m.doExemplo(m.EXEMPLOS[0]), m.doExemplo(m.EXEMPLOS[4])] }); P.render(); return 1;`);
  await roda('com', 120);
  await ev(`S.layers[0].fx = []; P.render(); return 1;`); await wait(2000); await roda('sem de novo', 20);
  const com = linhas.filter(l => l.fase === 'com'), minq = Math.min(...com.map(l => l.qps)), depois = linhas.filter(l => l.fase === 'sem de novo');
  const ok = minq >= 29 && exc.length === 0 && com.every(l => l.saidas === 2) && depois.every(l => l.det.startsWith('0 pedidos'));
  console.log(`\nAC-5: qps mínimo com o efeito ${minq}, maior intervalo ${Math.max(...com.map(l => l.max))} ms, exceções ${exc.length}${exc.length ? ' (' + exc[0] + ')' : ''}, saídas ${com.map(l => l.saidas).join('/')} → ${ok ? 'APROVADO' : 'REPROVADO'}`);
  codigo = ok ? 0 : 1; ws.close();
} catch (e) { console.log('ERRO: ' + e.message); codigo = 1; }
mata(); await wait(1500); fs.rmSync(UD, { recursive: true, force: true }); process.exit(codigo);
