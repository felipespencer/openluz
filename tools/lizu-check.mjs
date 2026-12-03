// Bateria do OpenLuz Lízu (plano 17-02).
//   node tools/lizu-check.mjs motor     converte todas as amostras pelo motor (sem janela) e confere cada saída:
//                                       todo quadro é chave, tamanho par, de pé, ≤ 4096 × 2304, sem metadado de rotação,
//                                       ritmo constante, cor do HDR perto da referência SDR; só som e cortado = erro claro.
//   node tools/lizu-check.mjs janela    (programa aberto com --lizu na porta 9333) janela, fila, conversão pela janela e
//                                       troca dos clipes no OpenLuz aberto
//   node tools/lizu-check.mjs tocar     (OpenLuz aberto na porta 9333) cada saída toca para a frente, para trás e pulando
//                                       sem quadro perdido
// Amostras: node tools/lizu-gerar-amostras.mjs (em %TEMP%\openluz-lizu-amostras).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { PASTA, TODAS, ALFA } from './lizu-gerar-amostras.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..'), FF = path.join(HERE, 'ffmpeg', 'ffmpeg.exe');
const L = createRequire(import.meta.url)(path.join(ROOT, 'lizu-main.js'));
const SAIDAS = path.join(os.tmpdir(), 'openluz-lizu-saidas');
const modo = process.argv[2] || 'motor';
let ok = 0, ruim = 0; const confere = (nome, passou, obs = '') => { passou ? ok++ : ruim++; console.log((passou ? 'OK    ' : 'FALHA ') + nome + (obs !== '' ? '  [' + obs + ']' : '')); };
const mb = (n) => (n / 1048576).toFixed(1).replace('.', ',') + ' MB';

// quadros da saída: quantos e quantos não são chave (showinfo diz iskey de cada quadro)
function quadros(f) {
  const r = spawnSync(FF, ['-hide_banner', '-i', f, '-an', '-vf', 'showinfo', '-f', 'null', '-'], { maxBuffer: 1 << 28 }).stderr.toString();
  const linhas = r.split(/\r?\n/).filter(l => /Parsed_showinfo.*\bn:\s*\d+/.test(l));
  const ult = linhas.length ? /pts_time:([\d.]+)/.exec(linhas[linhas.length - 1]) : null;
  return { n: linhas.length, naoChave: linhas.filter(l => /iskey:0/.test(l)).length, ultimo: ult ? +ult[1] : 0 };
}
// luz, contraste e saturação de um quadro (o 45º), em 64 × 36: HDR mal convertido perde contraste e saturação
function cor(f) {
  const b = spawnSync(FF, ['-hide_banner', '-loglevel', 'error', '-i', f, '-vf', 'trim=start_frame=45,scale=64:36,format=rgb24', '-frames:v', '1', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 24 }).stdout;
  const n = b.length / 3; let sat = 0, sy = 0, sy2 = 0;
  for (let i = 0; i < b.length; i += 3) { const R = b[i], G = b[i + 1], B = b[i + 2]; sat += Math.max(R, G, B) - Math.min(R, G, B); const y = 0.2126 * R + 0.7152 * G + 0.0722 * B; sy += y; sy2 += y * y; }
  const luz = sy / n; return { luz: Math.round(luz), contraste: Math.round(Math.sqrt(sy2 / n - luz * luz)), sat: Math.round(sat / n) };
}

