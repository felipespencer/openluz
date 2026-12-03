// Algodão-doce (plano 18-02), com cliques e teclas de verdade (CDP Input).
// Abre o OpenLuz de desenvolvimento no modo normal e monta uma composição com 6 camadas, Background Removal e Trails;
// depois abre com --algodao e confere o selo, os avisos do que está desligado, a lista de efeitos, a Prévia, o limite
// de 4 camadas, o Ctrl+Z de 3 passos, o diálogo ao abrir a composição e o "Reabrir no modo normal".
// Uso: node tools/algodao-check.mjs   (pasta de dados à parte; fecha tudo no fim)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PORTA = 9336;
const UD = path.join(os.tmpdir(), 'openluz-algodao-check'), EXE = path.join(ROOT, 'node_modules/electron/dist/electron.exe');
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
// menu da barra: abre pelo botão e clica no item (texto exato ou começo)
const menu = async (topo, item) => {
  await clicaEm(`[...document.querySelectorAll('#menubar .mb')].find(b => b.textContent.trim() === ${JSON.stringify(topo)})`);
  await clicaEm(`[...document.querySelectorAll('.menuLayer .mi')].find(r => r.querySelector('.lb') && r.querySelector('.lb').textContent.startsWith(${JSON.stringify(item)}))`);
};
const itensDoMenu = async (topo) => { await clicaEm(`[...document.querySelectorAll('#menubar .mb')].find(b => b.textContent.trim() === ${JSON.stringify(topo)})`); const l = await ev(`return [...document.querySelectorAll('.menuLayer .mi .lb')].map(x => x.textContent);`); await tecla('Escape', 'Escape', 27); return l; };
const toastTxt = () => ev(`const t = document.getElementById('toast'); return t && t.classList.contains('show') ? t.textContent : '';`);
const limpaToast = () => ev(`const t = document.getElementById('toast'); t.classList.remove('show'); t.textContent = ''; return 1;`);

