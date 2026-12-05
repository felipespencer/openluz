// Aba Democracia (plano 19-02), com cliques, teclas e arrasto de verdade (CDP Input). Um servidor local faz o papel do
// GitHub (árvore do repositório, releases e arquivos), porque o banco de verdade ainda não existe.
// Uso: node tools/democracia-check.mjs   (pastas de dados à parte; fecha tudo no fim)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn, execSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PORTA = 9338;
const BASE = path.join(os.tmpdir(), 'openluz-democracia-check'), UD = path.join(BASE, 'dados'), UD2 = path.join(BASE, 'dados-404'), ARQ = path.join(BASE, 'banco');
const EXE = path.join(ROOT, 'node_modules/electron/dist/electron.exe'), FF = path.join(ROOT, 'tools/ffmpeg/ffmpeg.exe');
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let ok = 0, ruim = 0; const confere = (nome, passou, obs = '') => { passou ? ok++ : ruim++; console.log((passou ? 'OK    ' : 'FALHA ') + nome + (obs !== '' ? '  [' + String(obs).slice(0, 240) + ']' : '')); };
const espera = async (cond, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await cond()) return true; } catch { } await wait(250); } return false; };
const mata = () => { try { execSync(`powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"Name='electron.exe'\\" | Where-Object { $_.CommandLine -like '*remote-debugging-port=${PORTA}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"`, { stdio: 'ignore' }); } catch { } };

// ---------- o "GitHub" falso ----------
fs.rmSync(BASE, { recursive: true, force: true }); fs.mkdirSync(ARQ, { recursive: true });
const ff = (args) => execFileSync(FF, ['-v', 'error', '-y', ...args], { stdio: 'ignore' });
ff(['-f', 'lavfi', '-i', 'color=c=0x3b1d6e:s=320x180', '-frames:v', '1', path.join(ARQ, 'ceu.png')]);
ff(['-f', 'lavfi', '-i', 'color=c=0x22aa55:s=320x180', '-frames:v', '1', path.join(ARQ, 'novo2.png')]);
ff(['-f', 'lavfi', '-i', 'testsrc=size=160x90:rate=10:duration=1', path.join(ARQ, 'luzes.gif')]);
ff(['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25:duration=2', '-pix_fmt', 'yuv420p', path.join(ARQ, 'fumaca.mp4')]);
ff(['-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=25:duration=4', '-pix_fmt', 'yuv420p', '-b:v', '2M', path.join(ARQ, 'grande.mp4')]);
let modo = 'ok', comNovo = false;
const arvore = () => ({ tree: [
  { path: 'README.md', type: 'blob', size: 10 }, { path: 'ceu.png', type: 'blob' }, { path: 'loops/luzes.gif', type: 'blob' }, { path: 'fumaca.mp4', type: 'blob' },
  ...(comNovo ? [{ path: 'novo2.png', type: 'blob' }] : []),
].map(t => t.path.endsWith('.md') ? t : { ...t, size: fs.statSync(path.join(ARQ, path.basename(t.path))).size }) });
const srv = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); const p = decodeURIComponent(u.pathname);
  if (modo === '404') { res.writeHead(404); return res.end('{"message":"Not Found"}'); }
  const json = (o) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (p === '/api/git/trees/HEAD') return json(arvore());
  if (p === '/api/releases') return json([{ assets: [
    { name: 'grande.mp4', size: fs.statSync(path.join(ARQ, 'grande.mp4')).size, browser_download_url: `http://127.0.0.1:${srv.address().port}/rel/grande.mp4` },
    { name: 'quebra.mp4', size: 500000, browser_download_url: `http://127.0.0.1:${srv.address().port}/rel/quebra.mp4` },
    { name: 'notas.txt', size: 3, browser_download_url: 'x' }] }]);
  if (p === '/rel/quebra.mp4') { res.writeHead(200, { 'Content-Length': 500000 }); res.write(Buffer.alloc(20000)); await wait(200); return res.destroy(); }
  const nome = p.startsWith('/raw/HEAD/') ? path.basename(p) : p.startsWith('/rel/') ? path.basename(p) : null;
  const f = nome && path.join(ARQ, nome);
  if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  const buf = fs.readFileSync(f); res.writeHead(200, { 'Content-Length': buf.length });
  const lento = nome === 'grande.mp4';   // devagar, para ver a barrinha
  for (let i = 0; i < buf.length; i += 32768) { res.write(buf.subarray(i, i + 32768)); if (lento) await wait(Math.max(5, 1800 / Math.ceil(buf.length / 32768))); }
  res.end();
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BANCO = `http://127.0.0.1:${srv.address().port}`;

