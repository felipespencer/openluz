// Plano 18-01 (Algodão-doce): quanto cada parte do OpenLuz gasta com os 2 projetores ligados.
// NÃO mexe no programa: copia app/ e os .js da raiz para uma pasta à parte (D:\algodao-medir) e, em cada situação,
// troca na CÓPIA os módulos de uma parte por um módulo vazio que exporta os mesmos nomes (Proxy que aceita tudo).
// Uso: [SIT=vazio,normal,sem-ia,...] [MED=30] node tools/algodao-medir.mjs
// Saída: tools/algodao-medir-resultado.json e uma linha por situação no terminal.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
const PROJ = 'C:/Users/felip/OneDrive/Documentos/projecionista-pc';
const COPIA = 'D:/algodao-medir/openluz', VAZIO = 'D:/algodao-medir/vazio', UD = 'D:/algodao-medir/userdata';
const EXE = path.join(PROJ, 'node_modules/electron/dist/electron.exe');
const PORT = 9333, base = 'http://127.0.0.1:' + PORT, MED = +(process.env.MED || 30);
const VID = ['C:/Users/felip/Videos/OpenLuz exemplos/vida.mp4', 'C:/Users/felip/Videos/OpenLuz exemplos/fractal.mp4'];
const wait = (ms) => new Promise(r => setTimeout(r, ms));

// partes que podem sair no Algodão-doce: módulos de app/ trocados por vazio, e se o <script> do onnxruntime sai do index.html
const PARTES = {
  'sem-ia': { mods: ['segment.js', 'face.js'], semOrt: true },
  'so-sem-ort': { mods: [], semOrt: true },                 // só o <script> do onnxruntime sai
  'so-sem-recorte-rosto': { mods: ['segment.js', 'face.js'] },   // só os módulos saem, o onnxruntime fica
  'sem-laser': { mods: ['laser.js', 'laser-model.js'] },
  'sem-automape': { mods: ['automape.js'] },
  'sem-conector': { mods: ['mcp.js'] },
  'sem-editor-texto': { mods: ['text-editor.js'] },
  'sem-webcam': { mods: ['webcam.js'] },
  'sem-apc40': { mods: ['apc40.js'] },
};
PARTES['algodao'] = { mods: [...new Set(Object.values(PARTES).flatMap(p => p.mods))], semOrt: true };   // tudo junto
// pedidos de 2026-12-03: o editor de texto fica; câmera fica (com e sem Seguir rosto, que usa o YuNet num processo nativo)
const semTexto = PARTES.algodao.mods.filter(m => m !== 'text-editor.js');
PARTES['algodao-texto'] = { mods: semTexto, semOrt: true };
PARTES['algodao-cam'] = { mods: semTexto, semOrt: true, cam: true };
PARTES['algodao-cam-rosto'] = { mods: semTexto.filter(m => m !== 'face.js'), semOrt: true, cam: true, rosto: true };
// 18-02: o programa de verdade, sem trocar módulo nenhum: normal (o recorte não sobe mais na abertura) e o modo --algodao
PARTES['real-normal'] = { mods: [] };
PARTES['real-algodao'] = { mods: [], args: ['--algodao'] };
PARTES['real-algodao-cam'] = { mods: [], args: ['--algodao'], cam: true };
const ORDEM = ['vazio', 'normal', ...Object.keys(PARTES)];
const SIT = (process.env.SIT || ORDEM.join(',')).split(',');

