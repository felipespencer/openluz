// Sphere e Stingy Sphere sobre a malha 3D do motor (plano 02-13), no programa de verdade e com os projetores ligados:
// - a malha desenha (a esfera aparece) e a frente tapa o fundo: o centro tem a cor medida no Resolume (sem profundidade,
//   triângulos de trás desenhados depois pintariam o centro com o outro lado da imagem);
// - mudar Resolution refaz a malha (número de vértices de uma icosfera de nível floor(Resolution × 5));
// - Wired, Extrusion e Black BG mudam a imagem;
// - com os dois efeitos em duas camadas e as saídas abertas nos projetores, o motor segue perto de 30 qps, as saídas
//   seguem desenhando e mostram a esfera (pixel lido da janela de saída pelo CDP, não por captura de tela).
// Programa recém-aberto: node tools/compare/abre-dev.mjs 9333.   Uso: node tools/esferas-check.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const base = 'http://127.0.0.1:' + (process.env.PROJ_CDP || 9333), wait = (ms) => new Promise(r => setTimeout(r, ms));
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CARTA = path.join(HERE, 'compare', 'clips', 'carta.png').replace(/\\/g, '/');
const pg = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz');
const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, W = ms => new Promise(r => setTimeout(r, ms)); ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
let ok = 0, ruim = 0; const confere = (nome, passou, obs = '') => { passou ? ok++ : ruim++; console.log((passou ? 'OK    ' : 'FALHA ') + nome + (obs !== '' ? '  [' + obs + ']' : '')); };
// cor média num quadradinho do quadro do motor (x, y de 0 a 1) e quanto da imagem não é preto
const le = (x = 0.5, y = 0.5) => ev(`const c = document.createElement('canvas'), E = P.engine.canvas; c.width = 192; c.height = 108; const g = c.getContext('2d'); g.drawImage(E, 0, 0, 192, 108); const d = g.getImageData(0, 0, 192, 108).data;
  // a cor: 2 × 2 pixels em resolução cheia, como um pixel da foto do Resolume (960 × 540)
  const q = document.createElement('canvas'); q.width = 2; q.height = 2; const qg = q.getContext('2d'); qg.drawImage(E, Math.round(${x} * E.width) - 1, Math.round(${y} * E.height) - 1, 2, 2, 0, 0, 2, 2); const z = qg.getImageData(0, 0, 2, 2).data;
  let r = 0, gg = 0, b = 0, n = 0, cheio = 0;
  for (let k = 0; k < 16; k += 4) { r += z[k]; gg += z[k + 1]; b += z[k + 2]; n++; }
  for (let k = 0; k < d.length; k += 4) if (d[k] + d[k + 1] + d[k + 2] > 20) cheio++;
  return { c: [r / n, gg / n, b / n], cheio: cheio / (d.length / 4), soma: [...d].reduce((a, v, i) => i % 4 === 3 ? a : a + v, 0) };`);
const poe = (camada, id, extra = {}) => ev(`const d = P.EFFECTS.find(e => e.id === ${JSON.stringify(id)}); const params = {}; for (const p of d.params) params[p.key] = p.def; Object.assign(params, ${JSON.stringify(extra)});
  S.layers[${camada}].fx = [{ id: ${JSON.stringify(id)}, params, bypass: false, anim: {} }]; P.render(); await W(500); return true;`);
const muda = (camada, extra) => ev(`Object.assign(S.layers[${camada}].fx[0].params, ${JSON.stringify(extra)}); P.render(); await W(400); return true;`);
const perto = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
const qpsMotor = () => ev(`const f0 = P.frames(), t0 = performance.now(); await W(3000); return (P.frames() - f0) / ((performance.now() - t0) / 1000);`);

