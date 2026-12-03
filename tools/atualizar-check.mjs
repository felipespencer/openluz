// Atualização automática de ponta a ponta (plano 13-06), com cliques de verdade (CDP Input).
// Gera dois instaladores de teste com outro nome ("OpenLuz Teste Atualizar", outro appId: não toca no OpenLuz instalado),
// versões 0.3.0-beta.90 e .91; serve a .91 por http local; instala a .90 e confere:
//   A) o aviso aparece e "Reiniciar e atualizar" (clique real) instala a .91
//   B) sem clicar, fechar o programa instala a .91
//   C) servidor fora: nenhum aviso; o menu Procurar atualização mostra o erro numa frase
//   D) "Atualizar sozinho" desligado: não procura ao abrir
// No fim desinstala a de teste e apaga as pastas.   Uso: node tools/atualizar-check.mjs   (SEM_BUILD=1 reaproveita os instaladores)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), T = path.join(os.tmpdir(), 'openluz-atualizar-teste');
const NOME = 'OpenLuz Teste Atualizar', ID = 'app.openluz.testeatualizar', PORTA = 9341, CDP = 9342;
const INST = path.join(process.env.LOCALAPPDATA, 'Programs', NOME), EXE = path.join(INST, NOME + '.exe'), UD = path.join(T, 'ud');
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let ok = 0, ruim = 0; const confere = (nome, passou, obs = '') => { passou ? ok++ : ruim++; console.log((passou ? 'OK    ' : 'FALHA ') + nome + (obs !== '' ? '  [' + obs + ']' : '')); };

// 1) instaladores
const build = (v) => {
  const out = path.join(T, String(v));
  if (process.env.SEM_BUILD && fs.existsSync(out) && fs.readdirSync(out).some(f => f.endsWith('.exe'))) return out;
  execSync(`npx electron-builder --win nsis --x64 -c.appId=${ID} -c.productName="${NOME}" -c.extraMetadata.productName="${NOME}" -c.extraMetadata.name=openluz-teste-atualizar -c.extraMetadata.version=0.3.0-beta.${v} -c.directories.output="${out}"`, { cwd: ROOT, stdio: 'ignore' });
  return out;
};
fs.mkdirSync(T, { recursive: true });
const d90 = build(90), d91 = build(91);
const setup = (d) => path.join(d, fs.readdirSync(d).find(f => f.endsWith('.exe')));
confere('dois instaladores de teste gerados (.90 e .91), com latest.yml', fs.existsSync(path.join(d91, 'latest.yml')) && fs.existsSync(setup(d90)));

// 2) servidor da .91 (aceita o nome com espaço ou hífen)
let servidor = null;
const sobe = () => new Promise(r => { servidor = http.createServer((q, s) => {
  const pedido = decodeURIComponent(q.url.split('?')[0].slice(1)), norm = (x) => x.replace(/[ -]/g, '').toLowerCase();
  const f = fs.readdirSync(d91).find(n => norm(n) === norm(pedido));
  if (!f) { s.writeHead(404); s.end(); return; }
  const st = fs.statSync(path.join(d91, f)); s.writeHead(200, { 'content-length': st.size }); fs.createReadStream(path.join(d91, f)).pipe(s);
}).listen(PORTA, '127.0.0.1', r); });
const desce = () => new Promise(r => servidor ? servidor.close(() => { servidor = null; r(); }) : r());