// ---------- CDP ----------
let ws = null, id = 0, dragData = null; const fila = new Map();
const abre = async (ud, args = []) => {
  spawn(EXE, ['.', `--remote-debugging-port=${PORTA}`, ...args], { cwd: ROOT, env: { ...process.env, PROJ_USERDATA: ud, PROJ_BANCO: BANCO, PROJ_TEST: '' }, detached: true, stdio: 'ignore' }).unref();
  let pg = null;
  await espera(async () => { pg = (await (await fetch(`http://127.0.0.1:${PORTA}/json`)).json()).find(p => p.type === 'page' && p.title === 'OpenLuz'); return !!pg; }, 40000);
  if (!pg) throw new Error('a janela não abriu');
  ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === 'Input.dragIntercepted') dragData = d.params.data; if (d.id && fila.has(d.id)) { fila.get(d.id)(d); fila.delete(d.id); } };
  await espera(() => ev(`return !!(window.projecionista && window.projecionista.state && document.querySelector('.cell'));`), 30000);
  await wait(1500);
};
const fecha = async () => { try { ws && ws.close(); } catch { } ws = null; mata(); await wait(1500); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; fila.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P && P.state; ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result && r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception ? r.result.exceptionDetails.exception.description : 'erro na página'); return r.result && r.result.result ? r.result.result.value : undefined; };
const onde = async (expr) => { const p = await ev(`const e = (${expr}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };`); if (!p) throw new Error('não achei: ' + expr.slice(0, 100)); return p; };
const mouse = (type, x, y, o = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && o.buttons === 0 ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : type === 'mousePressed' ? 1 : (o.buttons ?? 1), clickCount: 1 });
const clica = async (expr) => { const p = await onde(expr); await mouse('mouseMoved', p.x, p.y, { buttons: 0 }); await mouse('mousePressed', p.x, p.y); await mouse('mouseReleased', p.x, p.y); await wait(400); };
const tecla = async (key, code, vk, mods = 0) => { for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk, modifiers: mods }); await wait(150); };
const dnd = async (de, para, soltar = true) => {
  const a = await onde(de), b = await onde(para); dragData = null; await send('Input.setInterceptDrags', { enabled: true });
  await mouse('mouseMoved', a.x, a.y, { buttons: 0 }); await mouse('mousePressed', a.x, a.y);
  for (let i = 1; i <= 6 && !dragData; i++) { await mouse('mouseMoved', a.x + i * 6, a.y + i * 4); await wait(60); }
  const comecou = !!dragData;
  if (comecou && soltar) for (const type of ['dragEnter', 'dragOver', 'dragOver', 'drop']) { await send('Input.dispatchDragEvent', { type, x: b.x, y: b.y, data: dragData }); await wait(60); }
  await mouse('mouseReleased', b.x, b.y); await send('Input.setInterceptDrags', { enabled: false }); await wait(300);
  return comecou;
};
const casa = (l, c) => `document.querySelector('#grid .cell[data-layer="${l}"][data-col="${c}"]')`;
const item = (n) => `document.querySelector('#browserPan .bit[data-nome="${n}"]')`;
const chip = (f) => `document.querySelector('#browserPan .bchip[data-filtro="${f}"]')`;
const visiveis = () => ev(`return [...document.querySelectorAll('#browserPan .bit')].map(e => e.dataset.nome);`);
const clipe = (l, c) => ev(`const k = S.layers[${l}].clips[${c}]; return k ? { nome: k.name, kind: k.kind, w: k.w } : null;`);
const noPC = (n) => fs.existsSync(path.join(UD, 'banco', n));

