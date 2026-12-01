// ✦ Visual com IA (plano 09-05), com cliques e teclado de verdade (CDP Input) e o serviço de IA de mentira (sem rede).
// Programa recém-aberto: node tools/compare/abre-dev.mjs 9333.   Uso: node tools/visual-ia-check.mjs
const base = 'http://127.0.0.1:' + (process.env.PROJ_CDP || 9333), wait = (ms) => new Promise(r => setTimeout(r, ms));
const pg = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz');
const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, W = ms => new Promise(r => setTimeout(r, ms)); ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
let ok = 0, ruim = 0; const confere = (nome, passou, obs = '') => { passou ? ok++ : ruim++; console.log((passou ? 'OK    ' : 'FALHA ') + nome + (obs !== '' ? '  [' + obs + ']' : '')); };
const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', ...extra });
const clica = async (p) => { await mouse('mouseMoved', p[0], p[1], { button: 'none' }); await mouse('mousePressed', p[0], p[1], { buttons: 1, clickCount: 1 }); await mouse('mouseReleased', p[0], p[1], { clickCount: 1 }); await wait(300); };
const pos = (sel) => ev(`const e = ${sel}; if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`);
const botao = (t) => pos(`[...document.querySelectorAll('#clipPan .visBts button')].find(b => b.textContent.trim() === ${JSON.stringify(t)})`);
const escreve = async (txt) => { await clica(await pos(`document.querySelector('#clipPan .visPedido')`)); await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: 2 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: 2 }); await send('Input.insertText', { text: txt }); await wait(200); };
const clip = `S.layers[S.layers.length - 1].clips[0]`;
// brilho médio do quadro da camada (a fonte desenhada pelo motor)
const brilho = () => ev(`P.engine.previewLayer(S.layers[S.layers.length - 1], 0); const c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d'); g.drawImage(P.engine.canvas, 0, P.engine.canvas.height - P.engine.H, P.engine.W, P.engine.H, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return Math.round(s / (d.length / 4));`);
const espera = async () => { for (let i = 0; i < 40; i++) { if (!(await ev(`return ${clip}.vis.status === 'gerando';`))) return; await wait(250); } };