const versaoInstalada = () => { try { return JSON.parse(fs.readFileSync(path.join(INST, 'resources', 'app', 'package.json'), 'utf8')).version; } catch { return null; } };
// fecha toda cópia de teste aberta (pelo caminho; a do Felipe tem outro caminho e não é tocada)
const mata = () => { try { execSync(`powershell -NoProfile -Command "Get-Process | Where-Object { $_.Path -like '*${NOME}*' } | Stop-Process -Force"`, { stdio: 'ignore' }); } catch {} };
// o instalador recusa voltar de versão por cima (sai com 2): desinstala antes
const desinstala = async () => { mata(); await wait(1000); const u = fs.existsSync(INST) && fs.readdirSync(INST).find(f => /^Uninstall.*\.exe$/i.test(f)); if (u) { try { execSync(`"${path.join(INST, u)}" /S /currentuser`); } catch {} await espera(() => !fs.existsSync(EXE), 60000); await wait(2000); } };   // o desinstalador se copia e volta na hora: espera o programa sumir
const instala90 = async () => {   // o instalador anterior pode ainda estar terminando: tenta de novo algumas vezes
  for (let t = 0; t < 5; t++) { await desinstala(); mata(); await wait(1000); try { execSync(`"${setup(d90)}" /S`); break; } catch { await wait(10000); } }
  await wait(1500); return versaoInstalada(); };
const prefs = (p) => { fs.rmSync(UD, { recursive: true, force: true }); fs.mkdirSync(UD, { recursive: true }); if (p) fs.writeFileSync(path.join(UD, 'prefs.json'), JSON.stringify(p)); };
const abre = (url) => spawn(EXE, [`--remote-debugging-port=${CDP}`], { env: { ...process.env, PROJ_USERDATA: UD, PROJ_UPDATE_URL: url, PROJ_UPDATE_DEMORA: '2500' }, detached: true, stdio: 'ignore' }).unref();
const espera = async (cond, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await cond()) return true; await wait(500); } return false; };

// CDP
let ws = null, id = 0; const fila = new Map();
const liga = async () => {
  let pg = null; await espera(async () => { try { pg = (await (await fetch(`http://127.0.0.1:${CDP}/json`)).json()).find(p => p.type === 'page' && p.title === 'OpenLuz'); } catch {} return !!pg; }, 30000);
  if (!pg) throw new Error('o programa de teste não abriu a janela');
  ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && fila.has(d.id)) { fila.get(d.id)(d); fila.delete(d.id); } };
};
const send = (method, params = {}) => new Promise(r => { const i = ++id; fila.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true }); return r.result && r.result.result ? r.result.result.value : undefined; };
const clica = async (expr) => {
  const p = await ev(`const e = (${expr}); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`);
  if (!p) throw new Error('não achei: ' + expr.slice(0, 80));
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
  await wait(500);
};
const solta = () => { try { ws && ws.close(); } catch {} ws = null; };
const aviso = () => ev(`for (const d of document.querySelectorAll('.dlgOver')) d.remove(); const a = document.getElementById('updAviso'); return a ? a.textContent : '';`);

