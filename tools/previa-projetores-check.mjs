// Composição reta e Prévia com os projetores montados (planos 12-25 e 12-33), com cliques de verdade (CDP Input).
// Programa recém-aberto: node tools/compare/abre-dev.mjs 9333.   Uso: node tools/previa-projetores-check.mjs [foto.png]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const base = 'http://127.0.0.1:' + (process.env.PROJ_CDP || 9333), wait = (ms) => new Promise(r => setTimeout(r, ms));
const HERE = path.dirname(fileURLToPath(import.meta.url));
const A = path.join(HERE, 'compare', 'clips', 'mixA.png').replace(/\\/g, '/'), B = path.join(HERE, 'compare', 'clips', 'mixB.png').replace(/\\/g, '/');
const pg = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz');
const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, W = ms => new Promise(r => setTimeout(r, ms)); ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
let ok = 0, ruim = 0; const confere = (nome, passou, obs = '') => { passou ? ok++ : ruim++; console.log((passou ? 'OK    ' : 'FALHA ') + nome + (obs !== '' ? '  [' + obs + ']' : '')); };
const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', ...extra });
const clica = async (x, y, n = 1) => { await mouse('mouseMoved', x, y, { button: 'none' }); await mouse('mousePressed', x, y, { buttons: 1, clickCount: n }); await mouse('mouseReleased', x, y, { clickCount: n }); await wait(300); };
const centro = (sel) => ev(`const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`);
const caixa = (sel) => ev(`const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height };`);
// cor média de um quadradinho (fração do quadro) da montagem de um quadro, ou de um canvas qualquer
const PIX = `const pix = (c, fx, fy) => { const t = document.createElement('canvas'); t.width = t.height = 1; const g = t.getContext('2d'); g.drawImage(c, fx * c.width - 3, fy * c.height - 3, 6, 6, 0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const mont = (q) => document.querySelector('#' + q + ' .mont canvas'); const dif = (a, b) => (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 3;`;