if (modo === 'motor') {
  fs.rmSync(SAIDAS, { recursive: true, force: true }); fs.mkdirSync(SAIDAS, { recursive: true });
  const tabela = [];
  for (const { f, espera, nota } of TODAS) {
    const src = path.join(PASTA, f);
    if (!fs.existsSync(src)) { confere(f, false, 'amostra não existe: rode tools/lizu-gerar-amostras.mjs'); continue; }
    const t0 = Date.now();
    let r = null, erro = '';
    try { r = await L.converter(src, { saida: path.join(SAIDAS, f + '.proj.mp4') }).promessa; } catch (e) { erro = e.message; }
    const seg = ((Date.now() - t0) / 1000).toFixed(1);
    const restos = fs.readdirSync(SAIDAS).filter(x => x.endsWith('.tmp'));
    if (espera === 'erro') {
      confere(`${f} (${nota}): erro claro, sem saída pela metade`, !!erro && !r && !restos.length, erro);
      tabela.push([f, nota, erro ? 'erro esperado' : 'FALHA', '', '', seg, erro]);
      continue;
    }
    if (!r) { confere(`${f}${nota ? ' (' + nota + ')' : ''}`, false, erro); tabela.push([f, nota, 'FALHA', '', '', seg, erro]); continue; }
    const s = L.lerSonda(spawnSync(FF, ['-hide_banner', '-i', r.out]).stderr.toString());
    const q = quadros(r.out);
    const qs = quadros(src), passo = r.info.fps > 0 ? 1 / r.info.fps : 0;
    const esperados = Math.round((qs.ultimo + passo) * r.fps);   // pelo vídeo, não pelo som (o som pode ser mais longo)
    const problemas = [];
    if (q.naoChave) problemas.push(q.naoChave + ' quadros não chave');
    if (s.codec !== 'h264' || s.pix !== 'yuv420p') problemas.push(s.codec + '/' + s.pix);
    if (s.w % 2 || s.h % 2) problemas.push('tamanho ímpar ' + s.w + 'x' + s.h);
    if (Math.max(s.w, s.h) > 4096 || Math.min(s.w, s.h) > 2304) problemas.push('grande demais ' + s.w + 'x' + s.h);
    if (s.rotacao) problemas.push('ainda tem rotação ' + s.rotacao);
    if (Math.abs(q.n - esperados) > Math.max(2, esperados * 0.04)) problemas.push(`quadros ${q.n} (esperava ~${esperados})`);
    if (/girado/.test(f) && !(s.h > s.w)) problemas.push('não ficou de pé: ' + s.w + 'x' + s.h);
    if (/anamorfico/.test(f) && !(Math.abs(s.w / s.h - 16 / 9) < 0.02)) problemas.push('proporção ' + (s.w / s.h).toFixed(3));
    if (/sem-som/.test(f) ? s.temSom : (!/gif|hap|dxv|gigante|alfa|opaco/.test(f) && !s.temSom)) problemas.push('som errado');
    if (/^hdr/.test(f)) {
      const ref = cor(path.join(PASTA, 'sdr-ref.mp4')), c = cor(r.out), txt = `luz ${c.luz}/${ref.luz} contraste ${c.contraste}/${ref.contraste} saturação ${c.sat}/${ref.sat}`;
      if (Math.abs(c.luz - ref.luz) > ref.luz * 0.15 || c.contraste < ref.contraste * 0.75 || c.sat < ref.sat * 0.8) problemas.push('desbotado: ' + txt);
      else problemas.push('(' + txt + ' do SDR)');
    }
    const reais = problemas.filter(p => !p.startsWith('('));
    confere(`${f}${nota ? ' (' + nota + ')' : ''} → ${s.w}x${s.h} ${r.fps} q/s, ${q.n} quadros todos chave`, !reais.length, problemas.join('; '));
    tabela.push([f, nota, reais.length ? 'FALHA' : 'ok', mb(r.antes), mb(r.depois), seg, problemas.join('; ') || `${s.w}x${s.h} ${r.fps} q/s`]);
  }
  // transparência (17-03): com "Manter" sai .alfa.proj.mp4 de altura dobrada; a metade de baixo é o alfa do original
  const cinza = (args, w, h) => { const b = spawnSync(FF, ['-hide_banner', '-loglevel', 'error', ...args, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 28 }).stdout; return b && b.length >= w * h ? b.subarray(0, w * h) : null; };
  const difMedia = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
  for (const f of [...ALFA, 'opaco-4444.mov']) {
    const src = path.join(PASTA, f); if (!fs.existsSync(src)) { confere(f, false, 'amostra não existe'); continue; }
    let r = null, erro = '';
    try { r = await L.converter(src, { alfa: true, pasta: SAIDAS }).promessa; } catch (e) { erro = e.message; }
    if (!r) { confere(`${f} com alfa`, false, erro); continue; }
    if (f.startsWith('opaco')) { confere(`${f}: alfa todo opaco sai comum (${path.basename(r.out)})`, !/\.alfa\./.test(r.out) && !r.alfa); continue; }
    const s = L.lerSonda(spawnSync(FF, ['-hide_banner', '-i', r.out]).stderr.toString()), q = quadros(r.out);
    const W = s.w, H2 = s.h / 2, problemas = [];
    if (!/\.alfa\.proj\.mp4$/.test(r.out)) problemas.push('nome ' + path.basename(r.out));
    if (s.codec !== 'h264' || s.pix !== 'yuv420p') problemas.push(s.codec + '/' + s.pix);
    if (q.naoChave) problemas.push(q.naoChave + ' quadros não chave');
    if (W % 2 || s.h % 4) problemas.push('tamanho ' + W + 'x' + s.h);
    if (Math.max(W, s.h) > 4096 || W * s.h > 4096 * 2304) problemas.push('grande demais ' + W + 'x' + s.h);
    if (Math.abs(W / H2 - r.info.w / r.info.h) > 0.02) problemas.push('proporção da metade ' + (W / H2).toFixed(3));
    if (!/openluz-alfa/.test(spawnSync(FF, ['-hide_banner', '-i', r.out]).stderr.toString())) problemas.push('sem o comentário openluz-alfa');
    // um quadro a 1 s: alfa do original (no tamanho da saída) contra a metade de baixo trazida de volta à faixa cheia
    const vpx = r.info.vpx ? ['-c:v', r.info.vpx] : [];
    const orig = cinza([...vpx, '-i', src, '-ss', '1', '-vf', `format=rgba,alphaextract,scale=${W}:${H2}:flags=lanczos`], W, H2);
    const baixo = cinza(['-i', r.out, '-ss', '1', '-vf', `crop=${W}:${H2}:0:${H2},scale=in_range=tv:out_range=pc`], W, H2);
    const cima = cinza(['-i', r.out, '-ss', '1', '-vf', `crop=${W}:${H2}:0:0`], W, H2);
    let txt = '';
    if (!orig || !baixo) problemas.push('não li o quadro');
    else {
      const d = difMedia(orig, baixo); let transp = 0, opaco = 0; for (const v of orig) { if (v < 8) transp++; else if (v > 247) opaco++; }
      txt = `alfa ±${d.toFixed(2)}/255, ${Math.round(100 * transp / orig.length)}% transparente`;
      if (d > 3) problemas.push('alfa diferente: ' + txt);
      if (!transp || !opaco) problemas.push('o quadro não tem as duas partes: ' + txt);
      if (cima && difMedia(cima, baixo) < 2) problemas.push('a metade de cima é igual à de baixo');
    }
    confere(`${f} → ${path.basename(r.out)} ${W}x${s.h} (${txt})`, !problemas.length, problemas.join('; '));
  }
  // limites: 1080p com alfa = 1920×2160; 4K com alfa cabe na área da placa
  const t1 = L.tamanhoSaida({ w: 1920, h: 1080, sar: 1, rotacao: 0 }, 'manter', true), t4 = L.tamanhoSaida({ w: 3840, h: 2160, sar: 1, rotacao: 0 }, 'manter', true);
  confere(`1080p com alfa = ${t1.w}x${t1.h * 2}`, t1.w === 1920 && t1.h === 1080);
  confere(`4K com alfa = ${t4.w}x${t4.h * 2} (cabe em 4096 e na área)`, t4.h * 2 <= 4096 && t4.w * t4.h * 2 <= 4096 * 2304 && Math.abs(t4.w / t4.h - 16 / 9) < 0.01);
  // "Tirar (fundo preto)": o .proj.mp4 comum, fundo preto onde era transparente
  {
    let r = null, erro = ''; try { r = await L.converter(path.join(PASTA, 'alfa-png.mov'), { alfa: false, saida: path.join(SAIDAS, 'tirar.proj.mp4') }).promessa; } catch (e) { erro = e.message; }
    const s = r && L.lerSonda(spawnSync(FF, ['-hide_banner', '-i', r.out]).stderr.toString());
    const px = r && cinza(['-i', r.out, '-ss', '1', '-vf', 'crop=8:8:0:0,scale=in_range=tv:out_range=pc'], 8, 8);
    confere('Tirar: .proj.mp4 comum, canto transparente vira preto', !!r && s.h === r.info.h && !!px && Math.max(...px) < 12, erro || (px ? 'canto ' + Math.max(...px) : ''));
  }
  // a fila nunca apaga nem muda o original
  const intactos = TODAS.every(({ f }) => fs.existsSync(path.join(PASTA, f)));
  confere('nenhum original apagado', intactos);
  fs.writeFileSync(path.join(SAIDAS, 'tabela.md'), '| Amostra | Caso | Resultado | Antes | Depois | Tempo (s) | Obs. |\n|---|---|---|---|---|---|---|\n' + tabela.map(l => '| ' + l.join(' | ') + ' |').join('\n') + '\n');
  console.log('\ntabela em ' + path.join(SAIDAS, 'tabela.md'));
}