// ---- cópia do programa (uma vez) e módulo vazio com os mesmos nomes exportados
function copiar() {
  fs.rmSync(COPIA, { recursive: true, force: true }); fs.mkdirSync(COPIA, { recursive: true });
  for (const f of fs.readdirSync(PROJ)) if (/\.(js|json)$/.test(f) && f !== 'package-lock.json') fs.copyFileSync(path.join(PROJ, f), path.join(COPIA, f));
  fs.cpSync(path.join(PROJ, 'app'), path.join(COPIA, 'app'), { recursive: true });
  fs.cpSync(path.join(PROJ, 'build'), path.join(COPIA, 'build'), { recursive: true });
  execFileSync('cmd', ['/c', 'mklink', '/J', path.join(COPIA, 'node_modules').replace(/\//g, '\\'), path.join(PROJ, 'node_modules').replace(/\//g, '\\')], { stdio: 'ignore' });
  fs.mkdirSync(path.join(COPIA, 'tools'), { recursive: true });
  execFileSync('cmd', ['/c', 'mklink', '/J', path.join(COPIA, 'tools/ffmpeg').replace(/\//g, '\\'), path.join(PROJ, 'tools/ffmpeg').replace(/\//g, '\\')], { stdio: 'ignore' });
}
function nomesExportados(src) {
  const n = new Set(); let def = false;
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([\w$]+)/g)) n.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) for (const part of m[1].split(',')) { const p = part.trim().split(/\s+as\s+/); const nome = (p[1] || p[0]).trim(); if (nome === 'default') def = true; else if (nome) n.add(nome); }
  if (/export\s+default/.test(src)) def = true;
  return { n: [...n], def };
}
const VAZIO_SRC = (e) => `// módulo trocado por vazio (medição do Algodão-doce)\nconst v = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? (() => 0) : k === 'then' ? undefined : k === Symbol.iterator ? function* () {} : v, apply: () => v, construct: () => v, has: () => false, ownKeys: () => [], getOwnPropertyDescriptor: () => undefined });\n` +
  e.n.map(x => `export const ${x} = v;`).join('\n') + (e.def ? '\nexport default v;' : '') + '\n';
function prepara(sit) {
  // volta a cópia ao original e troca só as partes desta situação
  for (const f of fs.readdirSync(path.join(PROJ, 'app'))) if (f.endsWith('.js')) fs.copyFileSync(path.join(PROJ, 'app', f), path.join(COPIA, 'app', f));
  for (const f of fs.readdirSync(PROJ)) if (/\.js$/.test(f)) fs.copyFileSync(path.join(PROJ, f), path.join(COPIA, f));   // main.js e os da raiz também (18-02)
  fs.copyFileSync(path.join(PROJ, 'app/style.css'), path.join(COPIA, 'app/style.css'));
  fs.copyFileSync(path.join(PROJ, 'app/index.html'), path.join(COPIA, 'app/index.html'));
  const p = PARTES[sit]; if (!p) return;
  for (const m of p.mods) fs.writeFileSync(path.join(COPIA, 'app', m), VAZIO_SRC(nomesExportados(fs.readFileSync(path.join(PROJ, 'app', m), 'utf8'))));
  if (p.semOrt) { const f = path.join(COPIA, 'app/index.html'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/<script[^>]*ort\.webgpu\.min\.js[^>]*><\/script>/, '')); }
}
// ---- Electron vazio: 1 janela de controle + 2 janelas pretas em tela cheia nos projetores, cada uma desenhando WebGL2
function prepVazio() {
  fs.mkdirSync(VAZIO, { recursive: true });
  fs.writeFileSync(path.join(VAZIO, 'package.json'), JSON.stringify({ name: 'algodao-vazio', main: 'main.js' }));
  fs.writeFileSync(path.join(VAZIO, 'pagina.html'), `<!doctype html><title>OpenLuz</title><body style="margin:0;background:#000"><canvas id=c style="width:100vw;height:100vh"></canvas><script>const c=document.getElementById('c');c.width=innerWidth;c.height=innerHeight;const g=c.getContext('webgl2');let n=0;window.frames_=()=>n;(function f(){n++;g.clearColor((n%60)/60,0,0,1);g.clear(g.COLOR_BUFFER_BIT);requestAnimationFrame(f)})()</script>`);
  fs.writeFileSync(path.join(VAZIO, 'main.js'), `const { app, BrowserWindow, screen } = require('electron'); const path = require('path');
app.whenReady().then(() => { const w = new BrowserWindow({ width: 1280, height: 800, title: 'OpenLuz' }); w.loadFile(path.join(__dirname, 'pagina.html'));
  for (const d of screen.getAllDisplays().filter(d => d.id !== screen.getPrimaryDisplay().id).slice(0, 2)) { const o = new BrowserWindow({ x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height, frame: false, fullscreen: true, backgroundColor: '#000' }); o.loadFile(path.join(__dirname, 'pagina.html')); } });`);
}

const paginas = async () => (await (await fetch(base + '/json')).json()).filter(p => p.type === 'page');
async function liga(pg) { const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map(); const exc = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') exc.push(String(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).split('\n')[0].slice(0, 160)); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  return { ws, send, exc }; }
// memória (conjunto de trabalho privado) e tempo de processador de todos os electron.exe
const procs = () => { const t = execFileSync('powershell', ['-NoProfile', '-c', "Get-Process electron -ErrorAction SilentlyContinue | % { '{0} {1} {2}' -f $_.Id, $_.PrivateMemorySize64, $_.TotalProcessorTime.TotalMilliseconds }"]).toString();
  return t.trim().split(/\r?\n/).filter(Boolean).map(l => { const [id, mem, cpu] = l.trim().split(' '); return { id: +id, mem: +mem, cpu: +String(cpu).replace(',', '.') }; }); };
const ws_mb = () => { try { const t = execFileSync('tasklist', ['/FI', 'IMAGENAME eq electron.exe', '/FO', 'CSV', '/NH']).toString('latin1'); let kb = 0, n = 0; for (const l of t.split('\n')) { const m = l.match(/"([\d.]+) K"\s*$/); if (m) { kb += +m[1].replace(/\./g, ''); n++; } } return { mb: Math.round(kb / 1024), n }; } catch { return { mb: -1, n: 0 }; } };
const rafExpr = (s) => `new Promise(r => { let n = 0, pior = 0, ant = performance.now(); const t0 = ant; const f = (t) => { n++; pior = Math.max(pior, t - ant); ant = t; t - t0 < ${s * 1000} ? requestAnimationFrame(f) : r(JSON.stringify({ qps: Math.round(n / ((t - t0) / 1000) * 10) / 10, pior: Math.round(pior) })); }; requestAnimationFrame(f); })`;

async function roda(sit) {
  try { await fetch(base + '/json'); throw new Error('porta 9333 ocupada'); } catch (e) { if (/ocupada/.test(e.message)) throw e; }
  const r = { sit };
  const dir = sit === 'vazio' ? VAZIO : COPIA; if (sit !== 'vazio') prepara(sit);
  fs.rmSync(UD, { recursive: true, force: true }); fs.mkdirSync(UD, { recursive: true }); fs.writeFileSync(path.join(UD, '.migrado-de-openlume'), '');
  const t0 = Date.now();
  const app = spawn(EXE, [dir, `--remote-debugging-port=${PORT}`, ...((PARTES[sit] || {}).args || [])], { cwd: dir, env: { ...process.env, PROJ_USERDATA: UD }, stdio: 'ignore' });
  const mata = () => { try { execFileSync('taskkill', ['/PID', String(app.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { } };
  try {
    let pg; for (let i = 0; i < 120 && !pg; i++) { await wait(250); try { pg = (await paginas()).find(p => p.title === 'OpenLuz'); } catch { } }
    if (!pg) throw new Error('janela não apareceu');
    const c = await liga(pg); await c.send('Runtime.enable');
    const ev = async (expr) => { const x = await c.send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P && P.state, D = window.projDesktop; ${expr} })()`, awaitPromise: true, returnByValue: true }); if (x.result.exceptionDetails) throw new Error(x.result.exceptionDetails.exception?.description || x.result.exceptionDetails.text); return x.result.result.value; };
    if (sit !== 'vazio') { for (let i = 0; i < 80; i++) { if (await ev(`return !!(window.projecionista && window.projecionista.state && document.querySelector('.cell'));`).catch(() => false)) break; await wait(250); } }
    r.abrir_ms = Date.now() - t0;
    await wait(6000);
    r.ocioso = ws_mb();
    if (sit !== 'vazio') {
      // fecha diálogos de boas-vindas, se houver
      await ev(`document.querySelectorAll('.dlgOver').forEach(d => { const b = [...d.querySelectorAll('button')].find(b => /Pular|Cancelar|Fechar/.test(b.textContent)) || [...d.querySelectorAll('button')].pop(); b && b.click(); }); return 1;`).catch(() => 0);
      const mon = await ev(`return await D.displays();`), proj = mon.filter(d => !d.primary);
      if (proj.length < 2) throw new Error('preciso de dois projetores ligados');
      // segunda tela pela estrutura do programa: o caminho do mouse real já foi provado no 12-19; aqui só importa o custo
      await ev(`document.querySelector('#btnAO').click(); return 1;`); await wait(800);
      await ev(`document.querySelector('#aoAdd').click(); await new Promise(r => setTimeout(r, 300)); document.querySelector('#aoAddMenu [data-add="screen"]').click(); await new Promise(r => setTimeout(r, 300)); document.querySelector('#aoOk').click(); return 1;`); await wait(800);
      const nT = await ev(`return S.screens.length;`);
      for (let i = 0; i < nT && i < 2; i++) { await ev(`const s = document.querySelectorAll('#scrList select.dev')[${i}]; s.value = ${JSON.stringify(proj[i].id)}; s.dispatchEvent(new Event('change')); return 1;`); await wait(700); }
      for (let i = 0; i < 2; i++) await ev(`return await P.putPath(${i}, 0, ${JSON.stringify(VID[i])}, ${JSON.stringify(path.basename(VID[i]))});`);
      await ev(`P.trigger(0, 0); P.trigger(1, 0); const sel = [...document.querySelectorAll('select.blend')][0]; const o = sel && [...sel.options].find(o => /^add50$/i.test(o.value)); if (o) { sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); } const def = P.EFFECTS.find(e => e.name === 'Blur'); if (def) { const params = {}; for (const q of def.params) params[q.key] = q.def; S.layers[1].clips[0].fx.push({ id: def.id, params, bypass: false, anim: {} }); P.render(); } return 1;`);
      const pp = PARTES[sit] || {};
      if (pp.cam) { r.camera = await ev(`const ds = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); if (!ds.length) return 'nenhuma'; await P.putCamera(2, 0, { id: ds[0].deviceId, label: ds[0].label }); P.trigger(2, 0); await new Promise(r => setTimeout(r, 1500)); const c = S.layers[2].clips[0]; ${pp.rosto ? "c.face.on = true;" : ''} return (c && c.kind) + ' ' + ds[0].label + (c && c.stream ? ' (stream ok)' : ' (sem stream)');`);
        if (/nenhuma|sem stream/.test(r.camera)) throw new Error('câmera: ' + r.camera); }
      if (!await ev(`return S.screens.some(s => s.win && !s.win.closed);`)) await ev(`document.querySelector('#btnOut').click(); return 1;`);
      await wait(5000);
    } else await wait(3000);
    const outs = []; for (const p of (await paginas()).filter(p => p.url.includes('output.html') || (sit === 'vazio' && p.id !== pg.id))) { const o = await liga(p); await o.send('Runtime.enable'); outs.push(o); }
    r.saidas = outs.length;
    const p0 = procs(), f0 = sit === 'vazio' ? 0 : await ev(`return P.frames();`), tm = Date.now();
    const ps = outs.map(o => o.send('Runtime.evaluate', { expression: rafExpr(MED), awaitPromise: true, returnByValue: true }));
    const pc = c.send('Runtime.evaluate', { expression: rafExpr(MED), awaitPromise: true, returnByValue: true });
    const rs = (await Promise.all(ps)).map(x => JSON.parse(x.result.result.value)), rc = JSON.parse((await pc).result.result.value);
    const dt = (Date.now() - tm) / 1000;
    r.motor_qps = sit === 'vazio' ? null : Math.round((await ev(`return P.frames();`) - f0) / dt * 10) / 10;
    r.controle = rc; r.saidas_qps = rs;
    const p1 = procs(); const cpu = p1.reduce((a, q) => a + q.cpu, 0) - p0.reduce((a, q) => a + q.cpu, 0);
    r.cpu_pct_1nucleo = Math.round(cpu / (dt * 1000) * 1000) / 10;   // 100 = um núcleo inteiro
    r.privada_mb = Math.round(p1.reduce((a, q) => a + q.mem, 0) / 1048576); r.trabalho = ws_mb();
    const h = await c.send('Runtime.getHeapUsage'); r.heap_js_mb = Math.round(h.result.usedSize / 1048576);
    if (sit !== 'vazio') r.no_ar = await ev(`return S.layers.slice(0, 3).map(L => L.on).join(',') + ' telas ' + S.screens.map(s => s.device ? 'proj' : '-').join(',');`);
    r.excecoes = [...new Set(c.exc)].slice(0, 5);
    for (const o of outs) o.ws.close(); c.ws.close();
  } catch (e) { r.erro = String(e.message).slice(0, 300); }
  finally { mata(); await wait(2500); }
  return r;
}

if (!fs.existsSync(COPIA) || process.env.RECOPIAR) copiar();
prepVazio();
const saida = path.join(PROJ, 'tools/algodao-medir-resultado.json');
const todos = fs.existsSync(saida) ? JSON.parse(fs.readFileSync(saida, 'utf8')) : {};
for (const s of SIT) { const r = await roda(s); todos[s] = { ...r, em: new Date().toISOString() }; fs.writeFileSync(saida, JSON.stringify(todos, null, 1));
  console.log(s.padEnd(18), r.erro ? 'ERRO ' + r.erro : `abrir ${r.abrir_ms} ms | ocioso ${r.ocioso.mb} MB | medida ${r.trabalho.mb} MB (${r.trabalho.n} proc, privada ${r.privada_mb}) | heap JS ${r.heap_js_mb} | cpu ${r.cpu_pct_1nucleo}% | motor ${r.motor_qps} | saídas ${r.saidas_qps.map(q => q.qps + '/' + q.pior + 'ms').join(' ')} | exc ${r.excecoes.length}`); }
