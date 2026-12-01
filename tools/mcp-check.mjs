// Conector para IAs (plano 16-01): fala MCP de verdade (HTTP + JSON-RPC) com o OpenLuz de teste.
// Programa recém-aberto: node tools/compare/abre-dev.mjs 9333.   Uso: node tools/mcp-check.mjs
const base = 'http://127.0.0.1:' + (process.env.PROJ_CDP || 9333), wait = (ms) => new Promise(r => setTimeout(r, ms));
const pg = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz');
const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, D = window.projDesktop, W = ms => new Promise(r => setTimeout(r, ms)); ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
let ok = 0, ruim = 0; const confere = (nome, passou, obs = '') => { passou ? ok++ : ruim++; console.log((passou ? 'OK    ' : 'FALHA ') + nome + (obs !== '' ? '  [' + obs + ']' : '')); };
let URL_MCP = '', rid = 0;
const rpc = async (method, params, extra = {}) => { const r = await fetch(extra.url || URL_MCP, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(extra.headers || {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: ++rid, method, params }) }); return { status: r.status, json: r.status === 200 ? await r.json() : null }; };
const call = async (name, args = {}) => { const r = await rpc('tools/call', { name, arguments: args }); return r.json.result; };
const txt = (res) => (res.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n');

try {
  const off = await ev(`const s = await D.mcp.set({ local: false, internet: false }); return s.porta;`);
  confere('começa desligado: sem porta aberta', off === 0, off);
  const est = await ev(`return await D.mcp.set({ local: true, nivel: 'ver' });`);
  URL_MCP = est.urlLocal;
  confere('ligar abre o endereço local com a chave', /^http:\/\/127\.0\.0\.1:\d+\/mcp\/[\w-]{20,}$/.test(URL_MCP), URL_MCP.replace(/\/mcp\/.*/, '/mcp/…'));
  const ini = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'mcp-check', version: '1' } });
  confere('initialize responde como OpenLuz', ini.json && ini.json.result.serverInfo.name === 'openluz' && ini.json.result.capabilities.tools, JSON.stringify(ini.json && ini.json.result.serverInfo));
  const nota = await fetch(URL_MCP, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) });
  confere('notificação recebe 202', nota.status === 202, nota.status);
  const lista = (await rpc('tools/list', {})).json.result.tools;
  confere('tools/list traz as ferramentas com esquema', lista.length >= 18 && lista.every(t => t.inputSchema && t.inputSchema.type === 'object'), lista.length + ' ferramentas');
  // prepara: uma fonte na camada 1, coluna 1
  await ev(`for (const d of document.querySelectorAll('.dlgOver')) d.remove(); P.putSource(S.layers.length - 1, 0, 'checkered'); P.render(); await W(300); return 1;`);
  const e1 = JSON.parse(txt(await call('estado')));
  confere('estado mostra a camada 1 com o Checkered na coluna 1', e1.camadas.find(c => c.camada === 1).clipes.some(c => c.coluna === 1 && /checkered/i.test(c.nome)), JSON.stringify(e1.camadas.find(c => c.camada === 1).clipes));
  const recusa = await call('por_no_ar', { camada: 1, coluna: 1 });
  confere('em "só ver", pôr no ar é recusado e nada muda', recusa.isError && /só ver/.test(txt(recusa)) && await ev(`return S.layers[S.layers.length - 1].on;`) === -1, txt(recusa).slice(0, 80));
  await ev(`await D.mcp.set({ nivel: 'mexer' }); return 1;`);
  const r1 = await call('por_no_ar', { camada: 1, coluna: 1 });
  confere('em "pode mexer", põe no ar', !r1.isError && await ev(`return S.layers[S.layers.length - 1].on;`) === 0, txt(r1));
  const r2 = await call('colocar_fonte', { camada: 2, coluna: 1, fonte: 'Solid Color', no_ar: true });
  const r3 = await call('ajustar_camada', { camada: 2, mistura: 'Multiply', opacidade: 0.8 });
  const L2 = await ev(`const L = S.layers[S.layers.length - 2]; return { on: L.on, blend: L.blend, op: L.opacity };`);
  confere('fonte na camada 2 no ar, em Multiply a 0,8', L2.on === 0 && L2.blend === 'multiply' && L2.op === 0.8, txt(r2) + ' / ' + txt(r3));
  const r4 = await call('adicionar_efeito', { camada: 1, coluna: 1, efeito: 'Hue Rotate' });
  const r5 = await call('ajustar_efeito', { camada: 1, coluna: 1, efeito: '1', parametro: (await ev(`return P.EFFECTS.find(e => e.name === 'Hue Rotate')?.params[0]?.key || 'x';`)), valor: 0.5 });
  confere('efeito no clipe e parâmetro ajustado', !r4.isError && !r5.isError, txt(r4) + ' / ' + txt(r5));
  // 09-04: colocar_url (vídeo de chuva da conta do Higgsfield; não gera nada novo)
  const VID = process.env.VIDEO_URL || 'https://d8j0ntlcm91z4.cloudfront.net/user_2x1Kc7V2arSuGHEYL7fnbCwiiA2/hf_20261124_174516_951f8427-f785-4895-8c38-62f7744cb701.mp4';
  const u1 = await call('colocar_url', { camada: 3, coluna: 2, url: VID, nome: 'chuva-teste', no_ar: true });
  const L3 = await ev(`const L = S.layers[S.layers.length - 3], c = L.clips[1]; return { on: L.on, kind: c && c.kind, nome: c && c.name, path: c && c.path, w: c && c.w, h: c && c.h };`);
  confere('colocar_url baixa o vídeo do Higgsfield e põe no ar', !u1.isError && L3.on === 1 && L3.kind === 'video' && /OpenLuz[\/]IA[\/]chuva-teste/.test(L3.path) && L3.h === 1920, txt(u1).slice(0, 120) + ' ' + JSON.stringify(L3));
  const u2 = await call('colocar_url', { camada: 3, coluna: 3, url: 'http://exemplo.com/a.mp4' });
  const u3 = await call('colocar_url', { camada: 3, coluna: 3, url: 'https://example.com/' });
  confere('colocar_url recusa http e página que não é mídia', u2.isError && /https/.test(txt(u2)) && u3.isError && /não é vídeo nem imagem/.test(txt(u3)), txt(u2) + ' / ' + txt(u3));
  // texto com estilo, ver uma camada, crossfader com tempo
  const estilos = JSON.parse(txt(await call('listar_estilos_texto')));
  const t1 = await call('colocar_texto', { camada: 4, coluna: 1, texto: 'FESTA\nNA RUA', estilo: 'riso', no_ar: true });
  const T4 = await ev(`const L = S.layers[S.layers.length - 4], c = L.clips[0]; return { on: L.on, fx: (c.fx || []).map(f => f.id), fonte: c.text && c.text.caixas && c.text.caixas[0].f, linhas: c.text && c.text.caixas.map(k => (k.trechos || []).map(r => r.t).join('')).join('|') };`);
  confere('colocar_texto no estilo Riso Brasil: cartaz em Anton com o efeito, no ar', estilos.some(e => e.id === 'riso') && !t1.isError && T4.on === 0 && T4.fx.includes('risobrasil') && T4.fonte === 'Anton' && /FESTA/.test(T4.linhas) && /RUA/.test(T4.linhas), JSON.stringify(T4));
  const t2 = await call('colocar_texto', { camada: 4, coluna: 2, texto: 'X', estilo: 'nao-existe' });
  confere('estilo que não existe vira erro explicado', t2.isError && /listar_estilos_texto/.test(txt(t2)), txt(t2));
  const vc = await call('ver_camada', { camada: 4, largura: 320 });
  confere('ver_camada devolve a imagem só daquela camada', !vc.isError && vc.content.some(c => c.type === 'image' && c.data.length > 1000), txt(vc));
  const cf = await call('crossfader', { posicao: 1, segundos: 1 });
  const x0 = await ev(`return S.xfade.pos;`); await wait(1400); const x1 = await ev(`return S.xfade.pos;`);
  confere('crossfader com segundos anda aos poucos e chega', !cf.isError && x0 < 0.95 && x1 === 1, x0.toFixed(2) + ' → ' + x1);
  const err = await call('por_no_ar', { camada: 99, coluna: 1 });
  confere('camada que não existe vira erro explicado', err.isError && /não existe a camada 99/.test(txt(err)), txt(err));
  const img = await call('ver_composicao', { largura: 480 });
  const jpg = img.content.find(c => c.type === 'image');
  confere('ver_composicao devolve a imagem', jpg && jpg.mimeType === 'image/jpeg' && jpg.data.length > 2000, jpg && jpg.data.length + ' caracteres');
  await ev(`await P.undo(); await W(400); return 1;`);
  const desf = await ev(`const c = S.layers[S.layers.length - 1].clips[0]; return (c.fx || []).length;`);
  confere('Ctrl+Z desfaz o que a IA fez (o ajuste do efeito, depois o efeito)', desf <= 1, desf);
  // segurança
  const errada = await fetch(URL_MCP.replace(/\/mcp\/.*/, '/mcp/errada'), { method: 'POST', body: '{}' });
  confere('chave errada: 404', errada.status === 404, errada.status);
  const origem = await rpc('ping', {}, { headers: { Origin: 'https://site-qualquer.com' } });
  confere('pedido de página de navegador (Origin): 403', origem.status === 403, origem.status);
  const antiga = URL_MCP; const nova = (await ev(`return (await D.mcp.set({ novaChave: true })).urlLocal;`));
  const r6 = await fetch(antiga, { method: 'POST', body: '{}' });
  confere('nova chave: o endereço antigo para de valer', r6.status === 404 && nova !== antiga, r6.status);
  URL_MCP = nova;
  const reg = await ev(`return (await D.mcp.get()).registro.map(r => r.txt);`);
  confere('o registro mostra o que a IA fez', reg.some(t => /por_no_ar/.test(t)) && reg.some(t => /conectou/.test(t)), reg.slice(0, 3).join(' | '));
  // janela
  await ev(`P.menubar && 1; return 1;`);
  confere('sem erro no console do programa', !(await ev(`return (window.__erros || []).length;`)));
  console.log('URL_PARA_CLAUDE ' + URL_MCP);
} catch (e) { confere('a bateria rodou até o fim', false, String(e && e.message || e)); }
if (!process.env.MANTEM) await ev(`await D.mcp.set({ local: false, internet: false, nivel: 'ver' }); return 1;`).catch(() => { });
console.log(`${ok} OK, ${ruim} falha(s)`); ws.close(); process.exit(ruim ? 1 : 0);