try {
  await ev(`for (const d of document.querySelectorAll('.dlgOver')) d.remove(); window.__iaServico = 'falso'; const li = S.layers.length - 1; P.putSource(li, 0, 'visualia'); P.trigger(li, 0); S.sel = { l: li, c: 0 }; S.selLayer = li; P.panels.tab = 'clip'; P.render(); await W(600); return 1;`);
  const a = await ev(`const c = ${clip}; return { nome: c.name, params: c.vis.params.map(p => p.key), naLista: !!P.browser && [...document.querySelectorAll('#browserPan .item')].length >= 0 };`);
  confere('a fonte nasce com um visual de partida e controles', a.nome.startsWith('✦') && a.params.length === 3, JSON.stringify(a));
  const b0 = await brilho(); confere('o visual de partida aparece (não está preto)', b0 > 5, b0);
  confere('o painel mostra Pedido, Gerar, Outra versão e Ver código', !!(await pos(`document.querySelector('#clipPan .visPedido')`)) && !!(await botao('Gerar')) && !!(await botao('Outra versão')) && !!(await botao('Ver código')));
  await escreve('anéis verdes pulsando');
  await clica(await botao('Gerar')); await espera();
  const g = await ev(`const c = ${clip}; return { nome: c.name, params: c.vis.params.map(p => p.key + '=' + c.params[p.key]), erro: c.vis.erro, servico: c.vis.servico, pedido: c.vis.pedido, controles: [...document.querySelectorAll('#clipPan .pl')].map(e => e.textContent.trim()).filter(t => ['Cor', 'Anéis'].includes(t)) };`);
  confere('Gerar com clique: o código da IA entra, com os controles dela no painel', g.nome === '✦ Anéis de teste' && g.params.join() === 'hue=0.3,aneis=6' && !g.erro && g.controles.length === 2 && g.pedido === 'anéis verdes pulsando', JSON.stringify(g));
  const b1 = await brilho(); confere('o visual novo é desenhado', b1 > 5 && b1 !== b0, b0 + ' → ' + b1);
  await ev(`${clip}.params.hue = 0.0; return 1;`); const b2 = await brilho();
  confere('mexer no controle da IA muda a imagem', b2 !== b1, b1 + ' → ' + b2);
  // código que não compila: volta para a IA, que conserta
  await escreve('QUEBRADO de propósito'); await clica(await botao('Gerar')); await espera();
  const q = await ev(`const c = ${clip}; return { nome: c.vis.nome, erro: c.vis.erro };`);
  confere('se o código não compila, a IA recebe o erro e conserta na segunda', q.nome === 'Anéis de teste' && !q.erro, JSON.stringify(q));
  // errado duas vezes: nada muda e a mensagem explica
  const antes = await ev(`return ${clip}.vis.glsl;`);
  await escreve('SEMPRE_ERRADO'); await clica(await botao('Gerar')); await espera();
  const e2 = await ev(`const c = ${clip}; return { erro: c.vis.erro, igual: c.vis.glsl === ${JSON.stringify(antes)}, aviso: !!document.querySelector('#clipPan .pinfo.aviso') };`);
  confere('errado duas vezes: o visual de antes fica e aparece o aviso', e2.igual && /duas vezes/.test(e2.erro) && e2.aviso, e2.erro);
  // Ver código, editar errado e aplicar: recusa
  await clica(await botao('Ver código'));
  const cod = await ev(`return !!document.querySelector('#clipPan .visCodigo');`);
  await ev(`const t = document.querySelector('#clipPan .visCodigo'); t.value = 'vec4 src(vec2 uv){ return vec4(1.0, 0.0, 0.0, 1.0) }'; return 1;`);
  await clica(await botao('Aplicar código'));
  const ap = await ev(`const c = ${clip}; return { erro: c.vis.erro, igual: c.vis.glsl === ${JSON.stringify(antes)} };`);
  confere('Ver código mostra o código; código com erro não é aplicado', cod && ap.igual && /não compilou/.test(ap.erro), ap.erro.slice(0, 80));
  await ev(`const t = document.querySelector('#clipPan .visCodigo'); t.value = 'vec4 src(vec2 uv){ return vec4(1.0, 0.0, 0.0, 1.0); }'; return 1;`);
  await clica(await botao('Aplicar código'));
  const vermelho = await ev(`P.engine.previewLayer(S.layers[S.layers.length - 1], 0); const c = document.createElement('canvas'); c.width = 4; c.height = 4; const g = c.getContext('2d'); g.drawImage(P.engine.canvas, 0, P.engine.canvas.height - P.engine.H, P.engine.W, P.engine.H, 0, 0, 4, 4); return [...g.getImageData(1, 1, 1, 1).data].slice(0, 3);`);
  confere('código certo editado à mão entra (vermelho)', vermelho[0] > 240 && vermelho[1] < 15, vermelho.join(','));
  // salvo na composição e Ctrl+Z
  const salvo = await ev(`const C = await import('./clips.js'); const o = C.serializeClip(${clip}); return !!(o.vis && /1\\.0, 0\\.0, 0\\.0/.test(o.vis.glsl) && o.vis.params);`);
  confere('o código vai junto na composição salva', salvo);
  await ev(`await P.undo(); await W(400); return 1;`);
  const desf = await ev(`return ${clip}.vis.glsl === ${JSON.stringify(antes)};`);
  confere('Ctrl+Z volta o código anterior', desf);
  confere('sem erro no console do programa', !(await ev(`return (window.__erros || []).length;`)));
} catch (e) { confere('a bateria rodou até o fim', false, String(e && e.message || e)); }
await ev(`window.__iaServico = null; return 1;`).catch(() => { });
console.log(`${ok} OK, ${ruim} falha(s)`); ws.close(); process.exit(ruim ? 1 : 0);
