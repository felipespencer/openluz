// OpenLuz Lízu — prepara vídeos para rodarem lisos indo e voltando (plano 17-02).
// Converte qualquer vídeo para H.264 "todo intra" (cada quadro é chave, como o "Preparar" do clipe) e grava
// nome.proj.mp4 ao lado do original ou numa pasta, sem nunca apagar nem sobrescrever o original.
// O motor (sondar, montar os argumentos, converter, fila) não depende do Electron: roda também no node puro
// (tools/lizu-check.mjs). A janela e o IPC ficam em instalarLizu(), que só o main.js chama.
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');

// os mesmos parâmetros do "Preparar" do clipe (main.js prepareMedia): H.264 todo intra
const INTRA_V = ['-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-g', '1', '-keyint_min', '1', '-bf', '0', '-pix_fmt', 'yuv420p'];
const EXT_VIDEO = new Set(['mp4', 'mov', 'm4v', 'mkv', 'webm', 'avi', 'wmv', 'asf', 'mts', 'm2ts', 'ts', 'mpg', 'mpeg', 'vob', 'flv', '3gp', '3g2', 'ogv', 'ogg', 'gif', 'mxf', 'dv', 'divx', 'f4v']);
const MAX_LADO = 4096, MAX_CURTO = 2304, MAX_FPS = 60;   // 4096 × 2304: o maior quadro que a placa decodifica em H.264 (nível 5.2)

function findFfmpeg(base) {
  const cands = [path.join(base || __dirname, 'tools', 'ffmpeg', 'ffmpeg.exe'), path.join(process.resourcesPath || '', 'ffmpeg', 'ffmpeg.exe')];
  for (const c of cands) { try { if (fs.existsSync(c)) return c; } catch { } }
  return 'ffmpeg';
}

// nome da saída: nome.proj.mp4 ao lado do original ou na pasta escolhida
function saidaDe(src, pasta, alfa = false) {
  const nome = path.basename(src).replace(/\.[^.]+$/, '') + (alfa ? '.alfa.proj.mp4' : '.proj.mp4');   // .alfa.: o OpenLuz junta cor e alfa (17-03)
  return path.join(pasta || path.dirname(src), nome);
}

