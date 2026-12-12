// Gera os adesivos de exemplo (app/adesivos/*.png) a partir dos desenhos da maquete aprovada (adesivos-camera-mockup.html),
// em 4× o tamanho, num Chrome sem janela. Uso: node tools/adesivos/gera-exemplos.mjs
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = fs.readFileSync(path.join(raiz, 'adesivos-camera-mockup.html'), 'utf8');
const lista = html.slice(html.indexOf('const EXEMPLOS = ['), html.indexOf('\n];', html.indexOf('const EXEMPLOS = [')) + 3);
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(f => fs.existsSync(f));
const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'adesivos-gera-')), PORTA = 9445;
const pr = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORTA, '--user-data-dir=' + ud, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
let pages = null; for (let i = 0; i < 50 && !pages; i++) { try { pages = await (await fetch(`http://127.0.0.1:${PORTA}/json`)).json(); } catch { await new Promise(r => setTimeout(r, 200)); } }
const ws = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
const r = await new Promise(res => { ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) res(d); }; ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { returnByValue: true, expression: `(() => {
  const K = 4;
  function desenha(w, h, f) { const c = document.createElement('canvas'); c.width = w * K; c.height = h * K; const g = c.getContext('2d'); g.scale(K, K); f(g, w, h); return c.toDataURL('image/png'); }
  ${lista}
  return EXEMPLOS.map(e => ({ nome: e.nome, preso: e.preso, tam: e.tam, dy: e.dy, url: e.url }));
})()` } })); });
const ex = r.result.result.value, dir = path.join(raiz, 'app', 'adesivos'); fs.mkdirSync(dir, { recursive: true });
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
const indice = [];
for (const e of ex) { const f = slug(e.nome) + '.png'; fs.writeFileSync(path.join(dir, f), Buffer.from(e.url.split(',')[1], 'base64')); indice.push({ nome: e.nome, arq: f, preso: e.preso, tam: e.tam, dy: e.dy }); console.log(f, fs.statSync(path.join(dir, f)).size, 'bytes'); }
console.log('lista para app/adesivos.js (EXEMPLOS):', JSON.stringify(indice));   // o app:// não serve .json: a lista vai no código
pr.kill(); setTimeout(() => { try { fs.rmSync(ud, { recursive: true, force: true }); } catch { } process.exit(0); }, 600);
