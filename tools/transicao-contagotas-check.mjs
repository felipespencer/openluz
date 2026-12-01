// Barrinha da transição na camada e conta-gotas do Chroma Key (plano 12-23), com cliques de verdade (CDP Input):
// - trocar de clipe com T = 2 s mostra a barrinha na casa que entra (e apaga a que sai), que enche e some no fim; com T = 0 não aparece;
// - no efeito ChromaKey, clicar no conta-gotas e depois no verde do quadro Composição muda a Matiz da chave para o verde;
// - no modo de mistura Chroma Key da camada, o conta-gotas muda a cor da mistura; Esc cancela sem mudar nada.
// Programa recém-aberto: node tools/compare/abre-dev.mjs 9333.   Uso: node tools/transicao-contagotas-check.mjs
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
const clica = async (x, y) => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); await wait(250); };
const tecla = async (key, code) => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: 27 }); await wait(200); };
const barra = (li) => ev(`const ps = [...document.querySelectorAll('#grid .cell[data-layer="${li}"] .ptrans')], p = ps[0], sai = document.querySelector('#grid .cell[data-layer="${li}"].saindo');
  return { vis: !!p && p.offsetParent !== null && p.getBoundingClientRect().height > 2, n: ps.length, col: p ? +p.closest('.cell').dataset.col : -1, w: p ? parseFloat(p.firstChild.style.width) || 0 : 0, sai: sai ? +sai.dataset.col : -1 };`);
// o botão do conta-gotas do painel esquerdo, na tela
const posGota = (n = 0) => ev(`const b = [...document.querySelectorAll('#leftPan .gotaBtn')][${n}]; if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`);
// um ponto do quadro Composição sobre a faixa verde pura (0, 255, 0) da mixA (x de 840 a 960 em 1920)
const posVerde = () => ev(`const c = document.querySelector('#outScr canvas'), r = c.getBoundingClientRect(), s = Math.min(r.width / c.width, r.height / c.height), ox = r.left + (r.width - c.width * s) / 2, oy = r.top + (r.height - c.height * s) / 2; return [ox + 900 / 1920 * c.width * s, oy + 0.3 * c.height * s];`);

