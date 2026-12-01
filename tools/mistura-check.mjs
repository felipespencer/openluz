// Modos de mistura entre camadas (plano 02-14), no programa de verdade e com os projetores ligados:
// - escolher o modo pelos botões "Rápidos" do painel da camada, com clique de verdade (CDP Input), muda o modo da camada;
// - a cor de pontos conhecidos bate com a foto do Resolume 7.29 (tools/compare/saida/mix/R-*.png, sondas/mistura.py);
// - na camada a mistura é cheia em 100 % (decisão do Felipe, 2026-11-30): o fader em k bate com a foto "50" (ou, nos
//   modos sem "50", 100 % bate com a foto do Resolume em 50 %);
// - grupo com modo de mistura e transição entre clipes com modo usam a conta certa;
// - com as saídas abertas nos projetores o motor segue perto de 30 qps e as saídas mostram a imagem.
// Programa recém-aberto: node tools/compare/abre-dev.mjs 9333.   Uso: node tools/mistura-check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const base = 'http://127.0.0.1:' + (process.env.PROJ_CDP || 9333), wait = (ms) => new Promise(r => setTimeout(r, ms));
const HERE = path.dirname(fileURLToPath(import.meta.url)), MIX = path.join(HERE, 'compare', 'saida', 'mix');
const A = path.join(HERE, 'compare', 'clips', 'mixA.png').replace(/\\/g, '/'), B = path.join(HERE, 'compare', 'clips', 'mixB.png').replace(/\\/g, '/');
const pg = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz');
const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, W = ms => new Promise(r => setTimeout(r, ms)); ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
let ok = 0, ruim = 0; const confere = (nome, passou, obs = '') => { passou ? ok++ : ruim++; console.log((passou ? 'OK    ' : 'FALHA ') + nome + (obs !== '' ? '  [' + obs + ']' : '')); };
const clica = async (x, y) => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); await wait(250); };
// pontos de prova (x, y em 1920 × 1080): faixas opacas, meio transparentes e transparentes da camada de cima
const PONTOS = [[60, 60], [700, 300], [300, 540], [1000, 540], [1200, 300], [1500, 900], [1800, 700], [900, 1000]];
const fotoR = (nome) => {
  const arq = path.join(MIX, `R-${nome}.png`); if (!fs.existsSync(arq)) return null;
  return JSON.parse(execFileSync('py', ['-c', `from PIL import Image; import json; im=Image.open(r'${arq}').convert('RGB'); print(json.dumps([list(im.getpixel((x,y))) for x,y in ${JSON.stringify(PONTOS)}]))`]).toString());
};
const lePontos = () => ev(`P.render(); await W(300); const E = P.engine.canvas, q = document.createElement('canvas'); q.width = 1920; q.height = 1080; const g = q.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1920, 1080); g.drawImage(E, 0, 0, 1920, 1080);
  return ${JSON.stringify(PONTOS)}.map(([x, y]) => [...g.getImageData(x, y, 1, 1).data.slice(0, 3)]);`);
const dif = (a, b) => Math.max(...a.flatMap((p, i) => p.map((v, k) => Math.abs(v - b[i][k]))));
const qpsMotor = () => ev(`const f0 = P.frames(), t0 = performance.now(); await W(3000); return (P.frames() - f0) / ((performance.now() - t0) / 1000);`);