try {
  const li = await ev(`for (const d of document.querySelectorAll('.dlgOver')) d.remove(); const li = S.layers.length - 1, L = S.layers[li];
    await P.putPath(li, 1, ${JSON.stringify(A)}, 'mixA.png'); await P.putPath(li, 2, ${JSON.stringify(B)}, 'mixB.png');
    for (const X of S.layers) { X.fx = []; X.blend = 'alpha'; X.opacity = 1; X.transition = 0; } S.pv = null;
    const M = P.M, a = M.mkScreen('Cima', { w: 1920, h: 1080 }), b = M.mkScreen('Baixo', { w: 1920, h: 1080 });
    a.items.push(M.mkSlice('s', { x: 0, y: 0, w: 1920, h: 640 }, { x: 0, y: 0, w: 1920, h: 1080 }));
    b.items.push(M.mkSlice('s', { x: 0, y: 440, w: 1920, h: 640 }, { x: 0, y: 0, w: 1920, h: 1080 }));
    a.w = b.w = 1920; a.h = b.h = 640; a.items[0] = M.mkSlice('s', { x: 0, y: 0, w: 1920, h: 640 }, { x: 0, y: 0, w: 1920, h: 640 }); b.items[0] = M.mkSlice('s', { x: 0, y: 440, w: 1920, h: 640 }, { x: 0, y: 0, w: 1920, h: 640 });
    P.setScreens([a, b]); P.trigger(li, 1); P.render(); await W(1200); return li;`);
  const q = await ev(`return { velho: !!document.querySelector('#projView'), comp: document.querySelector('#outScr').getBoundingClientRect().y, prev: document.querySelector('#prevScr').getBoundingClientRect().y,
    div: !!document.querySelector('#splitPrev'), nomes: [...document.querySelectorAll('.mtela button')].map(b => b.textContent), lista: !!document.querySelector('#scrList select.dev'), compMont: document.querySelector('#outScr').classList.contains('montado') };`);
  confere('o quadro Projetores não existe mais', !q.velho);
  confere('Composição em cima, Prévia embaixo, com a divisória e a lista de telas', q.comp < q.prev && q.div && q.lista);
  confere('só a Prévia mostra as telas montadas; vazia, mostra o que está no ar', q.nomes.length === 2 && q.nomes.every(n => /no ar|fechada/.test(n)) && !q.compMont, q.nomes.join(', '));
  const pos = await ev(`return [...document.querySelectorAll('#prevScr .mtela')].map(e => [e.style.left, e.style.top, e.style.width, e.style.height].map(v => Math.round(parseFloat(v))).join(' '));`);
  confere('uma tela em cima da outra, com a sobreposição', pos[0] === '0 0 100 59' && pos[1] === '0 41 100 59', pos.join(' | '));
  // fora da sobreposição, a Prévia vazia (o ar montado) é a mesma imagem da Composição reta (as telas pegam 1:1)
  const comp = await ev(`${PIX} const m = document.querySelector('#outScr > canvas'); const d = []; for (const fy of [0.15, 0.3, 0.7, 0.85]) for (const fx of [0.1, 0.35, 0.6, 0.9]) d.push(dif(pix(mont('prevScr'), fx, fy), pix(m, fx, fy))); return { d: d.reduce((a, b) => a + b) / d.length, vis: getComputedStyle(m).visibility };`);
  confere('Composição reta à vista e a Prévia vazia mostra o ar montado nas telas', comp.vis === 'visible' && comp.d <= 4, 'diferença média ' + comp.d.toFixed(2));
  const antes = await ev(`${PIX} return [pix(S.screens[0].cv, 0.3, 0.3)];`);
  // clica no nome do clipe: Prévia nas telas, sem mexer no ar
  const nm = await ev(`const c = document.querySelector('#grid .cell[data-layer="${li}"][data-col="2"] .nm'); c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`);
  await clica(...nm); await wait(900);
  const pv = await ev(`${PIX} const p = document.createElement('img'); p.src = P.state.layers[${li}].clips[2].url || '';
    const m = document.querySelector('#outScr > canvas'), r = document.querySelector('#prevScr > canvas'); const d = [], e = []; for (const fy of [0.15, 0.3, 0.7, 0.85]) for (const fx of [0.1, 0.35, 0.6, 0.9]) { d.push(dif(pix(mont('prevScr'), fx, fy), pix(r, fx, fy))); e.push(dif(pix(mont('prevScr'), fx, fy), pix(m, fx, fy))); }
    return { igual: d.reduce((a, b) => a + b) / d.length, outro: e.reduce((a, b) => a + b) / e.length, ar: S.layers[${li}].on };`);
  confere('clicar no nome mostra o clipe nas telas da Prévia', pv.igual <= 4 && pv.outro > 8, `igual ao clipe ${pv.igual.toFixed(2)}, difere do ar ${pv.outro.toFixed(2)}`);
  const depois = await ev(`${PIX} return pix(S.screens[0].cv, 0.3, 0.3);`);
  confere('e não muda nada do que está no ar', pv.ar === 1 && depois.every((v, i) => Math.abs(v - antes[0][i]) < 4), antes[0].join(',') + ' / ' + depois.join(','));
  if (process.argv[2]) { const s = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(process.argv[2], Buffer.from(s.result.data, 'base64')); }
  // projetor em pé que o Windows vê deitado: o giro é desfeito na montagem
  const pe = await ev(`${PIX} const M = P.M, a = M.mkScreen('Pe', { w: 1920, h: 1080 }); const sl = M.mkSlice('s', { x: 656, y: 0, w: 608, h: 1080 }, { x: 420, y: -420, w: 1080, h: 1920 }); M.rotateOut(sl, 90); a.items.push(sl); P.setScreens([a]); S.pv = null; P.render(); await W(900);
    const m = document.querySelector('#outScr > canvas'), d = []; for (const fy of [0.15, 0.5, 0.85]) for (const fx of [0.4, 0.5, 0.6]) d.push(dif(pix(mont('prevScr'), fx, fy), pix(m, fx, fy))); return { d: d.reduce((a, b) => a + b) / d.length, reta: !document.querySelector('#outScr').classList.contains('montado') };`);
  confere('projetor em pé aparece em pé na Prévia; a Composição continua reta', pe.d <= 5 && pe.reta, 'diferença média ' + pe.d.toFixed(2));
  await clica(...await centro('#prevScr .mtela button'));
  confere('clicar no nome da tela abre a Saída avançada nela', await ev(`return P.ao.open && P.ao.curScreen().name === 'Pe';`));
  await ev(`P.ao.close ? P.ao.close() : 0; return 1;`); const c = await centro('#aoCancel'); if (c && await ev(`return P.ao.open;`)) await clica(...c);
  // sem telas: imagem inteira
  const sem = await ev(`P.setScreens([]); P.render(); await W(600); return { m: document.querySelector('#outScr').classList.contains('montado'), vis: getComputedStyle(document.querySelector('#outScr > canvas')).visibility };`);
  confere('sem nenhuma tela, a Composição mostra a imagem inteira', !sem.m && sem.vis === 'visible');
  await ev(`P.setScreens(P.M.defaultScreens(S.settings.w, S.settings.h)); P.render(); await W(600); return 1;`);
  // divisória
  const h0 = await caixa('#outScr'), d = await centro('#splitPrev');
  await mouse('mousePressed', d[0], d[1], { buttons: 1, clickCount: 1 }); await mouse('mouseMoved', d[0], d[1] + 80, { buttons: 1 }); await mouse('mouseReleased', d[0], d[1] + 80, { clickCount: 1 }); await wait(500);
  const h1 = await caixa('#outScr'), p1 = await caixa('#prevScr');
  confere('arrastar a divisória para baixo move a divisão entre os dois', h1.h > p1.h + 40, `${Math.round(h0.h)} → ${Math.round(h1.h)} e Prévia ${Math.round(p1.h)}`);
  const g = await ev(`return ((await window.projDesktop.prefs.get()).sizes || {}).splitPrev;`);
  confere('a divisão fica guardada nas preferências', g > 0.5, g);
  const d2 = await centro('#splitPrev'); await clica(...d2); await clica(d2[0], d2[1], 2); await wait(400);
  const h2 = await caixa('#outScr'), p2 = await caixa('#prevScr');
  confere('duplo clique volta ao padrão (os dois iguais)', Math.abs(h2.h - p2.h) <= 3, `${Math.round(h2.h)} e ${Math.round(p2.h)}`);
  // duas saídas nos projetores: ritmo
  const n = await ev(`const mon = (await window.projDesktop.displays()).filter(d => !d.primary); if (mon.length < 2) return 0; const M = P.M;
    P.setScreens(mon.slice(0, 2).map((d, i) => { const sc = M.mkScreen('Projetor ' + (i + 1), { device: d.id, w: d.w, h: d.h }); sc.items.push(M.mkSlice('s', { x: i * 840, y: 0, w: 1080, h: 1080 }, { x: 0, y: 0, w: d.w, h: d.h })); return sc; })); P.openOutputs(); await W(3000); return 2;`);
  if (!n) confere('preciso de dois projetores ligados para medir o ritmo', false);
  else {
    const r = await ev(`S.pv = null; P.render(); const ctx = document.querySelector('#prevScr .mont canvas').getContext('2d'); let c = 0; const o = ctx.drawImage; let preto = 0; const orig = ctx.fillRect; ctx.fillRect = function (...a) { c++; return orig.apply(this, a); };
      const f0 = P.frames(); await W(5000); ctx.fillRect = orig; return { qps: (P.frames() - f0) / 5, quadro: c / 5 };`);
    confere('com as duas saídas, o motor fica em 28 qps ou mais', r.qps >= 28, r.qps.toFixed(1) + ' qps');
    confere('a Prévia vazia (ar montado) atualiza a 8 quadros/s ou mais', r.quadro >= 8, r.quadro.toFixed(1) + ' por segundo');
    await clica(...await centro('#btnOut')); await wait(800);
  }
  confere('sem erro no console do programa', !(await ev(`return (window.__erros || []).length;`)));
} catch (e) { confere('a bateria rodou até o fim', false, String(e && e.message || e)); }
console.log(`${ok} OK, ${ruim} falha(s)`); ws.close(); process.exit(ruim ? 1 : 0);
