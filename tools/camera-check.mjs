// Controle da câmera (plano 12-28) com a HDMI USB Camera (ou outra câmera com ajustes), cliques de verdade (CDP Input).
// Programa recém-aberto: node tools/compare/abre-dev.mjs 9333.   Uso: node tools/camera-check.mjs ["nome da câmera"]
const ALVO = process.argv[2] || 'HDMI USB Camera';
const base = 'http://127.0.0.1:' + (process.env.PROJ_CDP || 9333), wait = (ms) => new Promise(r => setTimeout(r, ms));
const pg = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz');
const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, W = ms => new Promise(r => setTimeout(r, ms)); ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
let ok = 0, ruim = 0; const confere = (nome, passou, obs = '') => { passou ? ok++ : ruim++; console.log((passou ? 'OK    ' : 'FALHA ') + nome + (obs !== '' ? '  [' + obs + ']' : '')); };
const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', ...extra });
const clica = async (p) => { await mouse('mouseMoved', p[0], p[1], { button: 'none' }); await mouse('mousePressed', p[0], p[1], { buttons: 1, clickCount: 1 }); await mouse('mouseReleased', p[0], p[1], { clickCount: 1 }); await wait(400); };
const tecla = async (key, code, vk) => { for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk }); await wait(150); };
const linha = (rot) => ev(`const r = [...document.querySelectorAll('#clipPan .prow')].find(x => x.querySelector('.pl')?.textContent.trim() === ${JSON.stringify(rot)}); if (!r) return null; r.scrollIntoView({ block: 'center' }); const q = (s) => { const e = r.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  return { sel: q('select'), val: r.querySelector('select')?.value, opts: r.querySelector('select') ? [...r.querySelector('select').options].map(o => o.value) : null, txt: r.textContent.replace(${JSON.stringify(rot)}, '').trim(), bar: q('.bar, .track, input[type=range], .pbar') };`);
// escolhe uma opção de seletor com teclado de verdade: clica, Home, setas até ela, Enter
const escolhe = async (rot, valor) => {
  const l = await linha(rot); if (!l || !l.sel) throw new Error('sem ' + rot);
  const alvo = l.opts.indexOf(valor); if (alvo < 0) throw new Error(rot + ': sem ' + valor);
  await clica(l.sel); await tecla('Home', 'Home', 36); for (let i = 0; i < alvo; i++) await tecla('ArrowDown', 'ArrowDown', 40); await tecla('Enter', 'Enter', 13); await wait(1500);
};
const clip = `S.layers[S.layers.length - 1].clips[0]`;