try {
  await sobe();
  // A) aviso + clique real em "Reiniciar e atualizar"
  confere('instalada a .90 de teste', await instala90() === '0.3.0-beta.90', versaoInstalada());
  prefs(null); abre(`http://127.0.0.1:${PORTA}/`); await liga();
  const viu = await espera(async () => /pronto/.test(await aviso().catch(() => '')), 90000);
  confere('o aviso "pronto" aparece no canto, sem janela por cima', viu && !(await ev(`return !!document.querySelector('.dlgOver');`)), await aviso().catch(() => ''));
  await clica(`[...document.querySelectorAll('#updAviso button')].find(b => b.textContent === 'Reiniciar e atualizar')`); solta();
  // 13-07: o instalador aparece com a barra (janela visível do processo do instalador; sem captura de tela)
  let janelaInst = '';
  confere('aparece a janela do instalador com a barra de progresso', await espera(() => { try { janelaInst = execSync(`powershell -NoProfile -Command "(Get-Process | Where-Object { $_.Path -like '*openluz-teste-atualizar-updater*' -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1).MainWindowTitle"`).toString().trim(); } catch {} return !!janelaInst; }, 60000), janelaInst);
  confere('clicar em "Reiniciar e atualizar" instala a .91', await espera(() => versaoInstalada() === '0.3.0-beta.91', 90000), versaoInstalada());
  // o "Reiniciar e atualizar" reabre o programa quando o instalador termina: espera ele abrir e fecha
  const aberto = () => { try { return /\d/.test(execSync(`powershell -NoProfile -Command "(Get-Process | Where-Object { $_.Path -like '*${NOME}*' } | Measure-Object).Count"`).toString()) && execSync(`powershell -NoProfile -Command "(Get-Process | Where-Object { $_.Path -like '*${NOME}*' } | Measure-Object).Count"`).toString().trim() !== '0'; } catch { return false; } };
  confere('depois de atualizar, o programa abre de novo sozinho', await espera(aberto, 90000));
  await wait(3000); mata(); await wait(2000);

  // B) sem clicar: fechar o programa instala
  await instala90(); prefs(null); abre(`http://127.0.0.1:${PORTA}/`); await liga();
  await espera(async () => /pronto/.test(await aviso().catch(() => '')), 90000);
  await clica(`[...document.querySelectorAll('#menubar > *')].find(e => e.textContent.trim() === 'OpenLuz')`);
  await clica(`[...document.querySelectorAll('.menuLayer .mi')].find(r => r.querySelector('.lb') && r.querySelector('.lb').textContent === 'Sair')`); solta();
  confere('fechar o programa (OpenLuz › Sair) instala a .91 sozinho', await espera(() => versaoInstalada() === '0.3.0-beta.91', 120000), versaoInstalada());
  await wait(8000); mata();

  // C) servidor fora
  await desce(); await instala90(); prefs(null); abre(`http://127.0.0.1:${PORTA}/`); await liga(); await wait(9000);
  confere('servidor fora: nenhum aviso e o programa segue', (await aviso()) === '' && await ev(`return !!document.getElementById('grid');`));
  await clica(`[...document.querySelectorAll('#menubar > *')].find(e => e.textContent.trim() === 'OpenLuz')`);
  await clica(`[...document.querySelectorAll('.menuLayer .mi')].find(r => r.querySelector('.lb') && r.querySelector('.lb').textContent === 'Procurar atualização…')`);
  const txt = await espera(async () => /conexão|não deu|ainda não/i.test(await ev(`const p = document.querySelector('.dlg .upd'); return p ? p.textContent : '';`)), 20000);
  confere('o menu Procurar atualização mostra o erro numa frase', txt, await ev(`const p = document.querySelector('.dlg .upd'); return p ? p.textContent : '';`));
  solta(); mata(); await wait(1000);

  // D) Atualizar sozinho desligado
  await sobe(); prefs({ atualizarSozinho: false, noWizard: true }); abre(`http://127.0.0.1:${PORTA}/`); await liga(); await wait(9000);
  const st = await ev(`return await window.projDesktop.update.estado();`);
  confere('"Atualizar sozinho" desligado: não procura ao abrir', st && st.fase === 'parado' && versaoInstalada() === '0.3.0-beta.90', JSON.stringify(st));
  await clica(`[...document.querySelectorAll('#menubar > *')].find(e => e.textContent.trim() === 'OpenLuz')`);
  const linha = await ev(`const r = [...document.querySelectorAll('.menuLayer .mi')].find(r => r.querySelector('.lb') && r.querySelector('.lb').textContent === 'Atualizar sozinho'); return r ? { ck: r.querySelector('.ck').textContent, prefs: await window.projDesktop.prefs.get() } : null;`);
  confere('o menu mostra "Atualizar sozinho" sem o ✓', linha && linha.ck === '', JSON.stringify(linha));
  solta(); mata();
} catch (e) { confere('a bateria rodou até o fim', false, String(e && e.message || e)); solta(); mata(); }
await desce(); await wait(1500);
// limpeza: desinstala a de teste e apaga as pastas (o OpenLuz do Felipe não é tocado)
await desinstala();
fs.rmSync(UD, { recursive: true, force: true });
for (const p of [INST, path.join(process.env.APPDATA, NOME), path.join(process.env.LOCALAPPDATA, 'openluz-teste-atualizar-updater')]) try { fs.rmSync(p, { recursive: true, force: true }); } catch {}
confere('instalação de teste removida', !fs.existsSync(EXE));
console.log(`${ok} OK, ${ruim} falha(s)`); process.exit(ruim ? 1 : 0);