try {
  const li = await ev(`for (const d of document.querySelectorAll('.dlgOver')) d.remove(); const n = S.layers.length, li = n - 1, L = S.layers[li];
    await P.putPath(li, 1, ${JSON.stringify(A)}, 'mixA.png'); await P.putPath(li, 2, ${JSON.stringify(B)}, 'mixB.png');
    for (const X of S.layers) { X.fx = []; X.blend = 'alpha'; X.opacity = 1; } L.transition = 0; P.trigger(li, 1); S.selLayer = li; P.panels.tab = 'layer'; P.render(); await W(900); return li;`);
  // barrinha
  let b = await barra(li);
  confere('sem transição não há barrinha nem casa apagada', !b.vis && b.sai < 0, JSON.stringify(b));
  await ev(`S.layers[${li}].transition = 2; P.render(); await W(300); return 1;`);
  const cel = await ev(`const c = document.querySelector('#grid .cell[data-layer="${li}"][data-col="2"]'); c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * 0.3];`);
  await clica(...cel);
  await wait(300); const b1 = await barra(li); await wait(800); const b2 = await barra(li);
  confere('clicar no clipe com T = 2 s mostra uma barrinha só, na casa que entra', b1.vis && b1.n === 1 && b1.col === 2, JSON.stringify(b1));
  confere('a casa do clipe que sai fica apagada', b1.sai === 1, JSON.stringify(b1));
  confere('a barrinha enche com o tempo', b2.w > b1.w + 20, `${b1.w.toFixed(0)} % → ${b2.w.toFixed(0)} %`);
  await ev(`P.render(); await W(100); return 1;`); const b3 = await barra(li);
  confere('refazer a grade no meio não perde a barrinha', b3.vis && b3.col === 2 && b3.sai === 1, JSON.stringify(b3));
  await wait(1400); b = await barra(li);
  confere('a barrinha e o contorno apagado somem quando a transição acaba', !b.vis && b.n === 0 && b.sai < 0, JSON.stringify(b));
  await ev(`S.layers[${li}].transition = 0; P.render(); await W(200); return 1;`);
  const cel1 = await ev(`const c = document.querySelector('#grid .cell[data-layer="${li}"][data-col="1"]'); const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * 0.3];`);
  await clica(...cel1); await wait(150); b = await barra(li);
  confere('com T = 0 (corte seco) a barrinha não aparece', !b.vis && b.sai < 0);

  // conta-gotas no efeito ChromaKey da camada (a imagem mixA está no ar)
  await ev(`const d = P.EFFECTS.find(e => e.id === 'chromakey'); const params = {}; for (const p of d.params) params[p.key] = p.def; params.keyhue = 0.9;
    S.layers[${li}].fx = [{ id: 'chromakey', params, bypass: false, anim: {} }]; S.selLayer = ${li}; P.panels.tab = 'layer'; P.render(); await W(600); return 1;`);
  let pgota = await posGota(0);
  confere('o efeito ChromaKey mostra o conta-gotas', !!pgota);
  if (pgota) await clica(...pgota);
  confere('clicar no conta-gotas arma a mira', await ev(`return document.body.classList.contains('gota');`));
  // a imagem sem o efeito para achar o verde: o efeito tira o verde só depois de pegar a cor; com matiz 0,9 o verde continua lá
  await clica(...await posVerde());
  const kh = await ev(`return S.layers[${li}].fx[0].params.keyhue;`);
  confere('clicar no verde da Composição põe a Matiz da chave no verde (1/3)', Math.abs(kh - 1 / 3) < 0.02, kh.toFixed(3));
  confere('a mira desarma depois de pegar', !(await ev(`return document.body.classList.contains('gota');`)));
  // segunda vez: a chave já tira o verde da tela; o conta-gotas tem de ler a imagem antes da chave e pegar o verde de novo
  await clica(...await posGota(0)); await clica(...await posVerde()); await new Promise(r => setTimeout(r, 400));
  const kh2 = await ev(`return { kh: S.layers[${li}].fx[0].params.keyhue, by: S.layers[${li}].fx[0].bypass };`);
  confere('pegar de novo, com o verde já tirado pela chave, ainda pega o verde', Math.abs(kh2.kh - 1 / 3) < 0.02 && kh2.by === false, JSON.stringify(kh2));
  // Prévia vazia: o clique não pega o preto e a mira continua armada
  await ev(`S.pv = null; P.render(); await W(300); return 1;`);
  await clica(...await posGota(0));
  { const pv = await ev(`const c = document.querySelector('#prevScr'), r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`); await clica(...pv); }
  const vz = await ev(`return { kh: S.layers[${li}].fx[0].params.keyhue, gota: document.body.classList.contains('gota'), toast: document.getElementById('toast').textContent };`);
  confere('clicar na Prévia vazia não muda a chave e a mira continua armada', Math.abs(vz.kh - 1 / 3) < 0.02 && vz.gota && /vazia/.test(vz.toast), JSON.stringify(vz));
  await tecla('Escape', 'Escape');
  // Esc cancela
  pgota = await posGota(0); await clica(...pgota); await tecla('Escape', 'Escape');
  const ainda = await ev(`return { gota: document.body.classList.contains('gota'), on: S.layers[${li}].on, kh: S.layers[${li}].fx[0].params.keyhue };`);
  confere('Esc cancela o conta-gotas sem tirar a camada do ar nem mudar a cor', !ainda.gota && ainda.on === 1 && Math.abs(ainda.kh - kh) < 1e-6, JSON.stringify(ainda));

  // conta-gotas no modo de mistura Chroma Key: a camada de cima (mixB) sobre a mixA; pega o verde da Composição
  await ev(`const L = S.layers[${li}]; L.fx = []; const T = S.layers[${li} - 1]; await P.putPath(${li} - 1, 1, ${JSON.stringify(B)}, 'mixB.png'); P.trigger(${li} - 1, 1);
    T.blend = 'chromakey'; T.blendOpt = { color: '#000000' }; T.opacity = 1; S.selLayer = ${li} - 1; P.panels.tab = 'layer'; P.render(); await W(700); return 1;`);
  // o verde puro da mixA aparece na Composição pelo quarto transparente da mixB, embaixo à direita? não: a faixa verde está em x 840–960,
  // onde a mixB está meio transparente; pega em y 0,3 (faixa cinza da mixB). Para ter verde certo, a camada de cima sai do ar só para pegar
  await ev(`S.layers[${li} - 1].bypass = true; P.render(); await W(300); return 1;`);
  pgota = await posGota(0);
  confere('o modo de mistura Chroma Key mostra o conta-gotas', !!pgota);
  if (pgota) { await clica(...pgota); await clica(...await posVerde()); }
  const cor = await ev(`const T = S.layers[${li} - 1]; T.bypass = false; P.render(); return T.blendOpt.color;`);
  confere('o conta-gotas da mistura pega o verde (#00ff00)', /^#00f[ef]0[01]$/i.test(cor), cor);
  const erros = await ev(`return (window.__erros || []).length;`);
  confere('sem erro no console do programa', !erros, erros);
} catch (e) { confere('a bateria rodou até o fim', false, String(e && e.message || e)); }
await ev(`document.body.classList.remove('gota'); for (const L of S.layers) { L.fx = []; L.blend = 'alpha'; L.bypass = false; L.transition = 0; } P.render(); return 1;`).catch(() => { });
console.log(`${ok} OK, ${ruim} falha(s)`); ws.close(); process.exit(ruim ? 1 : 0);