try {
  mata();
  for (const d of [UD, UD2]) { fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'prefs.json'), JSON.stringify({ noWizard: true, airedOnce: true, atualizarSozinho: false })); fs.writeFileSync(path.join(d, '.migrado-de-openlume'), ''); }
  await abre(UD);
  // AC-1
  confere('a aba Democracia fica logo depois de Arquivos', await ev(`const t = [...document.querySelectorAll('#browserTabs [data-tab]')].map(e => e.textContent); return t[0] === 'Arquivos' && t[1] === 'Democracia';`) === true);
  await clica(`document.querySelector('#browserTabs [data-tab="banco"]')`);
  await espera(() => ev(`return document.querySelectorAll('#browserPan .bit').length > 0;`), 15000);
  const chips = await ev(`return [...document.querySelectorAll('#browserPan .bchip')].map(e => [e.dataset.filtro, e.textContent, e.classList.contains('on')]);`);
  confere('4 botões, Novos aberto com a contagem', JSON.stringify(chips.map(c => c[0])) === '["novos","gif","video","imagem"]' && chips[0][1] === 'Novos · 5' && chips[0][2], JSON.stringify(chips));
  confere('tudo é novo na primeira vez (README e .txt ficam fora)', JSON.stringify((await visiveis()).sort()) === '["ceu.png","fumaca.mp4","grande.mp4","luzes.gif","quebra.mp4"]' && await ev(`return document.querySelectorAll('#browserPan .bnovo').length;`) === 5);
  const abasCabem = await ev(`const t = document.getElementById('browserTabs'); return t.scrollWidth <= t.clientWidth + 1 && new Set([...t.querySelectorAll('[data-tab]')].filter(e => !e.hidden).map(e => Math.round(e.getBoundingClientRect().top))).size === 1;`);
  const cortadas = await ev(`return [...document.querySelectorAll('#browserTabs [data-tab]')].filter(e => !e.hidden && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent + ' ' + e.scrollWidth + '>' + e.clientWidth);`);
  confere('as abas cabem numa linha só, sem nome cortado', abasCabem === true && cortadas.length === 0, JSON.stringify(cortadas) + ' painel ' + await ev(`return document.getElementById('browserTabs').clientWidth;`));
  if (process.env.FOTO) {   // foto do painel para conferir a olho: FOTO=caminho.png
    await wait(800); const r = await ev(`const p = document.getElementById('browserPan').parentElement.getBoundingClientRect(); return { x: p.x, y: p.y, width: p.width, height: p.height, scale: 1 };`);
    const s = await send('Page.captureScreenshot', { format: 'png', clip: r }); fs.writeFileSync(process.env.FOTO, Buffer.from(s.result.data, 'base64'));
  }
  confere('o estado diz "em dia · 5 arquivos"', (await ev(`return document.querySelector('#browserPan .bestado').textContent;`)) === 'em dia · 5 arquivos');
  const halftone = await ev(`const b = document.querySelector('#browserPan .bchip.on'); return getComputedStyle(b).backgroundColor + ' ' + getComputedStyle(b, '::before').backgroundImage.slice(0, 15);`);
  confere('botão ligado é magenta com retícula', halftone.startsWith('rgb(255, 45, 149) radial-gradient'), halftone);
  await clica(chip('gif')); confere('GIFs mostra só o GIF (mesmo dentro de pasta no repositório)', JSON.stringify(await visiveis()) === '["luzes.gif"]');
  await clica(chip('video')); confere('Vídeos mostra os vídeos, inclusive os das releases', JSON.stringify((await visiveis()).sort()) === '["fumaca.mp4","grande.mp4","quebra.mp4"]' && await ev(`return document.querySelectorAll('#browserPan .bplay').length === 3;`));
  await clica(chip('imagem'));
  confere('Imagens mostra a imagem com miniatura de verdade, tamanho e ☁', await ev(`const e = ${item('ceu.png')}; return !!e && e.querySelector('.bth').style.backgroundImage.includes('/banco-mini/ceu.png') && e.querySelector('.binfo').textContent.includes('☁ baixar pra usar') && / kB/.test(e.querySelector('.binfo').textContent);`) === true);
  const thumbOk = await ev(`const u = ${item('ceu.png')}.querySelector('.bth').style.backgroundImage.match(/url\\("(.+)"\\)/)[1]; const i = new Image(); i.src = u; try { await i.decode(); return i.naturalWidth; } catch (e) { return 'erro ' + e.message; }`);
  confere('a miniatura carrega dentro do programa', thumbOk === 320, thumbOk);
  // busca
  await clica(chip('novos')); await clica(`document.querySelector('#browserPan input.search')`);
  await send('Input.insertText', { text: 'gra' }); await wait(400);
  confere('a busca filtra pelo nome', JSON.stringify(await visiveis()) === '["grande.mp4"]');
  await tecla('a', 'KeyA', 65, 2); await tecla('Backspace', 'Backspace', 8); await wait(300);
  confere('apagar a busca volta a lista', (await visiveis()).length === 5);
  // AC-3: arrasto real, vídeo lento (barrinha), entra na casa
  const comecou = await dnd(item('grande.mp4'), casa(0, 1));
  confere('arrastar um item do banco começa o arrasto de verdade', comecou);
  const barra = await espera(() => ev(`const b = document.querySelector('.bancoBarra'); if (!b) return false; const w = parseFloat(b.querySelector('i').style.width); return w > 0 && w < 100;`), 4000);
  confere('a casa mostra a barrinha enquanto baixa', barra, await ev(`const b = document.querySelector('.bancoBarra'); return b ? b.querySelector('i').style.width + ' ' + b.style.left : 'sem barra';`));
  const sobre = await ev(`const b = document.querySelector('.bancoBarra'), c = ${casa(0, 1)}; if (!b || !c) return null; const r = b.getBoundingClientRect(), q = c.getBoundingClientRect(); return Math.abs(r.x - q.x) < 2 && Math.abs(r.width - q.width) < 2;`);
  confere('a barrinha fica em cima da casa certa', sobre === true);
  await espera(async () => !!(await clipe(0, 1)), 20000);
  const g = await clipe(0, 1);
  confere('no fim o vídeo está na casa, como clipe de vídeo', g && g.nome === 'grande.mp4' && g.kind === 'video' && g.w === 640, JSON.stringify(g));
  confere('a barrinha some e o arquivo inteiro fica no PC (sem .part)', await ev(`return !document.querySelector('.bancoBarra');`) && noPC('grande.mp4') && fs.statSync(path.join(UD, 'banco', 'grande.mp4')).size === fs.statSync(path.join(ARQ, 'grande.mp4')).size && !noPC('grande.mp4.part'));
  confere('o item passa a "✓ no PC" e perde o NOVO', await ev(`const e = ${item('grande.mp4')}; return !!e && e.querySelector('.binfo').textContent.includes('✓ no PC') && !e.querySelector('.bnovo');`) === true);
  // clicar no item e depois na casa
  await clica(item('luzes.gif'));
  confere('clicar no item marca a seleção', await ev(`return ${item('luzes.gif')}.classList.contains('sel');`) === true);
  await clica(casa(1, 2));
  await espera(async () => !!(await clipe(1, 2)), 10000);
  const gif = await clipe(1, 2);
  confere('clicar depois numa casa põe o item nela', gif && gif.nome === 'luzes.gif', JSON.stringify(gif));
  confere('esse clique não pôs a camada no ar', await ev(`return S.layers[1].on !== 2;`) === true, await ev(`return JSON.stringify({ on: S.layers[1].on });`));
  // pôr de novo não baixa outra vez
  const t0 = fs.statSync(path.join(UD, 'banco', 'grande.mp4')).mtimeMs;
  await dnd(item('grande.mp4'), casa(0, 3)); await espera(async () => !!(await clipe(0, 3)), 5000);
  confere('pôr de novo usa o que já está no PC', (await clipe(0, 3))?.nome === 'grande.mp4' && fs.statSync(path.join(UD, 'banco', 'grande.mp4')).mtimeMs === t0 && await ev(`return !document.querySelector('.bancoBarra');`));
  // download que cai no meio
  await dnd(item('quebra.mp4'), casa(0, 4)); await wait(2500);
  confere('download que cai não deixa arquivo nem clipe', !(await clipe(0, 4)) && !noPC('quebra.mp4') && !noPC('quebra.mp4.part') && await ev(`return !document.querySelector('.bancoBarra');`));
  // imagem por arrasto
  await dnd(item('ceu.png'), casa(2, 0)); await espera(async () => !!(await clipe(2, 0)), 8000);
  confere('imagem do banco entra na casa', (await clipe(2, 0))?.nome === 'ceu.png');
  confere('a aba Arquivos continua igual', (await (async () => { await clica(`document.querySelector('#browserTabs [data-tab="files"]')`); return ev(`return !!document.querySelector('#browserPan .flist') && !document.querySelector('#browserPan .bchip');`); })()) === true);
  await fecha();

  // AC-2: reabrir: o que já foi visto não é mais novo; o que chegou depois é
  comNovo = true;
  await abre(UD);
  await clica(`document.querySelector('#browserTabs [data-tab="banco"]')`);
  await espera(() => ev(`return document.querySelectorAll('#browserPan .bit').length > 0;`), 15000);
  const ch2 = await ev(`return [...document.querySelectorAll('#browserPan .bchip')].map(e => [e.dataset.filtro, e.textContent, e.classList.contains('on')]);`);
  confere('ao reabrir, Novos conta só o que chegou depois', ch2[0][1] === 'Novos · 1' && ch2[0][2] && JSON.stringify(await visiveis()) === '["novo2.png"]', JSON.stringify(ch2));
  await fecha();

  // AC-4: sem internet
  await new Promise(r => srv.close(r)); srv.closeAllConnections && srv.closeAllConnections();
  await abre(UD);
  await clica(`document.querySelector('#browserTabs [data-tab="banco"]')`);
  await espera(() => ev(`return document.querySelectorAll('#browserPan .bit').length > 0;`), 15000);
  await clica(chip('video'));
  confere('sem internet: a lista guardada aparece com o aviso', (await ev(`return document.querySelector('#browserPan .bestado').textContent;`)) === 'sem internet · só o que já está no PC' && (await visiveis()).length === 3);
  confere('sem internet: o que está no PC arrasta, o resto fica apagado', await ev(`const g = ${item('grande.mp4')}, f = ${item('fumaca.mp4')}; return g.draggable && !g.classList.contains('fora') && !f.draggable && f.classList.contains('fora');`) === true);
  const tentou = await dnd(item('fumaca.mp4'), casa(0, 5));
  confere('sem internet: o apagado não arrasta', !tentou && !(await clipe(0, 5)));
  await dnd(item('grande.mp4'), casa(0, 5)); await espera(async () => !!(await clipe(0, 5)), 5000);
  confere('sem internet: o que está no PC entra na grade', (await clipe(0, 5))?.nome === 'grande.mp4');
  await fecha();

  // AC-4: banco ainda não criado (404)
  await new Promise(r => srv.listen(+BANCO.split(':').pop(), '127.0.0.1', r)); modo = '404';
  await abre(UD2);
  await clica(`document.querySelector('#browserTabs [data-tab="banco"]')`);
  await espera(() => ev(`return !!document.querySelector('#browserPan .bestado');`), 15000);
  confere('banco inexistente: uma frase, sem erro', (await ev(`return document.querySelector('#browserPan .bestado').textContent + ' | ' + document.querySelector('#browserPan .vazio').textContent;`)) === 'o banco ainda não está no ar | Quando o banco for criado no GitHub, o que estiver nele aparece aqui.');
  await fecha();

  // Algodão-doce: a aba também funciona
  modo = 'ok'; fs.rmSync(path.join(UD, 'banco', 'ceu.png'), { force: true });
  await abre(UD, ['--algodao', '--use-fake-device-for-media-stream']);
  await clica(`document.querySelector('#browserTabs [data-tab="banco"]')`);
  await espera(() => ev(`return document.querySelectorAll('#browserPan .bit').length > 0;`), 15000);
  await clica(chip('imagem'));
  await dnd(item('ceu.png'), casa(0, 0)); await espera(async () => !!(await clipe(0, 0)), 8000);
  confere('no Algodão-doce a aba baixa e põe na grade', (await clipe(0, 0))?.nome === 'ceu.png');
} catch (e) { confere('a bateria rodou até o fim', false, String(e && e.stack || e)); }
await fecha(); try { srv.close(); } catch { } try { fs.rmSync(BASE, { recursive: true, force: true }); } catch { }
console.log(`${ok} OK, ${ruim} falha(s)`); process.exit(ruim ? 1 : 0);
