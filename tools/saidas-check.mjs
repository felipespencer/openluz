// Formato das saídas (plano 12-29): OUTPUT › Formato das saídas…, escolhido com teclado e mouse de verdade (CDP Input).
// Grava 3 s em 1280×720 MP4 e confere o arquivo com o ffprobe; webcam virtual em 1280×720; composição a 25 qps.
// Programa recém-aberto: node tools/compare/abre-dev.mjs 9333.   Uso: node tools/saidas-check.mjs
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), FF = path.join(HERE, 'ffmpeg', 'ffmpeg.exe');
const base = 'http://127.0.0.1:' + (process.env.PROJ_CDP || 9333), wait = (ms) => new Promise(r => setTimeout(r, ms));
const pg = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz');
const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, W = ms => new Promise(r => setTimeout(r, ms)); ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
let ok = 0, ruim = 0; const confere = (nome, passou, obs = '') => { passou ? ok++ : ruim++; console.log((passou ? 'OK    ' : 'FALHA ') + nome + (obs !== '' ? '  [' + obs + ']' : '')); };
const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', ...extra });
const clica = async (p) => { await mouse('mouseMoved', p[0], p[1], { button: 'none' }); await mouse('mousePressed', p[0], p[1], { buttons: 1, clickCount: 1 }); await mouse('mouseReleased', p[0], p[1], { clickCount: 1 }); await wait(350); };
const tecla = async (key, code, vk) => { for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk }); await wait(120); };
// n-ésimo seletor com o rótulo dentro do diálogo; escolhe pelo teclado
const escolhe = async (rot, valor, n = 0) => {
  const l = await ev(`const r = [...document.querySelectorAll('.dlg .prow')].filter(x => x.querySelector('.pl')?.textContent.trim() === ${JSON.stringify(rot)})[${n}]; const s = r && r.querySelector('select'); if (!s) return null; s.scrollIntoView({ block: 'center' }); const b = s.getBoundingClientRect(); return { p: [b.x + b.width / 2, b.y + b.height / 2], opts: [...s.options].map(o => o.value) };`);
  if (!l) throw new Error('sem ' + rot); const alvo = l.opts.indexOf(valor); if (alvo < 0) throw new Error(rot + ' sem ' + valor);
  await clica(l.p); await tecla('Home', 'Home', 36); for (let i = 0; i < alvo; i++) await tecla('ArrowDown', 'ArrowDown', 40); await tecla('Enter', 'Enter', 13);
};
const botao = async (txt) => clica(await ev(`const b = [...document.querySelectorAll('.dlg button')].find(b => b.textContent.trim() === ${JSON.stringify(txt)}); b.scrollIntoView({ block: 'center' }); const q = b.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2];`));