try {
  mata(); fs.rmSync(UD, { recursive: true, force: true }); fs.mkdirSync(UD, { recursive: true });
  fs.writeFileSync(path.join(UD, 'prefs.json'), JSON.stringify({ noWizard: true, airedOnce: true, atualizarSozinho: false }));
  try { fs.writeFileSync(path.join(UD, '.migrado-de-openlume'), ''); } catch { }

  // ---------- modo normal ----------
  await abre([]);
  confere('normal: sem o selo e com "Reabrir no Algodão-doce" no menu OpenLuz', !(await ev(`return !!document.querySelector('.algoSelo') || !!D.algodao;`)) && (await itensDoMenu('OpenLuz')).some(t => t.startsWith('Reabrir no Algodão-doce')));
  await wait(3000);
  confere('normal: o recorte de fundo não sobe sozinho na abertura', await ev(`return !P.seg.worker;`) === true);
  const nCam = await ev(`while (S.layers.length < 6) P.insertLayer(0); const { mkFx } = await import('./effects.js'); const L = S.layers[S.layers.length - 1]; L.fx.push(mkFx('backgroundremoval')); L.fx.push(mkFx('trails')); P.render(); return S.layers.length;`);
  confere('normal: o recorte sobe quando o Background Removal é posto (antes de ir para o ar)', await espera(() => ev(`return !!P.seg.worker;`), 6000));
  confere('normal: composição de teste salva com 6 camadas, Background Removal e Trails', nCam === 6 && await ev(`return await P.comps.save('algodao-teste');`) === true);
  solta(); mata(); await wait(2500);

  // ---------- Algodão-doce ----------
  await abre(['--algodao', '--use-fake-device-for-media-stream']);   // câmera falsa do Chromium: a do PC pode estar ocupada ou desligada
  confere('Algodão-doce: selo na barra e "Reabrir no modo normal" no menu OpenLuz', await ev(`return !!document.querySelector('.algoSelo') && D.algodao === true;`) === true && (await itensDoMenu('OpenLuz')).includes('Reabrir no modo normal'));
  confere('Algodão-doce: app:info diz algodao', (await ev(`return await D.info();`) || {}).algodao === true);
  // 18-04: o que não funciona no modo leve some (menus abertos com clique de verdade)
  const somem = { OpenLuz: ['Conectar IA', 'IA (Texto com IA)'], OUTPUT: ['Automape', 'Mostrar malha do Automape', 'Webcam virtual'], Atalhos: ['MIDI: APC40', 'Usar a APC40'], Ver: ['Laser'] };
  for (const [topo, nomes] of Object.entries(somem)) {
    const l = await itensDoMenu(topo), sobra = l.filter(t => nomes.some(n => t.startsWith(n)));
    confere(`menu ${topo}: sem ${nomes.join(', ')}`, l.length > 0 && !sobra.length, sobra.join(', ') || l.length + ' itens');
  }
  confere('menus sem separador sobrando (dois seguidos, no começo ou no fim)', await ev(`let ruim = 0; for (const m of P.menubar.defs()) { const it = m.items(); if (it[0] === '-' || it[it.length - 1] === '-' || it.some((x, i) => x === '-' && it[i + 1] === '-')) ruim++; } return ruim;`) === 0);
  confere('barra: sem o botão Laser e sem o estado da APC40; Saída avançada sem Automape; sem a aba ✦ Claude', await ev(`const vis = (e) => !!e && e.offsetParent !== null && !e.hidden; return !vis(document.getElementById('btnLaser')) && !vis(document.getElementById('midiState')) && !(document.getElementById('aoAutomape') && getComputedStyle(document.getElementById('aoAutomape')).display !== 'none') && document.querySelector('#browserTabs [data-tab="claude"]').hidden;`) === true);
  await menu('Ver', 'Fontes'); await wait(1200);
  const fontes = await ev(`return [...document.querySelectorAll('.flist .item.src span')].map(s => s.textContent);`);
  confere('Fontes: sem ✦ Visual com IA, ✦ IA generativa, Texto com IA e Laser (espelho); com Texto e as fontes leves', fontes.length > 10 && !fontes.some(n => /✦|Texto com IA|Laser/.test(n)) && fontes.includes('Texto') && fontes.includes('Solid Color'), fontes.length + ' fontes');
  await limpaToast();
  await menu('Ver', 'Efeitos'); await wait(400);
  const fx = await ev(`return [...document.querySelectorAll('.flist .item.fx span')].map(s => s.textContent);`);
  confere('efeitos: só os leves na lista (sem Trails, Background Removal, Bloom, Delay RGB)', fx.length > 50 && !fx.some(n => /^(Trails|Background Removal|Bloom|Delay RGB)$/.test(n)) && fx.includes('Blur'), fx.length + ' efeitos');
  confere('Prévia desligada, com a frase da maquete', /Prévia desligada no Algodão-doce/.test(await ev(`return document.getElementById('prevScr').textContent;`)) && await ev(`return !document.querySelector('#prevScr canvas:not(.mont canvas)') && !document.querySelector('#prevScr .mont:not([hidden])');`) === true);

  const n0 = await ev(`return S.layers.length;`);
  for (let i = n0; i < 4; i++) await menu('Camada', 'Nova (por cima)');
  await limpaToast(); await menu('Camada', 'Nova (por cima)');
  confere('camadas: até 4; a 5ª avisa e não entra', await ev(`return S.layers.length;`) === 4 && (await toastTxt()).includes('vai até 4 camadas'), n0 + ' → ' + await ev(`return S.layers.length;`) + ' · ' + await toastTxt());
  await menu('Camada', 'Duplicar');
  confere('camadas: Duplicar também respeita o limite', await ev(`return S.layers.length;`) === 4);

  const c0 = await ev(`return P.cols();`);
  for (let i = 0; i < 5; i++) { await menu('Coluna', 'Nova (no fim)'); await wait(300); }
  const c1 = await ev(`return P.cols();`);
  const dbg = await ev(`return P.hist.undo.map(x => (JSON.parse(x).cols ?? JSON.parse(x).layers[0].clips.length)) + ' max ' + P.hist.max;`);
  const passos = []; for (let i = 0; i < 5; i++) { await tecla('z', 'KeyZ', 90, 2); await wait(900); passos.push(await ev(`return P.cols() + '/' + P.hist.undo.length + ' ' + document.getElementById('toast').textContent.slice(0, 20) + ' ' + (document.activeElement && document.activeElement.tagName);`)); }   // o desfazer é assíncrono: uma tecla por vez, como a mão
  const c2 = await ev(`return P.cols();`);
  confere('Ctrl+Z guarda 3 passos', c1 === c0 + 5 && c2 === c1 - 3 && await ev(`return P.hist.max;`) === 4, `${c0} → ${c1} → ${c2} · pilha ${dbg} · ${passos.join(' | ')}`);

  // ---------- T Texto e ◉ Câmera (18-03) ----------
  await ev(`P.panels.tab = 'layer'; S.selLayer = 0; S.layers[0].clips.fill(null); P.render(); return 1;`);
  await clicaEm(`document.getElementById('btnTexto')`); await wait(1500);
  confere('T Texto (clique): texto na 1ª casa vazia da camada selecionada, no ar, com o ✎ Editar texto aberto', await ev(`const c = S.layers[0].clips[0]; return !!(c && c.kind === 'text' && c.text.cartaz && S.layers[0].on === 0 && P.textEditor.open);`) === true, await ev(`const c = S.layers[0].clips[0]; return (c ? c.kind : 'vazio') + ' on=' + S.layers[0].on + ' editor=' + P.textEditor.open;`));
  await ev(`P.textEditor.fechar(true); return 1;`); await wait(300);
  { const de = await ev(`const r = document.getElementById('btnTexto').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`), ate = await ev(`const e = document.querySelector('#grid .cell[data-layer="1"][data-col="3"]'); e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: de[0], y: de[1] }); await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: de[0], y: de[1], button: 'left', buttons: 1, clickCount: 1 });
    for (let k = 1; k <= 12; k++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: de[0] + (ate[0] - de[0]) * k / 12, y: de[1] + (ate[1] - de[1]) * k / 12, button: 'left', buttons: 1 }); await wait(30); }
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: ate[0], y: ate[1], button: 'left', buttons: 0, clickCount: 1 }); await wait(1500); }
  confere('T Texto (arrasto): o texto entra na casa onde soltei', await ev(`const c = S.layers[1].clips[3]; const ok = !!(c && c.kind === 'text' && c.text.cartaz); if (P.textEditor.open) P.textEditor.fechar(true); return ok;`) === true);
  await clicaEm(`[...document.querySelectorAll('#grid .lhead .nm, #grid .nm')].find(n => n.closest('.lhead, .layer') && n.textContent.endsWith(S.layers[0].name))`).catch(() => ev(`S.selLayer = 0; P.render(); return 1;`));   // escolhe a camada pelo nome, como a pessoa
  await ev(`if (S.selLayer !== 0) { S.selLayer = 0; P.render(); } return 1;`);
  await clicaEm(`document.getElementById('btnCam')`); await wait(800);
  const camBts = await ev(`return [...document.querySelectorAll('.camDlg .camEscolha button')].map(b => b.textContent);`);
  confere('◉ Câmera: pergunta qual câmera (as do PC e o celular)', camBts.length >= 2 && camBts.includes('Celular (câmera)…'), JSON.stringify(camBts));
  await clicaEm(`(() => { const bs = [...document.querySelectorAll('.camDlg .camEscolha button')]; return bs.find(b => b.textContent !== 'Celular (câmera)…'); })()`);
  const temCam = await espera(() => ev(`const c = S.layers[0].clips[1]; return !!(c && c.kind === 'camera' && S.layers[0].on === 1);`), 15000);
  const camObs = await ev(`return S.layers[0].clips.map(c => c ? c.kind : '-').join(',') + ' on=' + S.layers[0].on + ' tab=' + P.panels.tab + ' toast=' + document.getElementById('toast').textContent;`);
  confere('◉ Câmera: a câmera entra na casa vazia seguinte, no ar, com o painel do clipe aberto', temCam && await ev(`return P.panels.tab === 'clip' && [...document.querySelectorAll('.prow .pl')].some(x => x.textContent.includes('Espelhar')) && [...document.querySelectorAll('.prow .pl')].some(x => x.textContent.includes('Cortar esquerda'));`) === true, camObs);
  confere('painel da câmera sem o Seguir rosto', await ev(`return ![...document.querySelectorAll('.phead, .prow .pl')].some(x => x.textContent.includes('Seguir rosto'));`) === true);
  await clicaEm(`[...document.querySelectorAll('.prow')].find(r => r.querySelector('.pl') && r.querySelector('.pl').textContent.trim() === 'Espelhar').querySelector('.ck')`);
  const k1 = await ev(`const c = S.layers[0].clips[1]; c.corte.l = 10; c.corte.b = 20; return { esp: !!c.espelho, k: P.engine.cropOf(c) };`);
  confere('Espelhar (clique) e Cortar: o motor desenha o pedaço cortado e virado', k1.esp && k1.k && k1.k.m === true && Math.abs(k1.k.x - 0.1) < 1e-6 && Math.abs(k1.k.w - 0.9) < 1e-6 && Math.abs(k1.k.h - 0.8) < 1e-6, JSON.stringify(k1));
  confere('Espelhar e Cortar vão para a composição salva', /"espelho":true/.test(await ev(`await P.comps.save('cam-teste'); return await D.comps.load('cam-teste');`)) && /"corte":\{"l":10,"r":0,"t":0,"b":20\}/.test(await ev(`return await D.comps.load('cam-teste');`)));
  await ev(`for (const L of S.layers) for (let i = 0; i < L.clips.length; i++) if (L.clips[i] && L.clips[i].kind === 'camera') P.clearCell(S.layers.indexOf(L), i); return 1;`).catch(() => 0);

  await ev(`P.comps.open('algodao-teste', false); return 1;`);
  const viu = await espera(() => ev(`return [...document.querySelectorAll('.dlgOver')].some(d => d.textContent.includes('Esta composição usa coisas que o Algodão-doce não carrega'));`), 8000);
  const lista = await ev(`return [...document.querySelectorAll('.algoLista li')].map(l => l.textContent);`);
  confere('abrir composição: o diálogo lista o que fica de fora', viu && lista.some(t => /não aparecem \(limite de 4 camadas\)/.test(t)) && lista.some(t => t.startsWith('Background Removal')) && lista.some(t => t.startsWith('Trails')), JSON.stringify(lista));
  confere('abrir composição: as 2 camadas de cima ficam fora (marcadas e apagadas na grade), nada sai do arquivo', await ev(`return S.layers.length === 6 && S.layers.filter(L => L._algoFora).length === 2 && S.layers[0]._algoFora && S.layers[1]._algoFora && !S.layers[5]._algoFora && document.querySelectorAll('.algoFora').length === 2 && S.layers[5].fx.length === 2;`) === true);
  await wait(3000);
  confere('Algodão-doce: o recorte não sobe nem com o Background Removal na composição', await ev(`return !P.seg.worker && P.engine.foraFx.has('backgroundremoval') && P.engine.foraFx.has('trails');`) === true);

  await clicaEm(`[...document.querySelectorAll('.dlgOver button')].find(b => b.textContent === 'Reabrir no modo normal')`); solta();
  await wait(4000);   // o programa fecha e abre de novo pelo app.relaunch
  await liga();
  await espera(() => ev(`return S.name === 'algodao-teste';`), 10000);
  confere('"Reabrir no modo normal": volta sem o selo e com a mesma composição inteira', await ev(`return !document.querySelector('.algoSelo') && !D.algodao && S.name === 'algodao-teste' && S.layers.length === 6 && !S.layers.some(L => L._algoFora) && S.layers[5].fx.length === 2;`) === true, await ev(`return S.name + ' · ' + S.layers.length + ' camadas';`));
  confere('no normal, o Background Removal da composição sobe o recorte', await espera(() => ev(`return !!P.seg.worker;`), 6000));
} catch (e) { confere('a bateria rodou até o fim', false, String(e && e.message || e)); }
solta(); mata(); await wait(1500);
fs.rmSync(UD, { recursive: true, force: true });
console.log(`${ok} OK, ${ruim} falha(s)`); process.exit(ruim ? 1 : 0);
