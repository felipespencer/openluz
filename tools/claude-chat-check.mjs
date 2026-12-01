// Aba ✦ Claude (plano 16-04): conversa de verdade com o Claude (gasta crédito da API, a chave de Configuração › IA).
// Programa aberto com a pasta de dados real (para ter a chave): electron . --remote-debugging-port=9333
// Uso: node tools/claude-chat-check.mjs [modelo]
const MODELO = process.argv[2] || '';
const base = 'http://127.0.0.1:' + (process.env.PROJ_CDP || 9333), wait = (ms) => new Promise(r => setTimeout(r, ms));
const pg = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz');
const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, W = ms => new Promise(r => setTimeout(r, ms)); ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
let ok = 0, ruim = 0; const confere = (nome, passou, obs = '') => { passou ? ok++ : ruim++; console.log((passou ? 'OK    ' : 'FALHA ') + nome + (obs !== '' ? '  [' + obs + ']' : '')); };
const clica = async (p) => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); await wait(300); };
const pos = (sel) => ev(`const e = ${sel}; if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`);
const pede = async (txt) => {
  await clica(await pos(`document.querySelector('#browserPan .ccCaixa textarea')`));
  await send('Input.insertText', { text: txt }); await wait(200);
  for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await wait(1500);
  for (let i = 0; i < 240; i++) { if (!(await ev(`return P.browser.chat && P.browser.chat.ocupado;`))) break; await wait(1000); }
  return ev(`return P.browser.chat.msgs.map(m => m.tipo + ': ' + (m.nome || '') + ' ' + (m.texto || ''));`);
};

try {
  const cams = await ev(`return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput').map(d => d.label);`);
  console.log('câmeras agora: ' + cams.join(' | '));
  await ev(`for (const d of document.querySelectorAll('.dlgOver')) d.remove(); const n = S.layers.length; for (const L of S.layers) { L.blend = 'alpha'; L.fx = []; }
    P.putSource(n - 1, 0, 'checkered'); P.putSource(n - 1, 1, 'rings'); P.render(); await W(400); return 1;`);
  await clica(await pos(`document.querySelector('#browserTabs [data-tab="claude"]')`));
  confere('a aba ✦ Claude abre com a caixa de conversa', !!(await ev(`return document.querySelector('#browserPan .ccCaixa textarea');`)));
  if (MODELO) await ev(`P.browser.chat.modelo = ${JSON.stringify(MODELO)}; P.browser.render(); return 1;`);
  const t0 = Date.now();
  const r1 = await pede('Põe no ar o clipe da camada 1, coluna 2, e deixa a camada 1 em Multiply. Depois me diz em uma frase o que fez.');
  console.log('  ' + r1.join('\n  ').slice(0, 1500));
  const L1 = await ev(`const L = S.layers[S.layers.length - 1]; return { on: L.on, blend: L.blend };`);
  confere('o Claude pôs a coluna 2 no ar e deixou em Multiply', L1.on === 1 && L1.blend === 'multiply', JSON.stringify(L1) + ' em ' + Math.round((Date.now() - t0) / 1000) + ' s');
  confere('a conversa mostra as ferramentas usadas e a resposta', r1.some(m => m.startsWith('ferramenta: por_no_ar')) && r1.some(m => m.startsWith('texto:')), '');
  // só ver
  await ev(`P.browser.chat.nivel = 'ver'; P.browser.render(); return 1;`);
  const r2 = await pede('Tira a camada 1 do ar.');
  const L2 = await ev(`return S.layers[S.layers.length - 1].on;`);
  confere('em "Só ver" o Claude não consegue mexer', L2 === 1, r2.slice(-3).join(' / ').slice(0, 300));
  await ev(`P.browser.chat.nivel = 'mexer'; P.browser.render(); return 1;`);
  // Ctrl+Z volta o que ele fez
  await ev(`await P.undo(); await W(300); await P.undo(); await W(300); return 1;`);
  confere('Ctrl+Z desfaz o que o Claude fez', await ev(`return S.layers[S.layers.length - 1].blend;`) === 'alpha');
  // nova conversa
  await clica(await pos(`[...document.querySelectorAll('#browserPan .ccTopo button')].find(b => /Nova conversa/.test(b.textContent))`));
  confere('Nova conversa limpa', await ev(`return P.browser.chat.msgs.length;`) === 0);
  confere('sem erro no console do programa', !(await ev(`return (window.__erros || []).length;`)));
} catch (e) { confere('a bateria rodou até o fim', false, String(e && e.message || e)); }
console.log(`${ok} OK, ${ruim} falha(s)`); ws.close(); process.exit(ruim ? 1 : 0);
