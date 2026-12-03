// qps medido e slider dos quadros/s na barra da Composição (plano 12-30), com cliques de verdade (CDP Input).
// Programa aberto: node tools/compare/abre-dev.mjs 9333, monitores ligados.   Uso: node tools/qps-barra-check.mjs
const base = 'http://127.0.0.1:' + (process.env.PROJ_CDP || 9333), wait = (ms) => new Promise(r => setTimeout(r, ms));
const pg = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz');
const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, W = ms => new Promise(r => setTimeout(r, ms)); ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
let ok = 0, ruim = 0; const confere = (nome, passou, obs = '') => { passou ? ok++ : ruim++; console.log((passou ? 'OK    ' : 'FALHA ') + nome + (obs !== '' ? '  [' + obs + ']' : '')); };
const centro = async (expr) => { const p = await ev(`const e = (${expr}); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`); if (!p) throw new Error('não achei: ' + expr); return p; };
const mouse = (type, [x, y], button = 'left') => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: 1 });
const clica = async (expr, button = 'left') => { const p = await centro(expr); for (const t of ['mouseMoved', 'mousePressed', 'mouseReleased']) await mouse(t, p, button); await wait(400); };
const passa = async (expr) => { await mouse('mouseMoved', await centro(expr)); await wait(300); };
try {
  await ev(`for (const d of document.querySelectorAll('.dlgOver')) d.remove(); return 1;`);
  const ini = await ev(`return { fps: S.settings.fps, hz: null, max: +document.getElementById('qpsSlider').max, pedido: document.getElementById('qpsPedido').textContent };`);
  console.log('início:', JSON.stringify(ini));
  // ponto do trilho do slider para a parada i
  const ponto = (i) => ev(`const e = document.getElementById('qpsSlider'), r = e.getBoundingClientRect(), m = +e.max || 1; return [r.x + 7 + (r.width - 14) * ${i} / m, r.y + r.height / 2];`);
  const vai = async (i) => { const p = await ponto(i); for (const t of ['mouseMoved', 'mousePressed', 'mouseReleased']) await mouse(t, p); await wait(400); };
  const mede = () => ev(`await W(3200); return { fps: S.settings.fps, qps: P.loopQps(), txt: document.getElementById('qpsAgora').textContent, aviso: document.getElementById('qpsAgora').classList.contains('aviso'), pedido: document.getElementById('qpsPedido').textContent };`);
  const vis = await ev(`const b = document.querySelector('.mon.out .cap .qpsBar'), r = b && b.getBoundingClientRect(); return !!b && r.width > 80 && r.height > 8;`);
  confere('barra da Composição mostra o medido e o slider', vis);
  await vai(3); const a = await mede();
  confere('slider em 25: o motor pede 25 e mede perto de 25', a.fps === 25 && a.pedido === '25 qps' && a.qps >= 23 && a.qps <= 26 && a.txt === a.qps + ' qps', JSON.stringify(a));
  const max = +ini.max; await vai(max); const b = await mede(); const alvo = [15, 20, 24, 25, 30, 50, 60][max];
  confere(`slider no máximo (${alvo}, até a taxa do monitor): mede perto (abaixo vira amarelo)`, b.fps === alvo && (b.qps >= alvo - 2 ? !b.aviso : b.aviso), JSON.stringify(b));
  const dlg = await ev(`P.saidasDialog(); await W(500); const s = [...document.querySelectorAll('.dlgOver select')].find(x => [...x.options].some(o => o.value === '50')); const v = s && s.value; for (const d of document.querySelectorAll('.dlgOver')) d.remove(); return v;`);
  confere('OUTPUT › Projetores mostra o mesmo Quadros/s', dlg === String(alvo), dlg);
  await ev(`P.undo(); await W(600); return 1;`); const u = await ev(`return { fps: S.settings.fps, v: +document.getElementById('qpsSlider').value, pedido: document.getElementById('qpsPedido').textContent };`);
  confere('Ctrl+Z volta para 25 e o slider acompanha', u.fps === 25 && u.v === 3 && u.pedido === '25 qps', JSON.stringify(u));
  const c = await ev(`P.applySettings({ ...S.settings, fps: 24 }); await W(200); return { v: +document.getElementById('qpsSlider').value, pedido: document.getElementById('qpsPedido').textContent };`);
  confere('composição aberta com 24: slider mostra 24', c.v === 2 && c.pedido === '24 qps', JSON.stringify(c));
  await ev(`P.applySettings({ ...S.settings, fps: ${ini.fps} }); return 1;`);
  const erros = await ev(`return (window.__projErros || []).length;`).catch(() => 0);
  confere('sem erro no console do programa', !erros, erros);
} catch (e) { confere('a bateria rodou até o fim', false, String(e && e.message || e)); }
ws.close(); console.log(`${ok} OK, ${ruim} falha(s)`); process.exit(ruim ? 1 : 0);