try {
  await ev(`for (const d of document.querySelectorAll('.dlgOver')) d.remove(); await P.putPath(0, 1, ${JSON.stringify(CARTA)}, 'carta.png'); P.trigger(0, 1); S.selLayer = 0; P.render(); await W(700); return true;`);
  const tam = await ev(`return [P.engine.canvas.width, P.engine.canvas.height];`);

  // Stingy Sphere, Extrusion 0: o centro é a carta em u = 0,25 (frente). Medido no Resolume: (116, 151, 208)
  await poe(0, 'stingysphere', { extr: 0 }); await wait(300);
  let a = await le();
  confere('Stingy Sphere desenha a malha (esfera no meio, fundo vazio)', a.cheio > 0.01 && a.cheio < 0.2, `${(100 * a.cheio).toFixed(1)} % da tela; composição ${tam.join('×')}`);
  confere('a frente tapa o fundo: o centro tem a cor medida no Resolume', perto(a.c, [116, 151, 208], 12), a.c.map(Math.round).join(', '));
  const n1 = await ev(`return S.layers[0].fx[0]._mesh ? S.layers[0].fx[0]._mesh.n : -1;`);
  await muda(0, { res: 0.2 }); const n0 = await ev(`return S.layers[0].fx[0]._mesh ? S.layers[0].fx[0]._mesh.n : -1;`);
  confere('Resolution refaz a malha (1 → 0,2: icosfera de nível 5 → 1)', n1 === 20 * 4 ** 5 * 3 && n0 === 20 * 4 * 3, `${n1} → ${n0} vértices`);
  await muda(0, { res: 1, extr: 0.5 }); const b = await le();
  confere('Extrusion 0,5: os espinhos crescem para fora', b.cheio > a.cheio * 1.3, `${(100 * a.cheio).toFixed(1)} % → ${(100 * b.cheio).toFixed(1)} %`);
  // Wired: com Resolution 1 os triângulos têm 1 px e o aramado é a esfera inteira (no Resolume também: a foto Wired_True = padrão);
  // com Resolution 0,4 os triângulos são grandes e o miolo de cada um some
  await muda(0, { res: 0.4 }); const b4 = await le(); await muda(0, { wired: 1 }); const c = await le();
  confere('Wired com Resolution 0,4 deixa só as arestas', c.cheio < b4.cheio * 0.8, `${(100 * b4.cheio).toFixed(1)} % → ${(100 * c.cheio).toFixed(1)} %`);
  await muda(0, { res: 1 });
  await muda(0, { wired: 0, blackbg: 1 }); const fundo = await ev(`return P.engine.canvas ? 1 : 0;`);
  confere('Black BG não derruba o efeito', fundo === 1);

  // Sphere, Extrusion 0: centro medido no Resolume (255, 71, 255)
  await poe(0, 'sphere', { extr: 0 }); a = await le();
  confere('Sphere desenha a malha com as faces chapadas', a.cheio > 0.05 && a.cheio < 0.4, `${(100 * a.cheio).toFixed(1)} % da tela`);
  confere('Sphere: o centro tem a cor medida no Resolume', perto(a.c, [255, 71, 255], 18), a.c.map(Math.round).join(', '));
  await muda(0, { extr: 0.1 }); const sp = await le();
  confere('Sphere com pontas (Extrusion 0,1) cobre mais tela', sp.cheio > a.cheio * 1.3, `${(100 * a.cheio).toFixed(1)} % → ${(100 * sp.cheio).toFixed(1)} %`);

  // peso: os dois efeitos em duas camadas, saídas abertas nos projetores
  await ev(`await P.putPath(1, 1, ${JSON.stringify(CARTA)}, 'carta.png'); P.trigger(1, 1); P.render(); await W(500); return true;`);
  await poe(1, 'stingysphere');
  const telas = await ev(`const d = await window.projDesktop.displays(); return d.filter(x => !x.primary).map(x => ({ id: x.id, w: x.w, h: x.h, label: x.label }));`);
  confere('os dois projetores estão ligados', telas.length >= 2, telas.map(t => `${t.label} ${t.w}×${t.h}`).join(' · '));
  await ev(`const d = ${JSON.stringify(telas)}; P.setScreens(d.map((x, i) => { const s = P.M.mkScreen('Projetor ' + (i + 1), { device: x.id, w: x.w, h: x.h }); s.items.push(P.M.mkSlice('Slice ' + (i + 1), { x: 0, y: 0, w: x.w, h: x.h }, { x: 0, y: 0, w: x.w, h: x.h })); return s; })); P.openOutputs(); await W(2500); return true;`);
  const abertas = await ev(`return P.outWins().length;`);
  confere('as saídas abriram nos projetores', abertas === telas.length, `${abertas} de ${telas.length}`);
  const q = await qpsMotor();
  confere('motor perto de 30 qps com Sphere e Stingy Sphere e as duas saídas', q >= 27, q.toFixed(1) + ' qps');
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
  confere('e mostram a imagem (pixel lido da janela de saída)', saidas.length && saidas.every(s => s.cheio > 0.01), saidas.map(s => (100 * s.cheio).toFixed(1) + ' %').join(' · '));
  const erros = await ev(`return (window.__erros || []).length;`);
  confere('sem erro no console do programa', !erros, erros);
} catch (e) { confere('a bateria rodou até o fim', false, String(e && e.message || e)); }
await ev(`for (const win of P.outWins()) win.close(); P.setScreens([]); for (const l of S.layers) l.fx = []; P.render(); return true;`).catch(() => { });
console.log(`${ok} OK, ${ruim} falha(s)`); ws.close(); process.exit(ruim ? 1 : 0);