try {
  await ev(`for (const d of document.querySelectorAll('.dlgOver')) d.remove(); const n = S.layers.length - 1; await P.putPath(n, 0, ${JSON.stringify(path.join(HERE, 'compare', 'clips', 'mixA.png').replace(/\\/g, '/'))}, 'a.png'); P.trigger(n, 0); P.render(); await W(500); return 1;`);
  // pelo menu OUTPUT, com clique de verdade
  await clica(await ev(`const m = [...document.querySelectorAll('#menubar *')].find(e => e.textContent.trim() === 'OUTPUT' && e.children.length === 0); const q = m.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2];`));
  const item = await ev(`const e = [...document.querySelectorAll('.menu *, .mdrop *, [role=menu] *')].find(e => e.textContent.trim() === 'Formato das saídas…' && e.children.length === 0); if (!e) return null; const q = e.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2];`);
  confere('OUTPUT tem "Formato das saídas…"', !!item);
  if (item) await clica(item); else await ev(`P.saidasDialog(); return 1;`);
  const secoes = await ev(`return [...document.querySelectorAll('.dlg .phead')].map(h => h.textContent.trim());`);
  confere('o diálogo tem Projetores, Webcam virtual, Gravação e Transmissão', ['Projetores', 'Webcam virtual', 'Gravação', 'Transmissão'].every(t => secoes.some(s => s.startsWith(t))), secoes.join(' | '));
  const med = await ev(`const r = [...document.querySelectorAll('.dlg .prow')].find(x => x.querySelector('.pl')?.textContent.trim() === 'Medido agora'); return r ? r.textContent : '';`);
  confere('mostra os quadros/s medidos', /\d+ qps/.test(med), med);
  await escolhe('Quadros/s', '25', 0);
  await escolhe('Resolução', '1280x720', 0);
  await escolhe('Resolução', '1280x720', 1);
  await escolhe('Formato', 'mp4');
  await botao('OK'); await wait(800);
  const st = await ev(`return { fps: S.settings.fps, cam: [P.webcam.W, P.webcam.H, P.webcam.fps], rec: P.recorder.opts, salvo: (await window.projDesktop.prefs.get()).saidas };`);
  confere('composição passa a 25 qps', st.fps === 25, st.fps);
  confere('webcam virtual em 1280×720', st.cam[0] === 1280 && st.cam[1] === 720, st.cam.join(' '));
  confere('gravação em 1280×720 MP4', st.rec.res === '1280x720' && st.rec.fmt === 'mp4', JSON.stringify(st.rec));
  confere('fica guardado nas preferências', st.salvo && st.salvo.rec.fmt === 'mp4' && st.salvo.cam.w === 1280, JSON.stringify(st.salvo));
  const q = await ev(`await W(2500); return P.loopQps();`);
  confere('o motor anda a ~25 qps', q >= 23 && q <= 27, q);
  // grava 3 s e confere o arquivo
  const arq = await ev(`const R = P.recorder; R.opts.after = 'nada'; R.opts.start = 'now'; R.opts.stop = 'manual'; const n0 = R.files.length; R.arm ? R.arm() : R.start(); await W(3200); R.stop();
    for (let i = 0; i < 120 && R.files.length === n0; i++) await W(250); const f = R.files[R.files.length - 1]; return f ? f.path : null;`);
  confere('a gravação saiu', !!arq, arq);
  if (arq) {
    let txt = ''; try { execFileSync(FF, ['-hide_banner', '-i', arq], { stdio: 'pipe' }); } catch (e) { txt = String(e.stderr || ''); }
    const m = /Video: (\w+).*?, (\d+)x(\d+)/.exec(txt), pr = m ? m[1] + ',' + m[2] + ',' + m[3] : txt.slice(-200);
    confere('o arquivo é MP4 H.264 em 1280×720', /\.mp4$/i.test(arq) && pr === 'h264,1280,720', arq.split(/[\\/]/).pop() + ' · ' + pr);
  }
  // webcam: liga em 1280×720 (só na versão com a peça nativa)
  const wc = await ev(`if (!P.webcam.disponivel) return 'sem'; const r = await P.webcam.ligar(); await W(1500); const e = P.webcam.enviados; await P.webcam.desligar(); return { ok: r.ok, motivo: r.motivo, enviados: e, buf: P.webcam.buf ? P.webcam.buf.length : 0 };`);
  if (wc === 'sem') confere('webcam virtual não disponível aqui (só conferido o formato)', true);
  else if (wc.motivo === 'sem-obs') confere('webcam virtual: OBS não instalado, conferido só o formato', true, JSON.stringify(wc));
  else confere('webcam virtual liga em 1280×720 e manda quadros', wc.ok && wc.enviados > 10 && wc.buf === 1280 * 720 * 3 / 2, JSON.stringify(wc));
  confere('sem erro no console do programa', !(await ev(`return (window.__erros || []).length;`)));
} catch (e) { confere('a bateria rodou até o fim', false, String(e && e.message || e)); }
await ev(`P.aplicaSaidas({}); const p = await window.projDesktop.prefs.get(); delete p.saidas; await window.projDesktop.prefs.set(p); return 1;`).catch(() => { });
console.log(`${ok} OK, ${ruim} falha(s)`); ws.close(); process.exit(ruim ? 1 : 0);
