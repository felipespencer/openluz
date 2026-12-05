// 12-34: sonda avulsa — abre o dev isolado (sem saídas), põe um clipe de prova na casa 1 e roda uma expressão de diagnóstico.
// Uso: node tools/estresse/sonda.mjs <clipe> <arquivo .js com o corpo async (recebe P, S, C, k = o clipe, espera(ms))>
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
const AQUI = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const PROJ = path.resolve(AQUI, '..', '..'), CLIPES = path.join(AQUI, 'clipes'), UD = path.join(AQUI, 'saida', 'userdata-sonda');
const [nome, corpo] = process.argv.slice(2); const PORT = 9333, base = 'http://127.0.0.1:' + PORT;
const arq = ['.mp4', '', '.mov', '.webm'].map(e => path.join(CLIPES, nome + e)).find(f => fs.existsSync(f) && fs.statSync(f).isFile());
if (!arq) { console.log('falta o clipe', nome); process.exit(2); }
const wait = (ms) => new Promise(r => setTimeout(r, ms));
try { await fetch(base + '/json'); console.log('porta 9333 ocupada'); process.exit(2); } catch { }
fs.rmSync(UD, { recursive: true, force: true }); fs.mkdirSync(UD, { recursive: true }); fs.writeFileSync(path.join(UD, '.migrado-de-openlume'), '');
const app = spawn(path.join(PROJ, 'node_modules/electron/dist/electron.exe'), ['.', `--remote-debugging-port=${PORT}`], { cwd: PROJ, env: { ...process.env, PROJ_USERDATA: UD }, stdio: 'ignore' });
let codigo = 0;
try {
  let pg; for (let i = 0; i < 80 && !pg; i++) { await wait(500); try { pg = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz'); } catch { } }
  if (!pg) throw new Error('sem janela'); await wait(7000);
  const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Page.bringToFront'); await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, C = P.C, espera = (ms) => new Promise(r => setTimeout(r, ms));
    for (const b of document.querySelectorAll('.dlgOver button')) if (/Pular|Cancelar|Fechar/.test(b.textContent)) b.click();
    if (!await P.putPath(0, 0, ${JSON.stringify(arq)}, ${JSON.stringify(path.basename(arq))})) return 'não abriu'; const k = S.layers[0].clips[0];
    ${fs.readFileSync(corpo, 'utf8')} })()`, awaitPromise: true, returnByValue: true });
  console.log(r.result.exceptionDetails ? 'ERRO ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text) : JSON.stringify(r.result.result.value, null, 1));
  ws.close();
} catch (e) { codigo = 1; console.log('PAROU', e.message); }
try { execFileSync('taskkill', ['/PID', String(app.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { }
await wait(1000); process.exit(codigo);