// ---------- janela: abre o programa com --lizu (pasta de dados à parte), e confere janela, atalho e troca de clipes ----------
if (modo === 'janela') {
  const { spawn } = await import('node:child_process');
  const PORTA = 9333, base = 'http://127.0.0.1:' + PORTA, espera = (ms) => new Promise(r => setTimeout(r, ms));
  const ud = path.join(os.tmpdir(), 'openluz-lizu-teste'); fs.rmSync(ud, { recursive: true, force: true }); fs.mkdirSync(ud, { recursive: true });
  const ELECTRON = path.join(ROOT, 'node_modules/electron/dist/electron.exe');
  const abre = (args) => spawn(ELECTRON, ['.', `--remote-debugging-port=${PORTA}`, ...args], { cwd: ROOT, env: { ...process.env, PROJ_USERDATA: ud, PROJ_TEST: '' }, stdio: 'ignore', detached: true });
  const paginas = async () => { try { return (await (await fetch(base + '/json')).json()).filter(p => p.type === 'page'); } catch { return []; } };
  const conecta = async (titulo) => {
    let pg = null; for (let i = 0; i < 80 && !pg; i++) { pg = (await paginas()).find(p => p.title === titulo); if (!pg) await espera(250); }
    if (!pg) throw new Error('janela não achada: ' + titulo);
    const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } };
    const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
    const clica = async (expr) => { const p = await ev(`const e = (${expr}); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`); if (!p) throw new Error('não achei: ' + expr);
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); await espera(300); };
    return { ws, send, ev, clica, fecha: () => ws.close() };
  };
  const saida = path.join(os.tmpdir(), 'openluz-lizu-janela'); fs.rmSync(saida, { recursive: true, force: true }); fs.mkdirSync(saida, { recursive: true });
  // cópias das amostras numa pasta própria (o "ao lado do original" grava aqui, sem sujar as amostras)
  const pasta = path.join(saida, 'videos'); fs.mkdirSync(pasta);
  for (const f of ['h264.mp4', 'h264.mov', 'girado-90.mp4', 'cortado.mp4', 'so-som.m4a']) fs.copyFileSync(path.join(PASTA, f), path.join(pasta, f));
  let proc = null;
  try {
    proc = abre(['--lizu']);
    const lz = await conecta('OpenLuz Lízu');
    await espera(800);
    const titulos = (await paginas()).map(p => p.title);
    confere('--lizu sem OpenLuz: abre só a janela do Lízu', titulos.length === 1 && titulos[0] === 'OpenLuz Lízu', JSON.stringify(titulos));
    const visual = await lz.ev(`const cs = (s) => getComputedStyle(document.querySelector(s));
      return { titulo: document.querySelector('.nome-prog').textContent, fonte: cs('.nome-prog').fontSize, azul: cs('.barra-tit').backgroundImage.includes('rgb(0, 0, 128)'), botoes: [...document.querySelectorAll('.barra-tit .bt-tit')].map(b => b.getAttribute('aria-label')),
        menus: [...document.querySelectorAll('#menu span')].map(s => s.textContent), alfaLigada: [...document.querySelectorAll('#alfa button')].every(b => !b.disabled) && document.querySelector('#alfa button.on')?.dataset.v === 'manter', status: document.querySelectorAll('.status span').length };`);
    confere('visual da maquete: título 15 px na barra azul, _ □ ×, menus, transparência ligada em Manter, barra de status', visual.titulo === 'OpenLuz Lízu' && visual.fonte === '15px' && visual.azul && visual.botoes.join() === 'Minimizar,Maximizar,Fechar' && visual.menus.join() === 'Arquivo,Editar,Fila,Ajuda' && visual.alfaLigada && visual.status === 2, JSON.stringify(visual));
    // Transparência (17-03): clique real em "Tirar" muda a opção no processo principal; volta para "Manter"
    await lz.clica(`document.querySelector('#alfa button[data-v="tirar"]')`);
    const tirou = await lz.ev(`await W(300); return { on: document.querySelector('#alfa button.on')?.dataset.v, nota: document.getElementById('alfaNota').textContent, op: (await window.lizu.estado()).opcoes.alfa };`);
    await lz.clica(`document.querySelector('#alfa button[data-v="manter"]')`);
    const voltou = await lz.ev(`await W(300); return (await window.lizu.estado()).opcoes.alfa;`);
    confere('Transparência: clique em Tirar e em Manter muda a opção', tirou.on === 'tirar' && tirou.op === 'tirar' && /preto/.test(tirou.nota) && voltou === 'manter', JSON.stringify({ ...tirou, voltou }));
    // atalho de novo com o Lízu aberto: a segunda cópia sai e a mesma janela continua
    const p2 = abre(['--lizu']); const saiu = await new Promise(r => { const t = setTimeout(() => r(false), 8000); p2.on('exit', () => { clearTimeout(t); r(true); }); });
    await espera(500);
    confere('atalho de novo: a segunda cópia sai, a janela do Lízu é a mesma', saiu && (await paginas()).length === 1);
    // fila: pasta inteira; o cortado e o só som viram erro claro e a fila segue
    await lz.ev(`await window.lizu.opcoes({ trocar: true, onde: 'lado' }); await window.lizu.adicionar([${JSON.stringify(pasta)}]); for (let i = 0; i < 40; i++) { const e = await window.lizu.estado(); if (e.fila.every(x => x.info)) break; await W(250); } return 1;`);
    const fila1 = await lz.ev(`const e = await window.lizu.estado(); return e.fila.map(x => [x.path.split(/[\\\\/]/).pop(), x.estado]);`);
    confere('pasta arrastada: os 4 vídeos na fila (o .m4a só de som fica fora), o cortado já com erro', fila1.length === 4 && fila1.filter(x => x[1] === 'erro').length === 1 && !fila1.some(x => /m4a$/.test(x[0])), JSON.stringify(fila1));
    await lz.ev(`await window.lizu.adicionar([${JSON.stringify(path.join(pasta, 'so-som.m4a'))}]); for (let i = 0; i < 20; i++) { const e = await window.lizu.estado(); if (e.fila.every(x => x.info)) break; await W(250); } return 1;`);
    const soSom = await lz.ev(`const e = await window.lizu.estado(); const x = e.fila.find(x => /m4a$/.test(x.path)); return x && [x.estado, x.erro];`);
    confere('o .m4a arrastado sozinho entra e dá erro claro (só som)', soSom && soSom[0] === 'erro' && /só som/.test(soSom[1]), JSON.stringify(soSom));
    const linhas = await lz.ev(`await W(300); return [...document.querySelectorAll('#fila tr')].map(tr => tr.innerText.replace(/\\s+/g, ' ').trim());`);
    confere('a tabela mostra o original e a previsão do preparado', linhas.length === 5 && linhas.some(l => /h264\.mp4.*640×360.*Na fila.*640×360.*~/.test(l)) && linhas.some(l => /girado-90.*360×640/.test(l)), JSON.stringify(linhas.slice(0, 3)));
    // agora abre o OpenLuz (sem --lizu) com um clipe apontando para h264.mp4, no ar
    const p3 = abre([]); await new Promise(r => { const t = setTimeout(r, 8000); p3.on('exit', () => { clearTimeout(t); r(); }); });
    const ol = await conecta('OpenLuz');
    const orig = path.join(pasta, 'h264.mp4').replace(/\\/g, '/');
    const li = await ol.ev(`for (let i = 0; i < 60 && !window.projecionista; i++) await W(250); const P = window.projecionista, S = P.state; for (const d of document.querySelectorAll('.dlgOver')) d.remove();
      const li = S.layers.length - 1; await P.putPath(li, 0, ${JSON.stringify(orig)}, 'h264.mp4'); for (let i = 0; i < 40 && !(S.layers[li].clips[0] && S.layers[li].clips[0].dur); i++) await W(250);
      S.layers[li].clips[0].fx = []; S.layers[li].clips[0].opacity = 0.5; P.trigger(li, 0); await W(500); return li;`);
    // converter pela janela, com clique de verdade no botão
    await lz.clica(`document.getElementById('go')`);
    let fim = null; for (let i = 0; i < 240 && !fim; i++) { await espera(500); const e = await lz.ev(`const e = await window.lizu.estado(); return e.rodando ? null : e.fila.map(x => [x.path.split(/[\\\\/]/).pop(), x.estado, x.out ? x.out.split(/[\\\\/]/).pop() : '']);`); if (e) fim = e; }
    confere('Preparar todos: os 3 válidos prontos, os 2 com erro continuam com erro', fim && fim.filter(x => x[1] === 'pronto').length === 3 && fim.filter(x => x[1] === 'erro').length === 2, JSON.stringify(fim));
    const nomes = (fim || []).filter(x => x[1] === 'pronto').map(x => x[2]).sort();
    confere('mesmo nome com extensão diferente não se atropela (h264.mp4 e h264.mov)', nomes.includes('h264.proj.mp4') && (nomes.includes('h264.mov.proj.mp4') || nomes.includes('h264.mp4.proj.mp4')) && new Set(nomes).size === nomes.length, JSON.stringify(nomes));
    confere('originais intactos e sem .tmp sobrando', ['h264.mp4', 'h264.mov', 'girado-90.mp4', 'cortado.mp4', 'so-som.m4a'].every(f => fs.statSync(path.join(pasta, f)).size === fs.statSync(path.join(PASTA, f)).size) && !fs.readdirSync(pasta).some(f => f.endsWith('.tmp')));
    await espera(1500);
    const troca = await ol.ev(`const S = window.projecionista.state, L = S.layers[${li}], c = L.clips[0]; return { path: c && c.path, opac: c && c.opacity, noAr: L.on === 0 };`);
    confere('o clipe no OpenLuz aberto passou para o preparado dele, com os ajustes e no ar', /h264(\.mp4)?\.proj\.mp4$/.test(troca.path || '') && troca.opac === 0.5 && troca.noAr, JSON.stringify(troca));
    // fechar o OpenLuz com o Lízu aberto: o Lízu continua
    await ol.ev(`window.projDesktop.quit(); return 1;`).catch(() => { }); ol.fecha(); await espera(2500);
    const sobrou = (await paginas()).map(p => p.title);
    confere('fechar o OpenLuz deixa o Lízu aberto', sobrou.length === 1 && sobrou[0] === 'OpenLuz Lízu', JSON.stringify(sobrou));
    await lz.clica(`document.getElementById('btFechar')`); lz.fecha(); await espera(2500);
    confere('fechar o Lízu (última janela) fecha o programa', (await paginas()).length === 0);
  } catch (e) { confere('a parte janela rodou até o fim', false, String(e && e.message || e)); }
  try { if (proc && proc.pid) (await import('node:child_process')).execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { }
}