// ---------- sondar: lê o que o ffmpeg -i diz (não há ffprobe no instalador) ----------
function sondar(src, ff = findFfmpeg()) {
  return new Promise((resolve) => {
    let err = '';
    let p; try { p = spawn(ff, ['-hide_banner', '-i', src], { windowsHide: true }); } catch (e) { return resolve({ erro: 'ffmpeg não encontrado: ' + e.message }); }
    p.stderr.on('data', (d) => { err += d.toString(); });
    p.on('error', (e) => resolve({ erro: 'ffmpeg não encontrado: ' + e.message }));
    p.on('close', async () => { const info = lerSonda(err); if (info.alfa) info.alfa = await temTransparencia(src, info, ff); resolve(info); });
  });
}
// canal de alfa no formato não quer dizer transparência (ProRes 4444 e GIF costumam vir opacos): olha o alfa de até 30
// quadros espalhados; só conta se algum ponto fica abaixo de 250
function temTransparencia(src, info, ff = findFfmpeg()) {
  return new Promise((resolve) => {
    const passo = Math.max(1, Math.round((info.fps || 30) * Math.max(info.duracao || 1, 1) / 30));
    const args = ['-hide_banner', ...(info.vpx ? ['-c:v', info.vpx] : []), '-i', src, '-map', '0:v:0', '-vf', `select='not(mod(n\\,${passo}))',format=rgba,alphaextract,signalstats,metadata=print:key=lavfi.signalstats.YMIN`, '-fps_mode', 'passthrough', '-frames:v', '30', '-an', '-f', 'null', '-'];
    let err = '', p; try { p = spawn(ff, args, { windowsHide: true }); } catch { return resolve(false); }
    p.stderr.on('data', (d) => { err += d.toString(); }); p.on('error', () => resolve(false));
    p.on('close', () => { const v = [...err.matchAll(/YMIN=(\d+)/g)].map(m => +m[1]); resolve(v.length > 0 && Math.min(...v) < 250); });
  });
}
function lerSonda(txt) {
  const info = { duracao: 0, temVideo: false, temSom: false, w: 0, h: 0, sar: 1, fps: 0, codec: '', pix: '', hdr: '', entrelacado: false, rotacao: 0, bits: 8, alfa: false };
  const dur = /Duration: (\d+):(\d+):([\d.]+)/.exec(txt); if (dur) info.duracao = (+dur[1]) * 3600 + (+dur[2]) * 60 + (+dur[3]);
  const linhas = txt.split(/\r?\n/);
  const iv = linhas.findIndex(l => /Stream #\d+:\d+.*: Video: /.test(l) && !/\(attached pic\)/.test(l));
  info.temSom = linhas.some(l => /Stream #\d+:\d+.*: Audio: /.test(l));
  if (iv < 0) {
    const ultima = linhas.map(l => l.trim()).filter(Boolean).pop() || '';
    if (/Invalid data|moov atom not found|could not find codec|End of file|Error|No such file/i.test(txt) && !info.temSom) info.erro = 'Não consegui ler este arquivo (cortado ou corrompido?): ' + ultima.replace(/^.*?: /, '');
    else if (info.temSom) info.erro = 'Este arquivo não tem imagem, só som.';
    else info.erro = 'Não consegui ler este arquivo: ' + ultima;
    return info;
  }
  info.temVideo = true;
  const l = linhas[iv];
  const cod = /Video: (\w+)/.exec(l); info.codec = cod ? cod[1] : '';
  // pix_fmt e, entre parênteses, faixa, cores e entrelaçado: "yuv420p10le(tv, bt2020nc/bt2020/smpte2084, top first)"
  const pf = /Video: [^,]+, ([a-z0-9_]+)(?:\(([^)]*)\))?/.exec(l);
  if (pf) {
    info.pix = pf[1]; const par = pf[2] || '';
    if (/smpte2084/.test(par)) info.hdr = 'pq'; else if (/arib-std-b67/.test(par)) info.hdr = 'hlg';
    if (/top first|bottom first|top coded first|bottom coded first/.test(par)) info.entrelacado = true;
  }
  const bits = /(9|10|12|16)(le|be)/.exec(info.pix || ''); if (bits) info.bits = +bits[1];
  info.alfa = /^(yuva|rgba|bgra|argb|abgr|gbrap|ya|pal8)/.test(info.pix || '');
  const wh = /, (\d{2,5})x(\d{2,5})/.exec(l); if (wh) { info.w = +wh[1]; info.h = +wh[2]; }
  const sar = /\[SAR (\d+):(\d+)/.exec(l); if (sar && +sar[2]) info.sar = (+sar[1]) / (+sar[2]) || 1;
  const fps = /, ([\d.]+) fps/.exec(l), tbr = /, ([\d.]+) tbr/.exec(l);
  info.fps = fps ? +fps[1] : tbr ? +tbr[1] : 0; info.tbr = tbr ? +tbr[1] : 0;
  // rotação: "displaymatrix: rotation of -90.00 degrees" (ou "rotate : 90" nos mais antigos), logo abaixo do stream
  for (let i = iv + 1; i < Math.min(linhas.length, iv + 12); i++) {
    if (/Stream #/.test(linhas[i])) break;
    if (/alpha_mode\s*:\s*1/.test(linhas[i]) && /^vp[89]$/.test(info.codec)) { info.alfa = true; info.vpx = info.codec === 'vp9' ? 'libvpx-vp9' : 'libvpx'; }   // WebM com alfa: só o libvpx lê o alfa
    const r = /rotation of (-?[\d.]+) degrees/.exec(linhas[i]) || /rotate\s*:\s*(-?\d+)/.exec(linhas[i]);
    if (r) info.rotacao = ((Math.round(+r[1] / 90) * 90) % 360 + 360) % 360;   // para o tamanho só importa se deita (90/270)
  }
  return info;
}

// tamanho de saída: aplica rotação e pixel não quadrado, depois o limite escolhido e o da placa; sempre par
function tamanhoSaida(info, resolucao, alfa = false) {
  let w = Math.round(info.w * (info.sar || 1)), h = info.h;
  if (info.rotacao === 90 || info.rotacao === 270) [w, h] = [h, w];
  const deitado = w >= h;
  let longo = MAX_LADO, curto = MAX_CURTO;
  if (resolucao === '1080p') { longo = 1920; curto = 1080; } else if (resolucao === '720p') { longo = 1280; curto = 720; }
  const maxW = deitado ? longo : curto, maxH = deitado ? curto : longo;
  const k = Math.min(1, maxW / w, maxH / h);
  const par = (n) => Math.max(2, Math.round(n / 2) * 2);
  let W = w * k, H = h * k;
  // com alfa o arquivo tem a altura dobrada: o quadro inteiro ainda tem de caber na placa (lado até 4096, área até 4096×2304)
  if (alfa) { const q = Math.min(1, MAX_LADO / (2 * H), MAX_LADO / W, Math.sqrt(MAX_LADO * MAX_CURTO / (W * 2 * H))); if (q < 1) { const baixo = (n) => Math.max(2, Math.floor(n * q / 2) * 2); return { w: baixo(W), h: baixo(H) }; } }
  return { w: par(W), h: par(H) };
}

// quadros por segundo da saída, constante: celular grava com ritmo variável e a média sai torta (20,23 fps);
// o tbr é o ritmo de base. Encosta no padrão mais próximo (até 3 %) e não passa de 60.
const PADROES = [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60];
function ritmo(info) {
  // tbr = 2 × fps é o ritmo de campos (entrelaçado), não o de quadros: aí vale o fps
  const r = info.fps > 0 ? info.tbr / info.fps : 0;
  let f = info.tbr > info.fps && info.tbr <= MAX_FPS * 1.03 && Math.abs(r - 2) > 0.02 ? info.tbr : info.fps;
  if (!(f > 0 && f < 1000)) f = 30;
  const perto = PADROES.filter(p => Math.abs(f - p) / p <= 0.03).sort((a, b) => Math.abs(f - a) - Math.abs(f - b))[0];
  return Math.min(MAX_FPS, perto || f);
}

// argumentos do ffmpeg para uma entrada já sondada
function montarArgs(src, out, info, op = {}) {
  const alfa = !!(op.alfa && info.alfa);
  const { w, h } = tamanhoSaida(info, op.resolucao || 'manter', alfa);
  const vf = [];
  if (info.entrelacado) vf.push('bwdif=mode=send_frame');
  if (info.hdr) {
    // HDR (iPhone, câmeras novas) → SDR bt709: sem isto fica desbotado. Branco de referência em 203 nits (BT.2408);
    // mobius 0.8 deixa passar reto até 80 % do branco e só comprime os brilhos (medido no 17-02: o mais perto do SDR)
    vf.push('zscale=t=linear:npl=203', 'format=gbrpf32le', 'zscale=p=bt709', 'tonemap=mobius:param=0.8:desat=0', 'zscale=t=bt709:m=bt709:r=tv');
  }
  const fps = ritmo(info);
  const args = ['-y', '-hide_banner', '-nostats', '-progress', 'pipe:1', ...(info.vpx ? ['-c:v', info.vpx] : []), '-i', src];
  if (alfa) {
    // transparência (17-03): cor em cima, alfa embaixo como cinza em faixa de vídeo (16–235; o navegador devolve 0–255), mesma largura
    const pre = vf.length ? vf.join(',') + ',' : '';
    args.push('-filter_complex', `[0:v:0]${pre}scale=${w}:${h}:flags=lanczos,setsar=1,format=rgba,split[c][a];[c]scale=out_range=tv,format=yuv420p[cc];[a]alphaextract,format=gray,scale=out_range=tv,format=yuv420p[aa];[cc][aa]vstack,format=yuv420p[v]`, '-map', '[v]');
  } else {
    // sem alfa: o fundo transparente vira preto (premultiplicar zera a cor onde o alfa é zero)
    if (info.alfa) vf.push('format=rgba', 'premultiply=inplace=1');
    vf.push(`scale=${w}:${h}:flags=lanczos:out_range=tv`, 'setsar=1', 'format=yuv420p');   // out_range: MJPEG e celulares vêm em faixa cheia (yuvj)
    args.push('-map', '0:v:0', '-vf', vf.join(','));
  }
  const som = info.temSom && op.som !== 'tirar';
  if (som) args.push('-map', '0:a:0');
  args.push('-fps_mode', 'cfr', '-r', String(+fps.toFixed(3)), ...INTRA_V,
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-sn', '-dn', '-map_metadata', '-1');
  if (som) args.push('-c:a', 'aac', '-b:a', '192k', '-ac', '2'); else args.push('-an');
  args.push('-movflags', '+faststart', '-f', 'mp4', out);
  if (alfa) args.splice(args.indexOf('-movflags'), 0, '-metadata', 'comment=openluz-alfa');
  return { args, w, h: alfa ? h * 2 : h, fps, alfa };
}

// converte um arquivo; grava num .tmp e só renomeia no fim (nunca deixa um .proj.mp4 pela metade)
function converter(src, op = {}, onProgress = () => { }, ff = findFfmpeg()) {
  let proc = null, cancelado = false;
  const promessa = (async () => {
    const info = await sondar(src, ff);
    if (info.erro) throw new Error(info.erro);
    const out = op.saida || saidaDe(src, op.pasta, !!(op.alfa && info.alfa));
    if (path.resolve(out).toLowerCase() === path.resolve(src).toLowerCase()) throw new Error('A saída seria o próprio original: escolha outra pasta.');
    const tmp = out + '.tmp';
    const { args, w, h, fps, alfa } = montarArgs(src, tmp, info, op);
    await new Promise((resolve, reject) => {
      let err = '';
      try { proc = spawn(ff, args, { windowsHide: true }); } catch (e) { return reject(e); }
      proc.on('error', (e) => reject(new Error('ffmpeg não encontrado: ' + e.message)));
      proc.stderr.on('data', (d) => { err = (err + d.toString()).slice(-4000); });
      proc.stdout.on('data', (d) => { const m = /out_time_us=(\d+)/.exec(d.toString()); if (m && info.duracao) onProgress(Math.min(0.99, (+m[1] / 1e6) / info.duracao)); });
      proc.on('close', (code) => {
        if (cancelado) { try { fs.rmSync(tmp, { force: true }); } catch { } return reject(new Error('cancelado')); }
        if (code !== 0) { try { fs.rmSync(tmp, { force: true }); } catch { } return reject(new Error('A conversão falhou: ' + err.split(/\r?\n/).filter(Boolean).slice(-2).join(' '))); }
        resolve();
      });
    });
    try { fs.rmSync(out, { force: true }); } catch { }
    fs.renameSync(tmp, out);
    onProgress(1);
    return { src, out, antes: fs.statSync(src).size, depois: fs.statSync(out).size, w, h, fps, alfa, info };
  })();
  return { promessa, cancelar: () => { cancelado = true; if (proc) try { proc.kill(); } catch { } } };
}

// expande pastas em vídeos (sem entrar em pastas escondidas; .proj.mp4 já preparados ficam de fora)
function expandir(caminhos) {
  const out = [];
  const anda = (p, fundo) => {
    let st; try { st = fs.statSync(p); } catch { return; }
    if (st.isDirectory()) { if (fundo > 6) return; let ents = []; try { ents = fs.readdirSync(p); } catch { } for (const e of ents.sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }))) if (!e.startsWith('.') && !e.startsWith('$')) anda(path.join(p, e), fundo + 1); return; }
    const ext = path.extname(p).slice(1).toLowerCase();
    if (fundo === 0 || (EXT_VIDEO.has(ext) && !/\.proj\.(mp4|mov)$/i.test(p))) out.push({ path: p, size: st.size });
  };
  for (const c of caminhos) anda(c, 0);
  return out;
}

// ---------- janela e IPC (só no Electron) ----------
let win = null;
function instalarLizu({ ipcMain, aoConverter, log = () => { } }) {
  const { BrowserWindow, dialog, shell } = require('electron');
  const fila = [];   // { id, path, size, estado: 'espera'|'convertendo'|'pronto'|'erro'|'pulado', prog, out, depois, erro }
  let seq = 0, rodando = null, girando = false, seguir = false, opcoes = { resolucao: 'manter', som: 'manter', alfa: 'manter', onde: 'lado', pasta: '', trocar: true }, parar = false;
  // tamanho de saída previsto para cada vídeo já lido, com as opções de agora (a tabela mostra antes de converter)
  const previa = () => { for (const x of fila) if (x.info && !x.info.erro && x.estado !== 'pronto') { const al = !!(x.info.alfa && opcoes.alfa !== 'tirar'), t = tamanhoSaida(x.info, opcoes.resolucao, al); x.saida = { w: t.w, h: t.h, fps: ritmo(x.info), alfa: al }; } };
  const estado = () => { previa(); return { fila, rodando: girando, opcoes }; };
  const manda = () => { if (win && !win.isDestroyed()) win.webContents.send('lizu:fila', estado()); };
  const roda = async () => {
    if (girando) return; girando = true; parar = false;
    for (;;) {
      const it = fila.find(x => x.estado === 'espera' && x.info); if (!it || parar) break;
      const op = { resolucao: opcoes.resolucao, som: opcoes.som, alfa: opcoes.alfa !== 'tirar', pasta: opcoes.onde === 'pasta' && opcoes.pasta ? opcoes.pasta : '' };
      // dois originais com o mesmo nome e extensões diferentes (clipe.mov e clipe.mp4) não podem cair no mesmo .proj.mp4
      const al = !!(op.alfa && it.info.alfa); it.out = saidaDe(it.path, op.pasta, al);
      if (fila.some(x => x !== it && x.out && x.estado !== 'espera' && x.out.toLowerCase() === it.out.toLowerCase())) it.out = path.join(path.dirname(it.out), path.basename(it.path) + (al ? '.alfa.proj.mp4' : '.proj.mp4'));   // clipe.mov.proj.mp4
      if (fs.existsSync(it.out) && !it.substituir) {
        const r = win && !win.isDestroyed() ? dialog.showMessageBoxSync(win, { type: 'question', title: 'OpenLuz Lízu', message: path.basename(it.out) + ' já existe.', detail: 'Substituir pelo novo ou pular este arquivo?', buttons: ['Substituir', 'Pular', 'Substituir todos'], defaultId: 0, cancelId: 1, noLink: true }) : 0;
        if (r === 1) { it.estado = 'pulado'; manda(); continue; }
        if (r === 2) for (const x of fila) x.substituir = true;
      }
      it.estado = 'convertendo'; it.prog = 0; manda();
      const t0 = Date.now();
      rodando = converter(it.path, { ...op, saida: it.out }, (f) => { it.prog = f; manda(); });
      try {
        const r = await rodando.promessa;
        Object.assign(it, { estado: 'pronto', prog: 1, depois: r.depois, w: r.w, h: r.h, alfa: !!r.alfa, segundos: (Date.now() - t0) / 1000 });
        log('lizu', 'pronto: ' + r.out);
        if (opcoes.trocar && aoConverter) try { aoConverter(r.src, r.out); } catch { }
      } catch (e) {
        if (e.message === 'cancelado') { it.estado = 'espera'; it.prog = 0; parar = true; }
        else { it.estado = 'erro'; it.erro = e.message; log('lizu', 'erro em ' + it.path + ': ' + e.message); }
      }
      rodando = null; manda();
    }
    rodando = null; girando = false; if (!fila.some(x => x.estado === 'espera')) seguir = false; manda();
  };
  // entra na fila e é lido na hora (tamanho, duração, ritmo); .proj.mp4 já preparado entra como "pulado"
  ipcMain.handle('lizu:adicionar', async (e, caminhos) => {
    const novos = [];
    for (const f of expandir((caminhos || []).map(String))) {
      if (fila.some(x => x.path.toLowerCase() === f.path.toLowerCase() && x.estado !== 'pronto')) continue;
      const it = { id: ++seq, path: f.path, size: f.size, estado: /\.proj\.(mp4|mov)$/i.test(f.path) ? 'pulado' : 'espera', ja: /\.proj\.(mp4|mov)$/i.test(f.path), prog: 0, info: null };
      fila.push(it); novos.push(it);
    }
    manda();
    for (const it of novos) {
      it.info = await sondar(it.path);
      if (it.info.erro && it.estado === 'espera') { it.estado = 'erro'; it.erro = it.info.erro; }
      manda();
    }
    if (seguir) roda();
    return fila.length;
  });
  ipcMain.handle('lizu:escolher', async (e, tipo) => {
    const r = await dialog.showOpenDialog(win, tipo === 'pasta' ? { properties: ['openDirectory'] } : { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Vídeos', extensions: [...EXT_VIDEO] }, { name: 'Todos', extensions: ['*'] }] });
    return r.canceled ? [] : r.filePaths;
  });
  ipcMain.handle('lizu:remover', (e, ids) => { for (const id of ids || []) { const i = fila.findIndex(x => x.id === id && x.estado !== 'convertendo'); if (i >= 0) fila.splice(i, 1); } manda(); });
  ipcMain.handle('lizu:limparProntos', () => { for (let i = fila.length - 1; i >= 0; i--) if (fila[i].estado === 'pronto' || fila[i].estado === 'pulado') fila.splice(i, 1); manda(); });
  ipcMain.handle('lizu:opcoes', (e, o) => { opcoes = { ...opcoes, ...(o || {}) }; manda(); return opcoes; });
  ipcMain.handle('lizu:converter', () => { for (const x of fila) if (x.estado === 'erro' && x.info && !x.info.erro) { x.estado = 'espera'; x.erro = ''; } seguir = true; roda(); });
  ipcMain.handle('lizu:cancelar', () => { parar = true; seguir = false; if (rodando) rodando.cancelar(); });
  ipcMain.handle('lizu:estado', () => estado());
  ipcMain.handle('lizu:disco', (e, alvo) => { try { const s = fs.statfsSync(alvo || (fila[0] ? path.dirname(fila[0].path) : require('node:os').homedir())); return s.bavail * s.bsize; } catch { return -1; } });
  ipcMain.handle('lizu:mostrar', (e, p) => { if (p) shell.showItemInFolder(String(p)); });
  ipcMain.handle('lizu:janela', (e, acao) => { if (!win || win.isDestroyed()) return; if (acao === 'min') win.minimize(); else if (acao === 'max') { if (win.isMaximized()) win.unmaximize(); else win.maximize(); } else if (acao === 'fechar') win.close(); });
}
function abrirJanelaLizu({ preload, url, icon }) {
  const { BrowserWindow } = require('electron');
  if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); return win; }
  win = new BrowserWindow({ width: 760, height: 520, minWidth: 560, minHeight: 360, frame: false, backgroundColor: '#c0c0c0', title: 'OpenLuz Lízu', icon, show: false,
    webPreferences: { preload, contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => { win = null; });
  win.loadURL(url);
  return win;
}
const janelaLizu = () => (win && !win.isDestroyed() ? win : null);

module.exports = { temTransparencia, ritmo, INTRA_V, findFfmpeg, saidaDe, sondar, lerSonda, tamanhoSaida, montarArgs, converter, expandir, instalarLizu, abrirJanelaLizu, janelaLizu, EXT_VIDEO };