try {
  const n = await ev(`for (const d of document.querySelectorAll('.dlgOver')) d.remove(); const n = S.layers.length;
    await P.putPath(n - 1, 1, ${JSON.stringify(A)}, 'mixA.png'); P.trigger(n - 1, 1); await P.putPath(n - 2, 1, ${JSON.stringify(B)}, 'mixB.png'); P.trigger(n - 2, 1);
    for (const L of S.layers) { L.fx = []; L.opacity = 1; L.blend = 'alpha'; } S.selLayer = n - 2; P.panels.tab = 'layer'; P.render(); await W(900); return n;`);
  const top = n - 2;
  // o botão "Add" dos Rápidos, clicado de verdade
  const posBotao = (txt) => ev(`const b = [...document.querySelectorAll('#leftPan .seg button')].find(b => b.textContent.trim() === ${JSON.stringify(txt)}); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`);
  let pb = await posBotao('Add');
  confere('o painel da camada mostra os botões Rápidos da mistura', !!pb);
  if (pb) { await clica(...pb); }
  confere('clique de verdade em Add muda o modo da camada', await ev(`return S.layers[${top}].blend;`) === 'add', await ev(`return S.layers[${top}].blend;`));
  // na camada a mistura é cheia em 100 %: Add em k = foto do "50 Add" do Resolume em k
  for (const op of [1, 0.5, 0.25]) {
    await ev(`S.layers[${top}].opacity = ${op}; return 1;`);
    const r = fotoR(`50_Add-${op}`), o = await lePontos();
    confere(`Add em ${op * 100} % mistura no fader inteiro`, r && dif(r, o) <= 2, r ? 'maior diferença ' + dif(r, o) : 'sem foto do Resolume');
  }
  await ev(`S.layers[${top}].opacity = 1; return 1;`);
  const alpha1 = fotoR('Alpha-1'), add1 = await lePontos();
  confere('Add em 100 % NÃO sai igual ao Alpha', alpha1 && dif(alpha1, add1) > 40, alpha1 ? dif(alpha1, add1) : 'sem foto');
  pb = await posBotao('Mult'); if (pb) await clica(...pb);
  confere('clique em Mult muda para Multiply', await ev(`return S.layers[${top}].blend;`) === 'multiply');
  await ev(`S.layers[${top}].opacity = 1; return 1;`);
  let r = fotoR('Multiply-0.5'), o = await lePontos();
  confere('Multiply em 100 % é o Multiply cheio', r && dif(r, o) <= 2, r ? 'maior diferença ' + dif(r, o) : 'sem foto');
  // os demais modos medidos, pelo estado (a lista é longa demais para clicar um a um): [foto do Resolume, opacidade nossa]
  const cheios = { screen: 'Screen', overlay: 'Overlay', subtract: 'Subtract', lighten: 'Lighten', darken: 'Darken', difference: 'Difference', softlight: 'Soft_Light', hardlight: 'Hard_Light', blackandwhite: 'BandW', rgb: null };
  const casos = Object.entries(cheios).filter(([, f]) => f).map(([idm, f]) => [idm, f, 1, `${f}-0.5`]);
  for (const [idm, f] of [['add50', '50_Add'], ['multiply50', '50_Multiply'], ['lumakey', 'Luma_Key'], ['lumakeyi', 'Luma_Key_I'], ['rgb', 'RGB'], ['tocolor', 'to_Color'], ['toblack', 'to_Black']]) for (const op of [1, 0.5]) casos.push([idm, f, op, `${f}-${op}`]);
  for (const [idm, nomeR, op, foto] of casos) {
    await ev(`const L = S.layers[${top}]; L.blend = ${JSON.stringify(idm)}; L.blendOpt = { color: '#000000' }; L.opacity = ${op}; return 1;`);
    r = fotoR(foto); o = await lePontos();
    confere(`${nomeR.replace(/_/g, ' ')} em ${op * 100} % igual à foto ${foto}`, r && dif(r, o) <= 2, r ? 'maior diferença ' + dif(r, o) : 'sem foto');
  }
  // grupo: a camada de cima num grupo com Add em 50 % e a camada em Alpha 100 % = Add em 50 %
  await ev(`const L = S.layers[${top}]; L.blend = 'alpha'; L.opacity = 1; const g = P.newGroup(${top}); g.blend = 'add'; g.opacity = 1; P.render(); await W(400); return 1;`);
  r = fotoR('Add-0.5'); o = await lePontos();
  confere('grupo com Add em 100 % mistura como a camada', r && dif(r, o) <= 2, r ? 'maior diferença ' + dif(r, o) : 'sem foto');
  await ev(`const L = S.layers[${top}]; P.removeGroup(S.groups.find(g => g.id === L.group)); P.render(); await W(300); return 1;`);
  // transição: do clipe mixB para ele mesmo em outra coluna, modo Add, parada na metade (k = 0,5)
  const tr = await ev(`const L = S.layers[${top}]; L.blend = 'alpha'; L.opacity = 1;
    await P.putPath(${top}, 2, ${JSON.stringify(A)}, 'mixA.png'); L.transition = 1000; L.transMode = 'add'; P.trigger(${top}, 2); await W(100);
    if (!L.prev) return 'sem transição'; L.prev.dur = 1e9; L.prev.t0 = P.engine.time - 0.5e9; P.render(); await W(200); return L.prev.mode;`);
  confere('transição entre clipes usa o modo escolhido', tr === 'add', tr);
  await ev(`const L = S.layers[${top}]; L.prev = null; L.transition = 0; P.trigger(${top}, 1); P.render(); await W(300); return 1;`);

  // peso: saídas abertas nos projetores, camada com Add em 50 %
  await ev(`const L = S.layers[${top}]; L.blend = 'add'; L.opacity = 0.5; return 1;`);
  const telas = await ev(`const d = await window.projDesktop.displays(); return d.filter(x => !x.primary).map(x => ({ id: x.id, w: x.w, h: x.h, label: x.label }));`);
  confere('os dois projetores estão ligados', telas.length >= 2, telas.map(t => `${t.label} ${t.w}×${t.h}`).join(' · '));
  await ev(`const d = ${JSON.stringify(telas)}; P.setScreens(d.map((x, i) => { const s = P.M.mkScreen('Projetor ' + (i + 1), { device: x.id, w: x.w, h: x.h }); s.items.push(P.M.mkSlice('Slice ' + (i + 1), { x: 0, y: 0, w: x.w, h: x.h }, { x: 0, y: 0, w: x.w, h: x.h })); return s; })); P.openOutputs(); await W(2500); return true;`);
  confere('as saídas abriram nos projetores', await ev(`return P.outWins().length;`) === telas.length);
  const q = await qpsMotor();
  confere('motor perto de 30 qps com mistura e as duas saídas', q >= 27, q.toFixed(1) + ' qps');
  const saidas = await ev(`const r = [];
    for (const win of P.outWins()) {
      let n = 0; const t0 = performance.now(); const conta = () => { n++; if (performance.now() - t0 < 2000) win.requestAnimationFrame(conta); }; win.requestAnimationFrame(conta);
      await W(2300);
      const cv = win.document.querySelector('canvas'); let cheio = -1;
      if (cv) { const c = document.createElement('canvas'); c.width = 96; c.height = 54; const g = c.getContext('2d'); g.drawImage(cv, 0, 0, 96, 54); const d = g.getImageData(0, 0, 96, 54).data; cheio = 0; for (let k = 0; k < d.length; k += 4) if (d[k] + d[k + 1] + d[k + 2] > 20) cheio++; cheio /= d.length / 4; }
      r.push({ qps: n / 2, cheio });
    }
    return r;`);
  confere('as janelas de saída seguem desenhando', saidas.length && saidas.every(s => s.qps >= 50), saidas.map(s => s.qps.toFixed(0) + ' qps').join(' · '));
  confere('e mostram a imagem (pixel lido da janela de saída)', saidas.length && saidas.every(s => s.cheio > 0.05), saidas.map(s => (100 * s.cheio).toFixed(1) + ' %').join(' · '));
  const erros = await ev(`return (window.__erros || []).length;`);
  confere('sem erro no console do programa', !erros, erros);
} catch (e) { confere('a bateria rodou até o fim', false, String(e && e.message || e)); }
await ev(`for (const win of P.outWins()) win.close(); P.setScreens([]); for (const L of S.layers) { L.blend = 'alpha'; L.opacity = 1; } P.render(); return true;`).catch(() => { });
console.log(`${ok} OK, ${ruim} falha(s)`); ws.close(); process.exit(ruim ? 1 : 0);