// ---------- tocar: cada saída do "motor" no OpenLuz aberto (node tools/compare/abre-dev.mjs 9333), indo, voltando e pulando ----------
// A cada quadro de tela compara o quadro que devia aparecer (o do tempo do player) com o que aparece: atrasado = mais de 1 de
// diferença. Pulo: quanto tempo até o quadro certo aparecer.
if (modo === 'tocar') {
  const base = 'http://127.0.0.1:' + (process.env.PROJ_CDP || 9333), espera = (ms) => new Promise(r => setTimeout(r, ms));
  const pg = (await (await fetch(base + '/json')).json()).find(p => p.type === 'page' && p.title === 'OpenLuz');
  const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w.has(d.id)) { w.get(d.id)(d); w.delete(d.id); } };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: `(async () => { const P = window.projecionista, S = P.state, W = ms => new Promise(r => setTimeout(r, ms)), Q = () => new Promise(r => requestAnimationFrame(r)); ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
  const qps = await ev(`for (const d of document.querySelectorAll('.dlgOver')) d.remove(); await W(1500); return P.loopQps();`);
  console.log('motor do OpenLuz a ' + qps + ' qps' + (qps < 25 ? '  (abaixo do normal de ~30: as medidas podem oscilar)' : ''));
  const saidas = fs.readdirSync(SAIDAS).filter(f => f.endsWith('.proj.mp4') && (!process.env.LIZU_SO || f.includes(process.env.LIZU_SO))).sort();   // LIZU_SO=trecho: só esses
  const tabela = [];
  // transparente (17-03): clipe na camada de cima, Solid Color vermelho na de baixo; a composição (lida no tamanho do clipe)
  // contra o quadro do original decodificado pelo ffmpeg posto sobre vermelho
  const sobreVermelho = async (f, arq) => {
    const orig = fs.readdirSync(PASTA).find(x => x.replace(/\.[^.]+$/, '') === f.replace(/\.alfa\.proj\.mp4$/, '') && ALFA.has(x));
    if (!orig) { confere(f + ' sobre vermelho', false, 'original não achado'); return; }
    const r = await ev(`if (S.layers.length < 2) return { erro: 'precisa de 2 camadas' };
      const cima = 0, baixo = S.layers.length - 1;
      for (const li of [cima, baixo]) { P.eject(li); for (let c = 0; c < S.layers[li].clips.length; c++) if (S.layers[li].clips[c]) P.clearCell(li, c); }
      P.putSource(baixo, 0, 'solidcolor'); P.trigger(baixo, 0);
      await P.putPath(cima, 0, ${JSON.stringify(arq)}, ${JSON.stringify(f)}); const c = S.layers[cima].clips[0];
      for (let i = 0; i < 80 && !(c.player && c.player.ready); i++) await W(100);
      const p = c.player; c.fit = 'stretch'; c.tr.mode = 'loop'; P.trigger(cima, 0); await W(400);
      const fichas = { alfa: !!c.alfaEmpilhado, w: c.w, h: c.h, pw: p.w, ph: p.h, thumb: (c.thumb || '').slice(0, 22) };
      P.C.seekClip(c, 1.0); for (let i = 0; i < 40; i++) { await Q(); if (Math.abs(p.frameIndex - p.indexAt(1.0)) <= 0 && p.frame) break; }
      p.paused = true; await W(200); P.render();
      const E = P.engine, n = p.frameIndex, rd = E.beginReadTex(E.comp.t, c.w, c.h); let buf = null;
      for (let i = 0; i < 100 && !buf; i++) { buf = E.pollReadClipFrame(rd); if (!buf) await W(10); }
      p.paused = false; P.eject(cima); P.eject(baixo); P.clearCell(cima, 0); P.clearCell(baixo, 0);
      let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      return { ...fichas, n, fps: p.fps || 0, png: btoa(s) };`);
    if (r.erro) { confere(f + ' sobre vermelho', false, r.erro); return; }
    const got = Buffer.from(r.png, 'base64'), W = r.w, H = r.h, prob = [];
    if (!r.alfa) prob.push('não reconheceu como transparente');
    if (r.ph !== H * 2) prob.push(`altura do clipe ${H} (arquivo ${r.ph})`);
    if (!r.thumb.startsWith('data:image/png')) prob.push('miniatura sem transparência');
    const vpx = /vp9/.test(orig) ? ['-c:v', 'libvpx-vp9'] : [];
    const ref = spawnSync(FF, ['-hide_banner', '-loglevel', 'error', ...vpx, '-i', path.join(PASTA, orig), '-vf', `select='eq(n\,${r.n})',scale=${W}:${H}:flags=lanczos,format=rgba`, '-frames:v', '1', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 }).stdout;
    if (!ref || ref.length < W * H * 4 || got.length < W * H * 4) prob.push('não li os quadros');
    else {
      let d = 0, dBorda = 0, nb = 0;
      for (let i = 0; i < W * H * 4; i += 4) {
        const a = ref[i + 3] / 255, e = [ref[i] * a + 255 * (1 - a), ref[i + 1] * a, ref[i + 2] * a];
        const di = (Math.abs(got[i] - e[0]) + Math.abs(got[i + 1] - e[1]) + Math.abs(got[i + 2] - e[2])) / 3; d += di;
        if (a > 0.05 && a < 0.95) { dBorda += di; nb++; }
      }
      d /= W * H; dBorda = nb ? dBorda / nb : 0;
      if (d > 3) prob.push(`diferença média ${d.toFixed(2)}/255`);
      prob.push(`(média ±${d.toFixed(2)}/255, na borda macia ±${dBorda.toFixed(2)} em ${nb} px)`);
    }
    const reais = prob.filter(p => !p.startsWith('('));
    confere(`${f} sobre vermelho = original sobre vermelho (${W}x${H}, quadro ${r.n})`, !reais.length, prob.join('; '));
    tabela.push([f + ' sobre vermelho', reais.length ? 'FALHA' : 'ok', prob.join('; ')]);
  };
  for (const f of saidas) {
    const arq = path.join(SAIDAS, f).replace(/\\/g, '/');
    try {
      const r = await ev(`const li = S.layers.length - 1; P.eject(li); for (let c = 0; c < S.layers[li].clips.length; c++) if (S.layers[li].clips[c]) P.clearCell(li, c);
        await P.putPath(li, 0, ${JSON.stringify(arq)}, ${JSON.stringify(f)}); const c = S.layers[li].clips[0];
        for (let i = 0; i < 80 && !(c.player && c.player.ready); i++) await W(100);
        const p = c.player; if (!p || !p.ready) return { erro: 'não carregou (' + (c.player ? 'player sem ready' : 'sem player próprio') + ')' };
        c.tr.mode = 'loop'; c.tr.dir = 1; P.trigger(li, 0); await W(600);
        const medir = async (ms) => { let n = 0, atras = 0; const vistos = new Set(), t0 = performance.now();
          while (performance.now() - t0 < ms) { await Q(); const want = p.indexAt(p.time); n++; if (p.frameIndex < 0 || Math.abs(p.frameIndex - want) > 1) atras++; vistos.add(p.frameIndex); }
          return { n, atras, vistos: vistos.size }; };
        const frente = await medir(2500);
        c.tr.dir = -1; await W(300); const tras = await medir(2500); c.tr.dir = 1;
        const pulos = []; const dur = p.duration || 1;
        for (let k = 0; k < 10; k++) { const t = ((k * 0.37 + 0.11) % 0.9) * dur; P.C.seekClip(c, t); const alvo = p.indexAt(t), t0 = performance.now(); let ms = -1;
          while (performance.now() - t0 < 1000) { await Q(); if (Math.abs(p.frameIndex - p.indexAt(p.time)) <= 1 && Math.abs(p.indexAt(p.time) - alvo) <= 3) { ms = Math.round(performance.now() - t0); break; } } pulos.push(ms); await W(150); }
        P.eject(li); return { allIntra: p.allIntra, quadros: p.samples.length, frente, tras, pulos };`);
      if (r.erro) { confere(f, false, r.erro); tabela.push([f, 'FALHA', r.erro]); continue; }
      const pf = r.frente.atras / r.frente.n, pt = r.tras.atras / r.tras.n, pior = Math.max(...r.pulos), falhou = r.pulos.filter(x => x < 0).length;
      const passou = r.allIntra && pf <= 0.05 && pt <= 0.05 && !falhou && pior <= 250;
      const obs = `frente ${(pf * 100).toFixed(1)} % atrasado, ré ${(pt * 100).toFixed(1)} %, pulos até ${pior} ms${falhou ? ', ' + falhou + ' pulo(s) sem chegar' : ''}${r.allIntra ? '' : ', NÃO é todo intra'}`;
      confere(`${f} toca indo, voltando e pulando`, passou, obs);
      tabela.push([f, passou ? 'ok' : 'FALHA', obs]);
      if (/\.alfa\.proj\.mp4$/.test(f)) await sobreVermelho(f, arq);
    } catch (e) { confere(f, false, String(e.message || e).slice(0, 160)); tabela.push([f, 'FALHA', String(e.message || e).slice(0, 160)]); }
  }
  fs.writeFileSync(path.join(SAIDAS, 'tabela-tocar.md'), `Motor do OpenLuz a ${qps} qps.\n\n| Preparado | Resultado | Medida |\n|---|---|---|\n` + tabela.map(l => '| ' + l.join(' | ') + ' |').join('\n') + '\n');
  console.log('\ntabela em ' + path.join(SAIDAS, 'tabela-tocar.md'));
  ws.close();
}

console.log(`${ok} OK, ${ruim} falha(s)`); process.exit(ruim ? 1 : 0);
