// Confere a maquete adesivos-camera-mockup.html (plano 21-01) com mouse de verdade pelo CDP (Input.dispatchMouseEvent),
// num Chrome sem janela (--headless=new): nada aparece na tela. Uso: node tools/adesivos/maquete-check.mjs
import { spawn } from 'node:child_process';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os'; import { fileURLToPath, pathToFileURL } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(f => fs.existsSync(f));
const PORTA = 9444, ud = fs.mkdtempSync(path.join(os.tmpdir(), 'adesivos-ud-'));
const pr = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORTA, '--user-data-dir=' + ud, '--window-size=1400,900', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const fim = (c) => { try { pr.kill(); } catch { } setTimeout(() => { try { fs.rmSync(ud, { recursive: true, force: true }); } catch { } process.exit(c); }, 800); };
let pages = null;
for (let i = 0; i < 50 && !pages; i++) { try { pages = await (await fetch(`http://127.0.0.1:${PORTA}/json`)).json(); } catch { await new Promise(r => setTimeout(r, 200)); } }
const page = pages.find(p => p.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const waits = new Map(), eventos = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && waits.has(d.id)) { waits.get(d.id)(d); waits.delete(d.id); } else if (d.method) eventos.push(d); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; waits.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const centro = (sel) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; e.scrollIntoView({block:'center'}); const r=e.getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2, r.left, r.width]})()`);
const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'mouse', ...extra });
async function clica(sel) { const c = await centro(sel); if (!c) throw new Error('não achei ' + sel); await mouse('mouseMoved', c[0], c[1], { buttons: 0 }); await mouse('mousePressed', c[0], c[1]); await mouse('mouseReleased', c[0], c[1]); await espera(80); }
async function arrasta(x0, y0, x1, y1) { await mouse('mouseMoved', x0, y0, { buttons: 0 }); await mouse('mousePressed', x0, y0); for (let k = 1; k <= 8; k++) { await mouse('mouseMoved', x0 + (x1 - x0) * k / 8, y0 + (y1 - y0) * k / 8); await espera(20); } await mouse('mouseReleased', x1, y1); await espera(100); }
let falhas = 0, n = 0;
const ok = (nome, cond, info = '') => { n++; if (!cond) falhas++; console.log((cond ? 'OK   ' : 'FALHA') + ' ' + nome + (info ? '  — ' + info : '')); };
// cor do canvas no ponto (em pixels do canvas 960×540) de um lugar da cena, lida no mesmo quadro em que foi desenhada
const corEm = (lugar) => ev(`new Promise(r=>requestAnimationFrame(()=>{const c=window.__cena.P[${JSON.stringify(lugar)}]; const d=document.getElementById('cv').getContext('2d').getImageData(Math.round(c.x),Math.round(c.y),1,1).data; r([d[0],d[1],d[2]])}))`);
const nomes = () => ev(`__estado.adesivos.map(a=>a.nome)`);

try {
  await send('Page.enable'); await send('Runtime.enable'); await send('Page.setInterceptFileChooserDialog', { enabled: true });
  await send('Page.navigate', { url: pathToFileURL(path.join(raiz, 'adesivos-camera-mockup.html')).href }); await espera(1200);
  ok('abre com dois adesivos (Chapéu na frente, Óculos)', JSON.stringify(await nomes()) === '["Chapéu","Óculos"]', JSON.stringify(await nomes()));

  // Exemplos ▾ → Estrela (entra no topo da lista e fica selecionada)
  await clica('#bEx'); await clica('#menuEx button[data-i="4"]');
  ok('Exemplos › Estrela entra no topo', (await nomes())[0] === 'Estrela', JSON.stringify(await nomes()));
  ok('a Estrela nasce presa na mão direita', await ev(`__estado.adesivos[0].preso`) === 'maoD');

  // preso em: Cara
  await clica('#segPreso button[data-v="cara"]');
  ok('"Preso em › Cara" muda o adesivo e a lista', await ev(`__estado.adesivos[0].preso==='cara' && document.querySelector('#lista li .preso').textContent==='Cara'`));

  // Tamanho: clique a ~75% do trilho
  const t = await centro('#ajuste input[data-k="tam"]'); await mouse('mouseMoved', t[2] + t[3] * 0.75, t[1], { buttons: 0 }); await mouse('mousePressed', t[2] + t[3] * 0.75, t[1]); await mouse('mouseReleased', t[2] + t[3] * 0.75, t[1]); await espera(80);
  const tam = await ev(`__estado.adesivos[0].tam`); ok('Tamanho pelo trilho muda o adesivo', tam > 2.5 && tam < 3.3, tam.toFixed(2) + '×');
  // de volta a 1× (25% do trilho ≈ 1,15×) para a prova de ordem
  await mouse('mousePressed', t[2] + t[3] * 0.21, t[1]); await mouse('mouseReleased', t[2] + t[3] * 0.21, t[1]); await espera(80);
  // a Estrela nasce 0,2 acima do ponto; "Para cima" no meio do trilho a põe no centro da cara
  const dyE = await centro('#ajuste input[data-k="dy"]'); await mouse('mousePressed', dyE[2] + dyE[3] * 0.5, dyE[1]); await mouse('mouseReleased', dyE[2] + dyE[3] * 0.5, dyE[1]); await espera(80);

  // Chapéu também na cara, sem subir: a Estrela (amarela) está na frente → cor amarela no centro da cara
  await clica('#lista li:nth-child(2) .nome');
  ok('clicar na linha seleciona o Chapéu', await ev(`__estado.adesivos.find(a=>a.id===__estado.sel).nome`) === 'Chapéu');
  const dy = await centro('#ajuste input[data-k="dy"]'); await mouse('mousePressed', dy[2] + dy[3] * 0.5, dy[1]); await mouse('mouseReleased', dy[2] + dy[3] * 0.5, dy[1]); await espera(80);
  ok('"Para cima" no meio do trilho põe o Chapéu na altura da cara', Math.abs(await ev(`__estado.adesivos[1].dy`)) < 0.1);
  await espera(150);
  let c = await corEm('cara'); ok('Estrela em cima da lista = desenhada na frente (amarelo no centro da cara)', c[0] > 200 && c[1] > 160 && c[2] < 110, c.join(','));

  // arrastar a Estrela (1ª) para baixo do Chapéu (2ª) pela ⋮⋮
  const p1 = await centro('#lista li:nth-child(1) .pega'), p2 = await centro('#lista li:nth-child(2)');
  await arrasta(p1[0], p1[1], p1[0], p2[1] + 8);
  ok('arrastar pela ⋮⋮ troca a ordem', JSON.stringify(await nomes()) === '["Chapéu","Estrela","Óculos"]', JSON.stringify(await nomes()));
  await espera(150); c = await corEm('cara');
  ok('depois de arrastar, o Chapéu fica na frente (azul no centro da cara)', c[2] > 150 && c[0] < 100, c.join(','));

  // olho: esconder o Chapéu → a Estrela aparece de novo
  await clica('#lista li:nth-child(1) .olho'); await espera(150); c = await corEm('cara');
  ok('👁 esconde o Chapéu e a Estrela aparece', (await ev(`__estado.adesivos[0].visivel`)) === false && c[0] > 200 && c[2] < 110, c.join(','));

  await clica('#pontos'); ok('"Mostrar os pontos" liga a marcação', await ev(`__estado.pontos`) === true);

  // + PNG com um arquivo de verdade
  eventos.length = 0; await clica('#bPng'); await espera(300);
  const fc = eventos.find(e => e.method === 'Page.fileChooserOpened');
  ok('+ PNG abre o seletor de arquivo', !!fc);
  if (fc) {
    await send('DOM.setFileInputFiles', { files: [path.join(raiz, 'tools', 'compare', 'clips', 'alfa.png')], backendNodeId: fc.params.backendNodeId }); await espera(400);
    ok('o PNG escolhido entra no topo, preso na cara', await ev(`__estado.adesivos[0].nome==='alfa' && __estado.adesivos[0].preso==='cara'`), JSON.stringify(await nomes()));
  }

  // ✕ tira
  const antes = (await nomes()).length; await clica('#lista li:nth-child(1) .tira');
  ok('✕ tira o adesivo', (await nomes()).length === antes - 1);

  // Gira junto / Se perder o ponto
  await clica('#lista li:nth-child(1) .nome'); await clica('#ajuste .seg[data-k="gira"] button[data-v="0"]'); await clica('#ajuste .seg[data-k="perde"] button[data-v="hora"]');
  ok('"Gira junto: Não" e "Some na hora" ficam no adesivo', await ev(`(()=>{const a=__estado.adesivos.find(x=>x.id===__estado.sel); return a.gira==='0' && a.perde==='hora'})()`));

  // abas de onde mora
  for (const [k, txt] of [['efeito', 'Efeito'], ['fonte', 'Fonte'], ['camera', 'Câmera']]) {
    await clica(`#abas button[data-onde="${k}"]`);
    ok(`aba "${k}" muda o painel`, await ev(`__estado.onde===${JSON.stringify(k)} && document.getElementById('cab').textContent.startsWith(${JSON.stringify(txt)})`));
  }
  // desligar Adesivos
  await clica('#liga'); ok('desligar "Adesivos" apaga os controles', await ev(`!__estado.ligado && document.getElementById('ctl').classList.contains('off')`));
  const erros = eventos.filter(e => e.method === 'Runtime.exceptionThrown').length; ok('nenhuma exceção na página', erros === 0);
} catch (e) { falhas++; console.log('FALHA', e.message); }
console.log(`\n${n - falhas + (falhas && n === 0 ? 0 : 0)}/${n} verificações passaram` + (falhas ? ' — REPROVADO' : ' — APROVADO'));
fim(falhas ? 1 : 0);