try {
  const cam = await ev(`const l = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); const d = l.find(x => x.label.includes(${JSON.stringify(ALVO)})); return d ? { id: d.deviceId, label: d.label } : null;`);
  if (!cam) throw new Error('não achei a câmera "' + ALVO + '"');
  await ev(`for (const d of document.querySelectorAll('.dlgOver')) d.remove(); try { localStorage.removeItem('openluz.camera.' + ${JSON.stringify(cam.label)}.replace(/\\s*\\([0-9a-f]{4}:[0-9a-f]{4}\\)\\s*$/i, '')); } catch {}
    const li = S.layers.length - 1; await P.putCamera(li, 0, ${JSON.stringify(cam)}); P.trigger(li, 0); S.sel = { l: li, c: 0 }; S.selLayer = li; P.panels.tab = 'clip'; P.render(); await W(1500); return 1;`);
  const a = await ev(`const c = ${clip}; return { w: c.w, h: c.h, vw: c.el.videoWidth, vh: c.el.videoHeight };`);
  confere('câmera nova abre em 1920×1080 (antes: 640×480)', a.vw === 1920 && a.vh === 1080 && a.w === 1920, JSON.stringify(a));
  const r = await linha('Resolução'), q = await linha('Quadros/s'), ch = await linha('Chegando');
  confere('o painel mostra Resolução, Quadros/s e Chegando', !!(r && q && ch), JSON.stringify({ r: r && r.opts, q: q && q.opts, ch: ch && ch.txt }));
  confere('a lista vai até o máximo do aparelho', r.opts.includes('3840x2160') && r.opts.includes('640x480'), r.opts.join(' '));
  await escolhe('Resolução', '1280x720');
  const b = await ev(`const c = ${clip}; return { w: c.w, h: c.h, vw: c.el.videoWidth, vh: c.el.videoHeight, on: S.layers[S.layers.length - 1].on, cam: c.cam };`);
  confere('Resolução 1280×720 pelo teclado muda o que chega, sem tirar o clipe do ar', b.vw === 1280 && b.vh === 720 && b.w === 1280 && b.on === 0, JSON.stringify(b));
  const ch2 = await linha('Chegando'); confere('Chegando mostra 1280×720', /1280×720/.test(ch2.txt), ch2.txt);
  if (q.opts.includes('60')) { await escolhe('Quadros/s', '60'); const f = await ev(`const c = ${clip}; return c.stream.getVideoTracks()[0].getSettings().frameRate;`); confere('Quadros/s 60 chega na câmera', Math.round(f) >= 59, f); }
  // ajustes: brilho no máximo clareia a imagem
  const luz = () => ev(`const c = ${clip}, k = document.createElement('canvas'); k.width = 64; k.height = 36; const g = k.getContext('2d'); g.drawImage(c.el, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4) / 3;`);
  const temBri = await linha('Brilho');
  confere('o painel mostra os ajustes do aparelho (Brilho, Contraste, Exposição…)', !!temBri && !!(await linha('Contraste')) && !!(await linha('Exposição')), temBri ? temBri.txt : 'sem Brilho');
  const l0 = await luz();
  await ev(`const C = await import('./camera.js'); const c = ${clip}, k = C.camCaps(c); await C.camAjusta(c, 'brightness', k.brightness.max); await W(1200); return 1;`);
  const l1 = await luz(), bri = await ev(`return ${clip}.stream.getVideoTracks()[0].getSettings().brightness;`);
  confere('Brilho no máximo chega ao aparelho', bri === (await ev(`const C = await import('./camera.js'); return C.camCaps(${clip}).brightness.max;`)), 'brilho ' + bri + ', luz ' + l0.toFixed(1) + ' → ' + l1.toFixed(1));
  // exposição manual pelo botão
  const bm = await ev(`const r = [...document.querySelectorAll('#clipPan .prow')].find(x => x.querySelector('.pl')?.textContent.trim() === 'Exposição'); r.scrollIntoView({ block: 'center' }); const b = [...r.querySelectorAll('button')].find(b => b.textContent.trim() === 'Manual'); const q = b.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2];`);
  await clica(bm); await wait(800);
  const em = await ev(`return { modo: ${clip}.stream.getVideoTracks()[0].getSettings().exposureMode, tempo: !![...document.querySelectorAll('#clipPan .pl')].find(e => e.textContent.trim() === 'Tempo') };`);
  confere('Exposição Manual chega ao aparelho e mostra o Tempo', em.modo === 'manual' && em.tempo, JSON.stringify(em));
  // padrão ↺
  await clica(await ev(`const b = [...document.querySelectorAll('#clipPan button')].find(b => b.textContent.includes('padrão')); b.scrollIntoView({ block: 'center' }); const q = b.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2];`)); await wait(1000);
  const z = await ev(`const c = ${clip}; return { bri: c.stream.getVideoTracks()[0].getSettings().brightness, def: c.camDef.brightness, exp: c.stream.getVideoTracks()[0].getSettings().exposureMode };`);
  confere('padrão ↺ volta o brilho e a exposição de fábrica', z.bri === z.def && z.exp === 'continuous', JSON.stringify(z));
  // guardado na composição e lembrado
  const sv = await ev(`const C = await import('./clips.js'), c = ${clip}; const o = C.serializeClip ? C.serializeClip(c) : null; return { o: o && o.cam, lembra: localStorage.getItem('openluz.camera.' + c.camLabel.replace(/\\s*\\([0-9a-f]{4}:[0-9a-f]{4}\\)\\s*$/i, '')) };`);
  confere('a escolha vai na composição e fica lembrada para esta câmera', (!sv.o || sv.o.w === 1280) && /"w":1280/.test(sv.lembra || ''), JSON.stringify(sv).slice(0, 200));
  const n = await ev(`const li = S.layers.length - 1; await P.putCamera(li, 1, ${JSON.stringify(cam)}); await W(1500); const c = S.layers[li].clips[1]; return { w: c.el.videoWidth, h: c.el.videoHeight };`);
  confere('o próximo clipe desta câmera abre na resolução escolhida', n.w === 1280 && n.h === 720, JSON.stringify(n));
  confere('sem erro no console do programa', !(await ev(`return (window.__erros || []).length;`)));
} catch (e) { confere('a bateria rodou até o fim', false, String(e && e.message || e)); }
await ev(`const li = S.layers.length - 1; P.clearCell(li, 1); P.clearCell(li, 0); return 1;`).catch(() => { });
console.log(`${ok} OK, ${ruim} falha(s)`); ws.close(); process.exit(ruim ? 1 : 0);
