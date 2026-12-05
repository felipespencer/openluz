// Ampliar a Composição e a Prévia (plano 20-01), com cliques e teclas de verdade (CDP Input).
// Uso: node tools/ampliar-check.mjs   (pasta de dados à parte; fecha tudo no fim)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PORTA = 9337;
const UD = path.join(os.tmpdir(), 'openluz-ampliar-check'), EXE = path.join(ROOT, 'node_modules/electron/dist/electron.exe');
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let ok = 0, ruim = 0; const confere = (nome, passou, obs = '') => { passou ? ok++ : ruim++; console.log((passou ? 'OK    ' : 'FALHA ') + nome + (obs !== '' ? '  [' + String(obs).slice(0, 220) + ']' : '')); };
const espera = async (cond, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await cond()) return true; } catch { } await wait(300); } return false; };
// fecha toda cópia aberta por esta bateria (pela porta na linha de comando, inclusive a que o "Reabrir" abre sozinho)
const mata = () => { try { execSync(`powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"Name='electron.exe'\\" | Where-Object { $_.CommandLine -like '*remote-debugging-port=${PORTA}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"`, { stdio: 'ignore' }); } catch { } };

let ws = null, id = 0; const fila = new Map();
const abre = async (args) => {
  spawn(EXE, ['.', `--remote-debugging-port=${PORTA}`, ...args], { cwd: ROOT, env: { ...process.env, PROJ_USERDATA: UD }, detached: true, stdio: 'ignore' }).unref();
  await liga();
};
const liga = async () => {
  let pg = null;
  await espera(async () => { pg = (await (await fetch(`http://127.0.0.1:${PORTA}/json`)).json()).find(p => p.type === 'page' && p.title === 'OpenLuz'); return !!pg; }, 40000);
  if (!pg) throw new Error('a janela não abriu');
  ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && fila.has(d.id)) { fila.get(d.id)(d); fila.delete(d.id); } };
  await espera(() => ev(`return !!(window.projecionista && window.projecionista.state && document.querySelector('.cell'));`), 30000);
  await wait(1500);
};
const solta = () => { try { ws && ws.close(); } catch { } ws = null; };
const send = (method, params = {}) => new Promise(r => { const i = ++id; fila.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P && P.state, D = window.projDesktop; ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result && r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception ? r.result.exceptionDetails.exception.description : 'erro na página'); return r.result && r.result.result ? r.result.result.value : undefined; };
const clicaEm = async (expr) => {
  const p = await ev(`const e = (${expr}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`);
  if (!p) throw new Error('não achei: ' + expr.slice(0, 90));
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
  await wait(400);
};
const tecla = async (key, code, vk, mods = 0) => { for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk, modifiers: mods }); await wait(250); };
const caixa = (sel) => ev(`const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), pai: e.parentElement.className };`);
try {
  mata(); fs.rmSync(UD, { recursive: true, force: true }); fs.mkdirSync(UD, { recursive: true });
  fs.writeFileSync(path.join(UD, 'prefs.json'), JSON.stringify({ noWizard: true, airedOnce: true, atualizarSozinho: false }));
  try { fs.writeFileSync(path.join(UD, '.migrado-de-openlume'), ''); } catch { }
  await abre([]);
  confere('⤢ no canto inferior direito da Composição e da Prévia', await ev(`return ['outScr','prevScr'].every(id => { const s = document.getElementById(id).getBoundingClientRect(), b = document.querySelector('#' + id + ' > .ampliaBt'); if (!b) return false; const r = b.getBoundingClientRect(); return Math.abs(s.right - r.right) < 10 && Math.abs(s.bottom - r.bottom) < 10; });`) === true);
  // um texto no ar e na Prévia
  await clicaEm(`document.getElementById('btnTexto')`); await wait(800); await tecla('Escape', 'Escape', 27); await wait(400);
  await ev(`S.pv = { l: 0, c: S.layers[0].clips.findIndex(c => c) }; P.renderProjView && P.renderProjView(); return 1;`); await wait(1200);
  await espera(() => ev(`const b = document.querySelector('#outScr > .ampliaBt').getBoundingClientRect(); return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2).classList.contains('ampliaBt');`), 8000);
  const antes = await caixa('#outScr');
  await clicaEm(`document.querySelector('#outScr > .ampliaBt')`); await wait(600);
  const grande = await caixa('#outScr');
  confere('clicar no ⤢ amplia a Composição no meio do programa', !!(await ev(`return document.querySelector('.ampliaFundo #outScr') ? 1 : 0;`)) && grande.w > antes.w * 1.8, JSON.stringify([antes, grande]));
  const vivo = await ev(`const c = document.querySelector('#outScr > canvas'); const f0 = P.frames(); await new Promise(r => setTimeout(r, 700)); return { f: P.frames() - f0, ok: !!c };`);
  confere('a imagem ampliada continua ao vivo (o motor segue desenhando)', vivo.ok && vivo.f > 5, JSON.stringify(vivo));
  confere('tem ✕ e o nome "Composição"', await ev(`return !!document.querySelector('.ampliaFundo .ampliaX') && document.querySelector('.ampliaFundo .cap').textContent.includes('Composição');`) === true);
  await tecla('Escape', 'Escape', 27); await wait(400);
  const volta = await caixa('#outScr');
  confere('Esc fecha e a Composição volta ao lugar, do mesmo tamanho', !(await ev(`return !!document.querySelector('.ampliaFundo');`)) && Math.abs(volta.w - antes.w) <= 2 && volta.pai === 'caixa' && !!(await ev(`return document.querySelector('#mons #outScr') ? 1 : 0;`)), JSON.stringify(volta));
  // Prévia + ✕
  const pAntes = await caixa('#prevScr');
  await clicaEm(`document.querySelector('#prevScr > .ampliaBt')`); await wait(600);
  const pGrande = await caixa('#prevScr');
  confere('clicar no ⤢ da Prévia amplia a Prévia', !!(await ev(`return document.querySelector('.ampliaFundo #prevScr') ? 1 : 0;`)) && pGrande.w > pAntes.w * 1.8 && (await ev(`return document.querySelector('.ampliaFundo .cap').textContent.includes('Prévia');`)), JSON.stringify([pAntes, pGrande]));
  await clicaEm(`document.querySelector('.ampliaFundo .ampliaX')`);
  confere('o ✕ fecha e a Prévia volta', !(await ev(`return !!document.querySelector('.ampliaFundo');`)) && !!(await ev(`return document.querySelector('#mons #prevScr') ? 1 : 0;`)));
  // clique fora fecha
  await clicaEm(`document.querySelector('#outScr > .ampliaBt')`); await wait(400);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 8, y: 300, button: 'left', buttons: 1, clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 8, y: 300, button: 'left', buttons: 0, clickCount: 1 }); await wait(400);
  confere('clicar fora da imagem também fecha', !(await ev(`return !!document.querySelector('.ampliaFundo');`)));
  // a Prévia troca de clipe: o ⤢ continua lá
  await ev(`S.pv = null; return 1;`); await wait(800); await ev(`S.pv = { l: 0, c: S.layers[0].clips.findIndex(c => c) }; return 1;`); await wait(800);
  confere('depois de trocar o clipe da Prévia o ⤢ continua', await ev(`return !!document.querySelector('#prevScr > .ampliaBt');`) === true);
  // conta-gotas não dispara no ⤢
  confere('o ⤢ não está no canvas da saída (só na janela de controle)', await ev(`return !document.querySelector('canvas .ampliaBt') && document.querySelectorAll('.ampliaBt').length === 2;`) === true);
  // conta-gotas ligado: clicar no ⤢ não pega cor, amplia
  const gotaR = await ev(`window.__cor = null; const pc = P.panels && P.panels.ctx && P.panels.ctx.pegarCor; if (pc) pc(c => window.__cor = c); return !!pc && document.body.classList.contains('gota');`);
  confere('a bateria achou o conta-gotas', gotaR === true);
  if (gotaR) {
    await clicaEm(`document.querySelector('#outScr > .ampliaBt')`);
    confere('com o conta-gotas ligado, o ⤢ não pega cor', await ev(`return window.__cor === null;`) === true);
    await ev(`document.querySelector('.ampliaFundo') && document.querySelector('.ampliaFundo .ampliaX').click(); return 1;`); await tecla('Escape', 'Escape', 27);
  }
  // Algodão-doce: só a Composição tem o ⤢
  solta(); mata(); await wait(1500);
  await abre(['--algodao', '--use-fake-device-for-media-stream']);
  confere('no Algodão-doce só a Composição tem o ⤢', await ev(`return document.querySelectorAll('.ampliaBt').length === 1 && !!document.querySelector('#outScr > .ampliaBt');`) === true);
  await clicaEm(`document.querySelector('#outScr > .ampliaBt')`);
  confere('no Algodão-doce o ⤢ amplia e o Esc volta', !!(await ev(`return document.querySelector('.ampliaFundo #outScr') ? 1 : 0;`)) && (await tecla('Escape', 'Escape', 27), !(await ev(`return !!document.querySelector('.ampliaFundo');`))));
} catch (e) { confere('a bateria rodou até o fim', false, String(e && e.message || e)); }
solta(); mata(); await wait(800); try { fs.rmSync(UD, { recursive: true, force: true }); } catch { }
console.log(`${ok} OK, ${ruim} falha(s)`); process.exit(ruim ? 1 : 0);
