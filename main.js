// OpenLuz — processo principal (Electron).
// Serve a pasta app/ por um esquema próprio (app://projecionista/), abre a janela de controle
// e põe cada janela de saída no monitor que a tela pede.
const { app, crashReporter, dialog, BrowserWindow, Menu, protocol, net, session, screen, ipcMain, shell, desktopCapturer, utilityProcess, MessageChannelMain, powerSaveBlocker } = require('electron');
let fechando = false;   // a página já confirmou o fechamento (ou o app está saindo): o X fecha de verdade
const { Readable } = require('node:stream');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { LaserCube } = require('./lasercube.js');
const { criaConector } = require('./mcp-main.js');
const { INTRA_V, instalarLizu, abrirJanelaLizu, janelaLizu } = require('./lizu-main.js');   // os parâmetros do H.264 todo intra, os mesmos no "Preparar" do clipe e no Lízu

// Baterias de teste: PROJ_USERDATA põe o programa noutra pasta de dados (chaves, composições e trava próprias).
if (process.env.PROJ_USERDATA) app.setPath('userData', process.env.PROJ_USERDATA);
// Uma cópia só por pasta de dados: duas abertas brigavam pela composição salva e pelas janelas de saída, e a tela piscava
// (Felipe, 2026-11-09: "tá piscando o openluz todo errado"). Abrir de novo só traz a que já está aberta para a frente.
let mainWin = null;
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
// OpenLuz Lízu (17-02): o atalho "OpenLuz Lízu" abre o mesmo programa com --lizu. Sem o OpenLuz aberto, abre só a janela
// do Lízu; com ele aberto, a segunda cópia sai e esta abre (ou traz para a frente) a janela do Lízu.
const SO_LIZU = process.argv.includes('--lizu');
// OpenLuz Algodão-doce (18-02): o atalho abre o mesmo programa com --algodao, o modo leve para PC fraco com 2 projetores
const ALGODAO = process.argv.includes('--algodao');
const abrirLizu = () => abrirJanelaLizu({ preload: path.join(__dirname, 'app', 'lizu', 'preload.js'), url: 'app://projecionista/lizu/index.html', icon: path.join(__dirname, 'build', 'icon.ico') });
const abrirOpenLuz = () => { if (mainWin && !mainWin.isDestroyed()) { if (mainWin.isMinimized()) mainWin.restore(); mainWin.show(); mainWin.focus(); } else if (app.isReady()) { fechando = false; createMain(); } };
app.on('second-instance', (_e, argv) => { if (argv.includes('--lizu')) { if (app.isReady()) abrirLizu(); } else abrirOpenLuz(); });

// Renomeado de OpenLume para OpenLuz (2026-11-09): a pasta de dados leva o nome do produto, então os dados da antiga (preferências,
// chaves da IA, composições, presets, certificado do celular, armazenamento da página) são copiados uma vez para a nova, arquivo por
// arquivo e sem sobrescrever, pulando os caches. Uma marca na pasta nova evita repetir; a pasta antiga fica intacta.
try {
  const velha = path.join(app.getPath('appData'), 'OpenLume'), nova = app.getPath('userData'), marca = path.join(nova, '.migrado-de-openlume');
  if (fs.existsSync(velha) && !fs.existsSync(marca)) {
    fs.mkdirSync(nova, { recursive: true });
    const pular = new Set(['Cache', 'Code Cache', 'GPUCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'Crashpad', 'DevToolsActivePort', 'lockfile', 'SingletonLock', 'SingletonCookie', 'SingletonSocket', 'blob_storage', 'Shared Dictionary', 'ShaderCache', 'GrShaderCache', 'Service Worker', 'VideoDecodeStats', 'component_crx_cache', 'extensions_crx_cache']);
    for (const nome of fs.readdirSync(velha)) { if (pular.has(nome)) continue; try { fs.cpSync(path.join(velha, nome), path.join(nova, nome), { recursive: true, force: false, errorOnExist: false }); } catch { } }
    try { fs.renameSync(path.join(nova, 'openlume.log'), path.join(nova, 'openluz.log')); } catch { }
    fs.writeFileSync(marca, new Date().toISOString());
  }
} catch { }

// ---------- registro de travamentos ----------
// Tudo que derruba o programa vai para openluz.log na pasta de dados (menu OpenLuz →
// Abrir o registro): erros do processo principal, janela que caiu (com o motivo do Chromium),
// processo de GPU que caiu, e os erros que a própria janela manda. Os minidumps ficam em crashDumps.
const LOG_FILE = () => path.join(app.getPath('userData'), 'openluz.log');
let lastCrash = '';
function logLine(kind, msg) {
  try { const f = LOG_FILE(); try { if (fs.statSync(f).size > 2e6) fs.renameSync(f, f + '.old'); } catch { } fs.appendFileSync(f, new Date().toISOString() + ' [' + kind + '] ' + String(msg).replace(/\r?\n/g, ' | ').slice(0, 4000) + '\n'); } catch { }
}
process.on('uncaughtException', (e) => { logLine('principal', (e && e.stack) || e); });
process.on('unhandledRejection', (e) => { logLine('principal-promise', (e && e.stack) || e); });
try { crashReporter.start({ submitURL: '', uploadToServer: false, compress: false }); } catch { }
const RECOVER_FILE = () => path.join(app.getPath('userData'), 'recuperar.txt');
const GPU_FILE = () => path.join(app.getPath('userData'), 'placa-caiu.txt');   // hora da última reabertura por queda da placa
// toda saída por app.exit (queda da placa, reabrir sozinho) desliga antes a saída do laser, como o before-quit faz no fechar normal
let desligaLaser = () => { };
const sairJa = () => { desligaLaser(); setTimeout(() => app.exit(0), 150); };
app.on('child-process-gone', (_e, d) => {
  logLine('processo', (d.type || '?') + ' ' + (d.name || '') + ' caiu: ' + d.reason + ' (código ' + d.exitCode + ')');
  if (d.type === 'GPU' && !process.env.PROJ_TEST && !relaunching) {
    // depois que o processo de GPU cai, o WebGL desta sessão não volta confiável: reabre o programa
    // inteiro (a janela já salvou a composição automática ao perder o contexto) e recupera ao abrir
    relaunching = true;
    try { fs.writeFileSync(RECOVER_FILE(), 'a placa de vídeo travou (' + d.reason + ' ' + d.exitCode + ')'); } catch { }
    // segunda queda em menos de um minuto: reabrir de novo viraria um abre-e-fecha sem fim (e as saídas piscando no projetor)
    let antes = 0; try { antes = +fs.readFileSync(GPU_FILE(), 'utf8') || 0; } catch { }
    if (Date.now() - antes < 60000) {
      logLine('processo', 'a placa de vídeo caiu duas vezes em menos de um minuto: o programa não reabre sozinho de novo');
      try { fs.unlinkSync(GPU_FILE()); } catch { }
      fechando = true;
      dialog.showMessageBox({ type: 'error', title: 'OpenLuz', message: 'A placa de vídeo caiu duas vezes seguidas.', detail: 'O OpenLuz não vai reabrir sozinho de novo. Atualize o driver da placa de vídeo ou reinicie o computador e abra o programa outra vez; a composição automática volta na abertura.', buttons: ['Fechar'], noLink: true }).finally(() => app.exit(0));
      return;
    }
    logLine('processo', 'reabrindo o programa por causa da placa de vídeo');
    try { fs.writeFileSync(GPU_FILE(), String(Date.now())); } catch { }
    setTimeout(() => { app.relaunch(); sairJa(); }, 1200);
  }
});
let relaunching = false;
// opções de teste da placa de vídeo: PROJ_FLAGS="disable-accelerated-video-decode,use-angle=gl"
for (const f of (process.env.PROJ_FLAGS || '').split(',').map(s => s.trim()).filter(Boolean)) { const [k, v] = f.split('='); if (v != null) app.commandLine.appendSwitch(k, v); else app.commandLine.appendSwitch(k); logLine('abriu', 'opção: --' + f); }

const APP_DIR = path.join(__dirname, 'app');
const MIME = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska', ogv: 'video/ogg', avi: 'video/x-msvideo', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', avif: 'image/avif', svg: 'image/svg+xml',
  // modelos 3D e o que vem com eles (texturas, .bin do GLTF, .mtl do OBJ)
  glb: 'model/gltf-binary', gltf: 'model/gltf+json', bin: 'application/octet-stream', obj: 'text/plain', mtl: 'text/plain', fbx: 'application/octet-stream', stl: 'model/stl', ply: 'application/octet-stream', '3mf': 'model/3mf', dae: 'model/vnd.collada+xml', tga: 'image/x-tga', ktx2: 'image/ktx2' };
const MEDIA_EXT = new Set(Object.keys(MIME));
const LIST_HIDE = new Set(['bin', 'mtl', 'tga', 'ktx2']);   // servidos (o modelo precisa), mas não aparecem como arquivo na lista
// arquivos do disco são servidos em app://projecionista/media/<caminho em base64url>, com Range
// (o vídeo precisa pular dentro do arquivo)
let bancoMiniatura = async () => new Response('', { status: 404 });   // 19-02: definida junto com o banco, mais abaixo
function serveMedia(req, enc) {
  let file; try { file = Buffer.from(enc.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'); } catch { return new Response('caminho inválido', { status: 400 }); }
  let st; try { st = fs.statSync(file); } catch { return new Response('não encontrado', { status: 404 }); }
  const ext = path.extname(file).slice(1).toLowerCase();
  if (!st.isFile() || !MEDIA_EXT.has(ext)) return new Response('não é mídia', { status: 403 });
  const size = st.size, type = MIME[ext], range = req.headers.get('range');
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let start = m && m[1] ? +m[1] : 0, end = m && m[2] ? +m[2] : size - 1; end = Math.min(end, size - 1);
    if (start > end) return new Response('', { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
    return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })), { status: 206, headers: { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
  }
  return new Response(Readable.toWeb(fs.createReadStream(file)), { headers: { 'Content-Type': type, 'Content-Length': String(size), 'Accept-Ranges': 'bytes' } });
}
// pastas de onde a pessoa escolhe arquivos
function roots() {
  const out = [];
  for (const [name, key] of [['Vídeos', 'videos'], ['Imagens', 'pictures'], ['Área de trabalho', 'desktop'], ['Documentos', 'documents'], ['Downloads', 'downloads']]) { try { out.push({ name, path: app.getPath(key) }); } catch { } }
  for (const l of 'CDEFGHIJKLMNOPQRSTUVWXYZ') { const d = l + ':\\'; try { if (fs.existsSync(d)) out.push({ name: 'Disco ' + l + ':', path: d }); } catch { } }
  return out;
}
function listDir(dir) {
  const ents = fs.readdirSync(dir, { withFileTypes: true });
  const dirs = [], files = [];
  for (const e of ents) {
    if (e.name.startsWith('.') || e.name.startsWith('$')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) dirs.push({ name: e.name, path: full });
    else if (e.isFile() && MEDIA_EXT.has(path.extname(e.name).slice(1).toLowerCase()) && !LIST_HIDE.has(path.extname(e.name).slice(1).toLowerCase())) { let size = 0; try { size = fs.statSync(full).size; } catch { } files.push({ name: e.name, path: full, size }); }
  }
  const col = (a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true });
  return { dir, dirs: dirs.sort(col), files: files.sort(col) };
}
// ---------- preparar vídeo: H.264 "todo intra" (cada quadro é chave), como o DXV do Resolume ----------
function findFfmpeg() {
  const cands = [path.join(__dirname, 'tools', 'ffmpeg', 'ffmpeg.exe'), path.join(process.resourcesPath || '', 'ffmpeg', 'ffmpeg.exe')];
  for (const c of cands) { try { if (fs.existsSync(c)) return c; } catch { } }
  return 'ffmpeg';   // no PATH
}
const preparing = new Map();   // caminho de saída → processo
function prepareMedia(src, fmt, onProgress) {
  return new Promise((resolve, reject) => {
    const ext = fmt === 'dxv' ? '.proj.mov' : '.proj.mp4';
    const out = src.replace(/\.[^.\\/]+$/, '') + ext;
    if (preparing.has(out)) return reject(new Error('já está sendo preparado'));
    const args = ['-y', '-hide_banner', '-nostats', '-progress', 'pipe:1', '-i', src];
    if (fmt === 'dxv') args.push('-c:v', 'dxv', '-an', out);
    else args.push(...INTRA_V, '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '192k', out);
    let dur = 0, err = '';
    let p;
    try { p = spawn(findFfmpeg(), args, { windowsHide: true }); } catch (e) { return reject(e); }
    preparing.set(out, p);
    p.on('error', (e) => { preparing.delete(out); reject(new Error('ffmpeg não encontrado: ' + e.message)); });
    p.stderr.on('data', (d) => { const s = d.toString(); err += s.slice(-2000); const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(s); if (m && !dur) dur = (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]); });
    p.stdout.on('data', (d) => { const m = /out_time_us=(\d+)/.exec(d.toString()); if (m && dur) onProgress(Math.min(0.99, (+m[1] / 1e6) / dur)); });
    p.on('close', (code) => { preparing.delete(out); if (code === 0 && fs.existsSync(out)) resolve({ path: out, size: fs.statSync(out).size }); else reject(new Error('ffmpeg saiu com código ' + code + ': ' + err.split('\n').filter(Boolean).slice(-2).join(' '))); });
  });
}
const PREFS_FILE = () => path.join(app.getPath('userData'), 'prefs.json');
const COMP_DIR = () => path.join(app.getPath('userData'), 'composicoes');
const REC_DIR = (dir) => dir || path.join(app.getPath('videos'), 'OpenLuz');
const safeName = (name) => { const s = String(name).replace(/[\\/:*?"<>|]/g, '').trim(); if (!s) throw new Error('nome vazio'); return s; };
const ORIGIN = 'app://projecionista';
const ALLOWED = /^\/[\w./-]+\.(html|css|js|mjs|png|svg|ico|wasm|onnx|txt|ttf)$/;

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);
// a mistura roda na janela de controle e alimenta a saída: ela não pode parar quando a
// janela de controle fica coberta ou minimizada
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
// janela da fonte "Página web" fica fora de todos os monitores: sem isto o Windows a dá como invisível e o Chromium para de desenhar nela
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const PREFS = { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false };

// ---------- tela acordada ----------
// Com uma saída aberta, o sistema não pode apagar a tela nem dormir por inatividade: quem toca só pela APC40 ou pelo MIDI não
// mexe no mouse nem no teclado, e o Windows apagaria o projetor no meio do show. Fechada a última saída, o bloqueio sai.
let acordadoId = null;
function acordado(liga) {
  const ja = acordadoId != null && powerSaveBlocker.isStarted(acordadoId);
  if (liga && !ja) { acordadoId = powerSaveBlocker.start('prevent-display-sleep'); logLine('energia', 'saída aberta: a tela não apaga por inatividade'); }
  else if (!liga && ja) { powerSaveBlocker.stop(acordadoId); acordadoId = null; logLine('energia', 'sem saída aberta: economia de energia de volta ao normal'); }
}

// ---------- monitores ----------
function displayList() {
  const prim = screen.getPrimaryDisplay();
  return screen.getAllDisplays().map((d, i) => ({
    id: String(d.id), label: d.label || ('Monitor ' + (i + 1)), primary: d.id === prim.id,
    x: d.bounds.x, y: d.bounds.y, w: d.bounds.width, h: d.bounds.height, scale: d.scaleFactor,
  }));
}

// ---------- presets de saída, em disco ----------
const PRESET_DIR = () => path.join(app.getPath('userData'), 'saida-presets');
const presetFile = (name) => {
  const safe = String(name).replace(/[\\/:*?"<>|]/g, '').trim();
  if (!safe) throw new Error('nome vazio');
  return path.join(PRESET_DIR(), safe + '.json');
};

// Baterias com imagem (PROJ_ESCONDIDO=1): o programa e as saídas abrem transparentes e sem pegar o mouse, para rodar clipes
// de teste (que piscam) sem nada aparecer na tela de quem está no PC. O desenho continua igual: a captura é a mesma.
const ESCONDIDO = process.env.PROJ_ESCONDIDO ? { opacity: 0, skipTaskbar: true, focusable: false } : {};
function createMain() {
  const win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 1100, minHeight: 680,
    backgroundColor: '#1b1c1f', title: 'OpenLuz', autoHideMenuBar: true,
    webPreferences: { ...PREFS, preload: path.join(APP_DIR, 'preload.js'), additionalArguments: ALGODAO ? ['--algodao'] : [] },
    ...ESCONDIDO,
  });
  mainWin = win;
  if (process.env.PROJ_ESCONDIDO) win.setIgnoreMouseEvents(true);
  win.webContents.on('render-process-gone', (_e, d) => {
    lastCrash = 'a janela caiu: ' + d.reason + ' (código ' + d.exitCode + ')'; logLine('janela', lastCrash + ' — reabrindo');
    if (d.reason !== 'clean-exit' && d.reason !== 'killed' && !win.isDestroyed()) setTimeout(() => { try { win.webContents.reload(); } catch { } }, 500);
  });
  win.webContents.on('unresponsive', () => logLine('janela', 'parou de responder'));
  win.webContents.on('responsive', () => logLine('janela', 'voltou a responder'));
  // janela de saída: output.html?screen=ID&display=<id do monitor | window | auto>
  // "auto" pega o primeiro monitor que não é o do controle e ainda não tem saída aberta
  const taken = new Map();   // display id → janela de saída que o ocupa
  // monitor ligado, tirado ou mudado com o programa aberto: a janela de controle recebe a lista nova
  const avisaMonitores = () => { if (!win.isDestroyed()) win.webContents.send('displays:changed', displayList()); };
  for (const evn of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(evn, avisaMonitores);
  win.on('closed', () => { for (const evn of ['display-added', 'display-removed', 'display-metrics-changed']) screen.removeListener(evn, avisaMonitores); });
  const outWins = new Set();  // todas as janelas de saída abertas (para o botão "Mostrar saídas" trazê-las para a frente)
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(ORIGIN + '/output.html')) return { action: 'deny' };
    const q = new URL(url).searchParams, want = q.get('display') || 'auto';
    const main = screen.getDisplayMatching(win.getBounds());
    let ext = null;
    const livre = (d) => !taken.has(d.id) || taken.get(d.id).isDestroyed();   // janela já destruída não segura o monitor
    if (want === 'auto') ext = screen.getAllDisplays().find(d => d.id !== main.id && livre(d)) || null;
    else if (want !== 'window') ext = screen.getAllDisplays().find(d => String(d.id) === want) || null;
    if (process.env.PROJ_ESCONDIDO) ext = null;   // escondido: nunca em tela cheia num monitor (janela comum, transparente)
    const base = { backgroundColor: '#000000', title: 'OpenLuz — saída', autoHideMenuBar: true, webPreferences: PREFS, ...ESCONDIDO };
    const opts = ext
      ? { ...base, x: ext.bounds.x, y: ext.bounds.y, width: ext.bounds.width, height: ext.bounds.height, fullscreen: true, frame: false }
      : { ...base, width: 960, height: 540 };
    return { action: 'allow', overrideBrowserWindowOptions: opts };
  });
  win.webContents.on('did-create-window', (child, { options }) => {
    if (process.env.PROJ_ESCONDIDO) child.setIgnoreMouseEvents(true);
    outWins.add(child); child.on('closed', () => { outWins.delete(child); acordado(outWins.size > 0); });
    acordado(true);
    if (!options.fullscreen) return;
    const d = screen.getDisplayMatching({ x: options.x, y: options.y, width: options.width, height: options.height });
    taken.set(d.id, child); child.on('closed', () => { if (taken.get(d.id) === child) taken.delete(d.id); });
  });
  // "Mostrar saídas": traz as janelas de saída para a frente sem tirar o foco do controle (window.focus() da página não consegue)
  ipcMain.removeHandler('outputs:show');   // createMain roda de novo quando o OpenLuz reabre com o Lízu aberto
  ipcMain.handle('outputs:show', () => {
    let n = 0;
    for (const w of outWins) { if (w.isDestroyed()) continue; if (w.isMinimized()) w.restore(); w.showInactive(); w.moveTop(); n++; }
    return n;
  });
  win.webContents.on('before-input-event', (ev, input) => {
    if (input.type !== 'keyDown') return;
    // F5 recarrega a janela só no programa de desenvolvimento: no instalado, um toque sem querer jogava fora a composição sem perguntar
    if (input.key === 'F5') { if (!app.isPackaged) win.webContents.reloadIgnoringCache(); ev.preventDefault(); }
    else if (input.key === 'F12') { win.webContents.toggleDevTools(); ev.preventDefault(); }
  });
  // o X da janela de controle não fecha na hora: a página pergunta "salvar e fechar / fechar sem salvar / cancelar"
  // (como o Resolume) e só então pede app:quit. No teste automático e ao sair pelo app.quit() o fechamento é direto.
  // A página confirma que recebeu o pedido (app:closeAck, mandado pelo preload). Sem confirmação em 2 s (janela travada, ou a
  // página nem chegou a carregar), quem pergunta é o processo principal: o X nunca fica sem saída.
  let closeTimer = null, closeDlg = false;
  const semResposta = () => {
    closeTimer = null; if (closeDlg || fechando) return; closeDlg = true;
    logLine('fechar', 'a janela não respondeu ao pedido de fechar em 2 s');
    dialog.showMessageBox(win, { type: 'warning', title: 'OpenLuz', message: 'O OpenLuz não está respondendo.', detail: 'Fechar agora pode perder o que não foi salvo.', buttons: ['Esperar', 'Fechar mesmo assim'], defaultId: 0, cancelId: 0, noLink: true })
      .then((r) => { closeDlg = false; if (r.response === 1) { logLine('fechar', 'fechado sem resposta da janela'); fechando = true; try { win.destroy(); } catch { } app.quit(); } }).catch(() => { closeDlg = false; });
  };
  win.on('close', (e) => {
    if (fechando || process.env.PROJ_TEST) return; e.preventDefault();
    if (closeDlg || closeTimer) return;
    if (win.webContents.isCrashed()) return semResposta();
    closeTimer = setTimeout(semResposta, 2000);
    win.webContents.send('app:closeRequested');
  });
  ipcMain.removeAllListeners('app:closeAck'); ipcMain.removeHandler('app:quit'); ipcMain.removeHandler('app:info'); ipcMain.removeHandler('app:reabrir');
  ipcMain.on('app:closeAck', () => { clearTimeout(closeTimer); closeTimer = null; });
  ipcMain.handle('app:quit', () => { fechando = true; win.close(); });
  ipcMain.handle('app:info', () => ({ version: app.getVersion(), packaged: app.isPackaged, algodao: ALGODAO }));
  // Reabrir no modo normal / no Algodão-doce: a página já salvou; o programa fecha e abre de novo com ou sem --algodao
  ipcMain.handle('app:reabrir', (_e, algodao) => { const args = process.argv.slice(1).filter(a => a !== '--algodao'); if (algodao) args.push('--algodao'); logLine('modo', algodao ? 'reabrindo no Algodão-doce' : 'reabrindo no modo normal'); app.relaunch({ args }); fechando = true; win.close(); });
  require('./ia-main.js').instalar();   // Texto com IA: pedidos e chaves no processo principal
  // fechar o controle fecha as saídas junto; com o Lízu aberto (convertendo), só ele fica e o programa segue
  win.on('closed', () => {
    if (mainWin === win) mainWin = null;
    const lz = janelaLizu();
    if (!lz) return app.quit();
    for (const w of BrowserWindow.getAllWindows()) if (w !== lz && !w.isDestroyed()) w.destroy();
  });
  win.loadURL(ORIGIN + '/index.html');
  return win;
}

app.whenReady().then(async () => {
  // Isolamento de origem (COOP/COEP): libera SharedArrayBuffer, e com ele o WebAssembly com várias threads (segmentação
  // de pessoa 3-4× mais rápida). 'credentialless' deixa carregar imagem/vídeo de outros sites, só sem cookies.
  const withIsolation = (r) => { const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'credentialless'); h.set('Cross-Origin-Resource-Policy', 'same-origin'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); };
  protocol.handle('app', (req) => {
    const u = new URL(req.url);
    let p = decodeURIComponent(u.pathname);
    if (p === '/') p = '/index.html';
    if (u.host === 'projecionista' && p.startsWith('/media/')) return serveMedia(req, p.slice(7));
    if (u.host === 'projecionista' && p.startsWith('/banco-mini/')) return bancoMiniatura(p.slice(12));
    const file = path.join(APP_DIR, p);
    if (u.host !== 'projecionista' || !ALLOWED.test(p) || !file.startsWith(APP_DIR) || !fs.existsSync(file))
      return new Response('não encontrado', { status: 404 });
    // o isolamento só na janela de controle (index.html e o que ela carrega); páginas escondidas (yt.html) embutem iframes de outros sites, e o COEP os bloquearia
    return net.fetch(pathToFileURL(file).toString()).then(r => p === '/yt.html' ? r : withIsolation(r));
  });
  const OK = new Set(['media', 'midi', 'midiSysex', 'fullscreen', 'window-management', 'local-fonts']);   // local-fonts: lista de fontes do Text Block
  // Só as páginas do próprio programa (app://projecionista e a página do celular servida por ele, usada no teste) recebem essas
  // permissões. Um site aberto como fonte "Página web" divide a sessão com a janela de controle: sem este filtro ele ligava a câmera
  // e o microfone sem pergunta, e o endereço dele pode vir dentro de uma composição recebida de outra pessoa.
  const doPrograma = (wc, origem) => {
    let u = ''; try { u = wc && !wc.isDestroyed() ? wc.getURL() : ''; } catch { }
    const o = String(origem || '');
    if (u ? u.startsWith('app://projecionista/') : o.startsWith('app://projecionista')) return true;
    const cel = 'https://127.0.0.1:' + phonePort + '/';
    return !!phonePort && (u ? u.startsWith(cel) : (o + '/').startsWith(cel));
  };
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, det) => cb(OK.has(perm) && doPrograma(wc, det && det.requestingUrl)));
  session.defaultSession.setPermissionCheckHandler((wc, perm, origem) => OK.has(perm) && doPrograma(wc, origem));
  Menu.setApplicationMenu(null);
  // cada abertura começa limpa: a versão do disco é sempre a que roda
  try { await session.defaultSession.clearCache(); } catch {}

  // Servidor HTTP local (só 127.0.0.1): o YouTube embutido exige um referer http(s) (erro 153 sem ele), então a página yt.html é
  // servida daqui em vez do app://. Porta escolhida pelo sistema; a página pergunta por local:port.
  const http = require('http');
  const LOCAL_PAGES = new Set(['/yt.html', '/celular.html']);
  const localSrv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1'); const p = u.pathname;
    if (!LOCAL_PAGES.has(p)) { res.writeHead(404); res.end('não encontrado'); return; }
    fs.readFile(path.join(APP_DIR, p), (err, data) => { if (err) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(data); });
  });
  let localPort = 0;
  localSrv.on('error', (e) => logLine('erro', 'servidor local: ' + (e.message || e)));
  localSrv.listen(0, '127.0.0.1', () => { localPort = localSrv.address().port; });
  ipcMain.handle('local:port', () => localPort);
  // conector para IAs (Fase 16): servidor MCP, desligado até a pessoa ligar em OpenLuz › Conectar IA…
  const conector = criaConector({ app, ipcMain, janela: () => mainWin, log: (k, m) => logLine(k, m), versao: app.getVersion() });
  // Claude dentro do OpenLuz (16-04): a aba Claude conversa com o Claude, que usa as mesmas ferramentas do conector
  require('./claude-chat-main.js').instalarChat({ ipcMain, janela: () => mainWin, conector, chaveClaude: require('./ia-main.js').chaveClaude, log: (k, m) => logLine(k, m) });
  // Celular como fonte: a página /celular (https na rede local, certificado próprio) manda a câmera por WebRTC para a janela.
  // Sinalização mínima: o celular faz POST /celular/oferta com a oferta SDP e fica esperando a resposta; a janela responde por phone:answer.
  const https = require('https'); const os = require('os');
  const certFile = path.join(app.getPath('userData'), 'celular-cert.json'); let cert = null;
  try { cert = JSON.parse(fs.readFileSync(certFile, 'utf8')); } catch { }
  const lanIps = () => { const r = []; for (const l of Object.values(os.networkInterfaces())) for (const a of l) if (a.family === 'IPv4' && !a.internal) r.push(a.address); return r; };
  if (!cert || !cert.ips || JSON.stringify(cert.ips) !== JSON.stringify(lanIps())) {
    try { const sg = require('selfsigned'); const ips = lanIps(); const p = sg.generate([{ name: 'commonName', value: 'OpenLuz' }], { days: 3650, keySize: 2048, extensions: [{ name: 'subjectAltName', altNames: [...ips, '127.0.0.1'].map(ip => ({ type: 7, ip })) }] }); cert = { key: p.private, cert: p.cert, ips }; fs.writeFileSync(certFile, JSON.stringify(cert)); } catch (e) { logLine('erro', 'certificado do celular: ' + (e.message || e)); }
  }
  const phoneOffers = new Map(); let phoneSeq = 0, phonePort = 0;
  // O servidor escuta na rede local, então qualquer aparelho no mesmo Wi-Fi o alcança. Ele só responde a quem traz a chave do
  // momento no endereço (?k=): ela nasce quando a pessoa pede "Celular (câmera)…", vale 10 minutos e para um celular.
  let phoneChave = '', phoneAte = 0;
  const chaveOk = (k) => !!phoneChave && String(k || '') === phoneChave && Date.now() < phoneAte;
  if (cert) {
    const phoneSrv = https.createServer({ key: cert.key, cert: cert.cert }, (req, res) => {
      const u = new URL(req.url, 'https://x'); const p = u.pathname;
      if (!chaveOk(u.searchParams.get('k'))) { res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ erro: 'Este endereço venceu ou não é o que o OpenLuz mostrou. Peça o endereço de novo em Fontes › Celular (câmera).' })); return; }
      if (req.method === 'GET' && (p === '/' || p === '/celular')) { fs.readFile(path.join(APP_DIR, 'celular.html'), (err, data) => { if (err) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(data); }); return; }
      if (req.method === 'POST' && p === '/celular/oferta') {
        let body = ''; req.on('data', (d) => { body += d; if (body.length > 200000) req.destroy(); });
        req.on('end', () => {
          let o; try { o = JSON.parse(body); } catch { res.writeHead(400); res.end('{}'); return; }
          const id = ++phoneSeq; phoneOffers.set(id, res); res.setTimeout(30000, () => { if (phoneOffers.delete(id)) { res.writeHead(504, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ erro: 'o OpenLuz não respondeu' })); } });
          for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed() && w.webContents.getURL().includes('index.html')) w.webContents.send('phone:offer', { id, sdp: String(o.sdp || ''), nome: String(o.nome || 'Celular'), ip: req.socket.remoteAddress });
        }); return;
      }
      res.writeHead(404); res.end('não encontrado');
    });
    phoneSrv.on('error', (e) => logLine('erro', 'servidor do celular: ' + (e.message || e)));
    phoneSrv.listen(0, '0.0.0.0', () => { phonePort = phoneSrv.address().port; });
  }
  // o certificado é nosso: janelas do próprio programa (teste automático) podem abrir a página do celular sem reclamar
  app.on('certificate-error', (ev, _wc, url, _err, _c, cb) => { let ok = false; try { const u = new URL(url); ok = phonePort && +u.port === phonePort && (u.hostname === '127.0.0.1' || lanIps().includes(u.hostname)); } catch { } ev.preventDefault(); cb(ok); });
  ipcMain.handle('phone:info', () => {
    phoneChave = require('node:crypto').randomBytes(4).toString('hex').toUpperCase(); phoneAte = Date.now() + 10 * 60000;   // cada pedido de endereço troca a chave
    return { port: phonePort, ips: lanIps(), urls: lanIps().map(ip => 'https://' + ip + ':' + phonePort + '/celular?k=' + phoneChave), minutos: 10 };
  });
  ipcMain.handle('phone:fechar', () => { phoneChave = ''; return true; });   // a pessoa fechou o diálogo: o endereço deixa de valer
  ipcMain.handle('phone:answer', (_e, id, sdp, erro) => { const res = phoneOffers.get(id); if (!res) return false; phoneOffers.delete(id); if (sdp) phoneChave = ''; /* o celular entrou: a chave não serve para outro */ res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(sdp ? { sdp } : { erro: erro || 'recusado' })); return true; });
  ipcMain.handle('displays', () => displayList());
  ipcMain.handle('power:awake', () => acordadoId != null && powerSaveBlocker.isStarted(acordadoId));
  // ---------- fonte "Captura": telas, janelas e páginas web ----------
  // a imagem chega à janela de controle por getUserMedia com chromeMediaSourceId (captura do Chromium)
  const webPages = new Map();   // chave -> janela escondida que renderiza uma página; o conteúdo é capturado como "aba", sem a janela aparecer
  ipcMain.handle('capture:sources', async () => {
    const pages = new Set([...webPages.values()]);
    const own = new Set(BrowserWindow.getAllWindows().filter(w => !pages.has(w)).map(w => { try { return w.getMediaSourceId(); } catch { return ''; } }));
    const list = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 192, height: 108 }, fetchWindowIcons: false });
    return list.filter(s => !own.has(s.id) && s.name).map(s => ({ id: s.id, name: s.name, kind: s.id.startsWith('screen') ? 'screen' : 'window', thumb: s.thumbnail && !s.thumbnail.isEmpty() ? s.thumbnail.toDataURL() : '' }));
  });
  ipcMain.handle('capture:web:open', async (e, key, url, w, h, opts) => {   // opts: só para depurar (opções extras da janela; opts.wp vai em webPreferences)
    key = String(key); w = Math.max(16, w | 0 || 1920); h = Math.max(16, h | 0 || 1080);
    // o endereço pode vir de uma composição recebida: só http, https e página embutida (data:text/html, usada no teste automático; sem
    // permissão de câmera nem de arquivo, é inofensiva). Nada de file:, app: ou caminho de rede.
    if (!/^(https?:\/\/|data:text\/html[,;])/i.test(String(url))) throw new Error('a fonte Página web só abre endereços http ou https');
    let win = webPages.get(key);
    if (!win || win.isDestroyed()) {
      // a janela precisa estar num monitor para o Windows compor o conteúdo (fora da tela sai branca): fica no canto do monitor principal,
      // invisível (opacidade 0), sem foco, sem receber cliques e fora da barra de tarefas
      const o = {};   // as opções extras ("só para depurar") saíram: deixavam a página pedir uma janela com nodeIntegration ou preload à escolha
      win = new BrowserWindow({ show: true, x: 0, y: 0, width: w, height: h, frame: false, skipTaskbar: true, focusable: false, resizable: false, movable: false, opacity: 0, ...o, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required', ...(o.wp || {}) } });
      win.setIgnoreMouseEvents(true); win.setOpacity(process.env.PROJ_WEB_OPACITY != null ? +process.env.PROJ_WEB_OPACITY : 0);   // PROJ_WEB_OPACITY: só para depurar a captura
      win.webContents.setAudioMuted(true);
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      win.setTitle('OpenLuz · página ' + key);
      win.webContents.on('did-fail-load', (_e, code, desc, u) => { win.__err = code + ' ' + desc + ' ' + String(u).slice(0, 40); });
      win.webContents.on('render-process-gone', (_e, d) => { win.__err = 'renderer: ' + d.reason; });
      webPages.set(key, win);
    }
    win.setContentSize(w, h); win.setPosition(0, 0);
    // espera a página carregar (uns 4 s por janela nesta máquina) para a captura não começar numa janela vazia; desiste em 20 s
    await Promise.race([win.loadURL(String(url)).catch(() => { }), new Promise(r => setTimeout(r, 20000))]);
    // a captura é da JANELA (Windows Graphics Capture pega janela fora da tela); a captura de conteúdo (webContents) não inicia no Electron 33
    return win.getMediaSourceId();
  });
  // o caminho oficial do Chromium: a janela de controle pede getDisplayMedia e este tratador entrega a fonte escolhida
  // (getUserMedia com chromeMediaSourceId de uma página derruba o processo principal: NOTREACHED)
  let nextPick = null;   // { key } (página escondida) ou { srcId } (tela/janela), escolhido logo antes do pedido
  // som do PC sem o do próprio OpenLuz (15-04): o Windows só separa por programa a partir do build 20348; antes disso vem tudo junto
  const SOM_SEM_PROPRIO = process.platform === 'win32' && +(require('os').release().split('.')[2] || 0) >= 20348;
  ipcMain.handle('capture:pick', (_e, pick) => { nextPick = pick && typeof pick === 'object' ? pick : null; return nextPick && nextPick.loopback ? SOM_SEM_PROPRIO : true; });
  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    const pick = nextPick; nextPick = null;
    const quem = String((request && request.frame && request.frame.url) || (request && request.securityOrigin) || '');
    if (!quem.startsWith('app://projecionista')) { logLine('captura', 'pedido de captura de tela recusado para ' + quem.slice(0, 80)); return callback({}); }   // só a janela de controle captura tela e janela
    try {
      // página: a janela fora da tela não entra na lista do desktopCapturer; vai direto pelo id da janela
      // Som do PC da live (15-03): o som que sai nas caixas (loopback do Windows); a imagem vem junto por exigência do Chromium e a página a descarta
      if (pick && pick.loopback) { const telas = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } }); return callback(telas[0] ? { video: telas[0], audio: SOM_SEM_PROPRIO ? 'loopbackWithoutChrome' : 'loopback' } : {}); }
      if (pick && pick.key) { const w = webPages.get(String(pick.key)); if (w && !w.isDestroyed()) return callback({ video: { id: w.getMediaSourceId(), name: w.getTitle() } }); }
      const list = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 } });
      const s = (pick && pick.srcId && list.find(x => x.id === pick.srcId)) || list.find(x => x.id.startsWith('screen'));
      callback(s ? { video: s } : {});
    } catch { callback({}); }
  }, { useSystemPicker: false });
  // retrato da página pelo próprio Chromium (depuração e reserva, caso a captura da janela falhe)
  ipcMain.handle('capture:web:shot', async (_e, key) => { const w = webPages.get(String(key)); if (!w || w.isDestroyed()) return ''; const im = await w.webContents.capturePage(); return im.resize({ width: 480 }).toDataURL(); });
  ipcMain.handle('capture:web:info', (_e, key) => { const w = webPages.get(String(key)); if (!w || w.isDestroyed()) return null; const wc = w.webContents; return { url: wc.getURL().slice(0, 60), loading: wc.isLoading(), crashed: wc.isCrashed(), bounds: w.getBounds(), visible: w.isVisible(), minimized: w.isMinimized(), title: w.getTitle(), fps: wc.getFrameRate && wc.getFrameRate(), err: w.__err || '' }; });
  // Mostrar a página para o usuário entrar numa conta ou mexer nela (Instagram, Claude, GPT…), e esconder de novo: a janela vira
  // visível, com foco e cliques, no canto do monitor principal; a captura continua enquanto isso. Esc na página esconde.
  ipcMain.handle('capture:web:show', (_e, key, on) => {
    const w = webPages.get(String(key)); if (!w || w.isDestroyed()) return false;
    if (on) { w.setOpacity(1); w.setIgnoreMouseEvents(false); w.setFocusable(true); w.setAlwaysOnTop(true); w.show(); w.focus(); if (!w.__escHook) { w.__escHook = true; w.webContents.on('before-input-event', (ev, inp) => { if (inp.type === 'keyDown' && inp.key === 'Escape') { ev.preventDefault(); w.setAlwaysOnTop(false); w.setFocusable(false); w.setIgnoreMouseEvents(true); w.setOpacity(0); w.blur(); } }); } }
    else { w.setAlwaysOnTop(false); w.setFocusable(false); w.setIgnoreMouseEvents(true); w.setOpacity(0); w.blur(); }
    return true;
  });
  ipcMain.handle('capture:web:close', (_e, key) => { const w = webPages.get(String(key)); if (w && !w.isDestroyed()) w.destroy(); webPages.delete(String(key)); return true; });
  ipcMain.on('log', (_e, kind, msg) => logLine('janela:' + String(kind).slice(0, 20), msg));
  ipcMain.handle('log:show', () => { try { fs.appendFileSync(LOG_FILE(), ''); } catch { } shell.showItemInFolder(LOG_FILE()); return LOG_FILE(); });
  ipcMain.handle('log:lastCrash', () => { let c = lastCrash; lastCrash = ''; try { const f = RECOVER_FILE(); if (fs.existsSync(f)) { c = c || fs.readFileSync(f, 'utf8'); fs.unlinkSync(f); } } catch { } return c; });
  ipcMain.handle('log:path', () => LOG_FILE());
  ipcMain.handle('env:test', () => !!process.env.PROJ_TEST);
  ipcMain.handle('app:relaunch', () => { try { fs.writeFileSync(RECOVER_FILE(), 'a placa de vídeo não voltou'); } catch { } app.relaunch(); sairJa(); });
  logLine('abriu', 'OpenLuz ' + app.getVersion() + ' · Electron ' + process.versions.electron + ' · ' + process.platform + ' ' + process.arch + (app.isPackaged ? ' · instalado' : ' · desenvolvimento'));
  // diagnóstico: onde cada janela está de verdade (bounds em DIP, tela cheia, monitor que a contém)
  ipcMain.handle('windows', () => BrowserWindow.getAllWindows().map(w => ({ title: w.getTitle(), bounds: w.getBounds(), content: w.getContentBounds(), full: w.isFullScreen(), display: String(screen.getDisplayMatching(w.getBounds()).id) })));
  // grava inteiro ou não grava: escreve num arquivo ao lado e troca o nome (queda de energia no meio não deixa o arquivo pela metade)
  const writeAtomic = (file, text) => { const tmp = file + '.tmp'; fs.writeFileSync(tmp, text); fs.renameSync(tmp, file); };
  // apagar manda para a Lixeira do Windows; se não der, apaga de vez
  const paraLixeira = async (file) => { if (!fs.existsSync(file)) return; try { await shell.trashItem(file); } catch { try { fs.unlinkSync(file); } catch { } } };
  ipcMain.handle('presets:list', () => {
    try { return fs.readdirSync(PRESET_DIR()).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort(); } catch { return []; }
  });
  ipcMain.handle('presets:load', (_e, name) => fs.readFileSync(presetFile(name), 'utf8'));
  ipcMain.handle('presets:save', (_e, name, json) => {
    if (typeof json !== 'string' || json.length > 4e6) throw new Error('preset inválido');
    fs.mkdirSync(PRESET_DIR(), { recursive: true }); writeAtomic(presetFile(name), json); return true;
  });
  ipcMain.handle('presets:remove', async (_e, name) => { await paraLixeira(presetFile(name)); return true; });
  ipcMain.handle('presets:rename', async (_e, de, para) => {   // gravar por cima de outro é confirmado no editor; o antigo de mesmo nome vai para a Lixeira
    const a = presetFile(de), b = presetFile(para); if (!fs.existsSync(a)) throw new Error('o preset não existe mais');
    if (a.toLowerCase() !== b.toLowerCase() && fs.existsSync(b)) await paraLixeira(b);
    fs.renameSync(a, b); return true;
  });
  ipcMain.handle('presets:show', (_e, name) => { const f = presetFile(name); if (!fs.existsSync(f)) throw new Error('o preset não existe mais'); shell.showItemInFolder(f); return true; });
  ipcMain.handle('presets:pick', async () => {   // Abrir…: um .json de qualquer pasta
    const r = await dialog.showOpenDialog(mainWin, { title: 'Abrir preset de saída', properties: ['openFile'], filters: [{ name: 'Preset de saída', extensions: ['json'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    const f = r.filePaths[0]; if (fs.statSync(f).size > 4e6) throw new Error('arquivo grande demais para ser um preset');
    return { name: path.basename(f, '.json'), json: fs.readFileSync(f, 'utf8') };
  });
  // Exportar SVG…, como o Export to SVG… do Resolume (07-15): escolhe uma PASTA, grava um arquivo por desenho e abre a pasta.
  // `prova` só vale em desenvolvimento e teste (pasta de dados própria): a bateria passa a pasta, ou 'cancelar', no lugar da janela.
  ipcMain.handle('presets:exportSvg', async (_e, arquivos, prova) => {
    if (!Array.isArray(arquivos) || !arquivos.length || arquivos.length > 65) throw new Error('nada para exportar');
    const emProva = !!prova && !!(process.env.PROJ_TEST || process.env.PROJ_USERDATA); let dir;
    if (emProva) { if (prova === 'cancelar') return null; dir = String(prova); }   // a bateria: sem a janela; se os arquivos já existem, devolve quais e não grava
    else {
      const r = await dialog.showOpenDialog(mainWin, { title: 'Exportar as telas em SVG: escolha a pasta', buttonLabel: 'Selecionar pasta', properties: ['openDirectory', 'createDirectory'] });
      if (r.canceled || !r.filePaths[0]) return null; dir = r.filePaths[0];
    }
    const feitos = [];
    for (const a of arquivos) {
      if (!a || typeof a.text !== 'string' || a.text.length > 4e6) throw new Error('desenho inválido');
      feitos.push((String(a.name).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').slice(0, 120) || 'saida') + '.svg');
    }
    // a pasta escolhida pode já ter um Input.svg de outra coisa: gravar por cima só com o sim de quem pediu
    const ja = feitos.filter(n => fs.existsSync(path.join(dir, n)));
    if (ja.length) {
      if (emProva) return { dir, existem: ja };
      const r = await dialog.showMessageBox(mainWin, { type: 'question', title: 'Exportar SVG', message: 'Esta pasta já tem ' + (ja.length === 1 ? 'o arquivo ' : 'os arquivos ') + ja.join(', ') + '. Gravar por cima?', buttons: ['Gravar por cima', 'Cancelar'], defaultId: 1, cancelId: 1 });
      if (r.response !== 0) return null;
    }
    arquivos.forEach((a, k) => writeAtomic(path.join(dir, feitos[k]), a.text));
    if (!emProva) shell.showItemInFolder(path.join(dir, feitos[0]));
    return { dir, files: feitos };
  });
  // disco: pastas, preferências, composições e gravações
  ipcMain.handle('fs:roots', () => roots());
  ipcMain.handle('fs:list', (_e, dir) => listDir(String(dir)));
  // ---------- 19-02 Democracia: banco de imagens no GitHub (felipespencer/openluz-banco) ----------
  // A lista vem da árvore do repositório (arquivos de mídia, qualquer pasta) e dos anexos das releases (vídeos grandes).
  // Fica guardada em userData/banco/lista.json para abrir sem internet; o arquivo só baixa quando a pessoa põe na grade.
  const BANCO_DIR = () => path.join(app.getPath('userData'), 'banco');
  const BANCO = process.env.PROJ_BANCO
    ? { api: process.env.PROJ_BANCO + '/api', raw: process.env.PROJ_BANCO + '/raw' }
    : { api: 'https://api.github.com/repos/felipespencer/openluz-banco', raw: 'https://raw.githubusercontent.com/felipespencer/openluz-banco' };
  const BANCO_EXT = /\.(jpe?g|png|webp|bmp|svg|gif|mp4|m4v|mov|webm|mkv|avi)$/i;
  const bancoTipo = (n) => /\.gif$/i.test(n) ? 'gif' : /\.(mp4|m4v|mov|webm|mkv|avi)$/i.test(n) ? 'video' : 'imagem';
  const bancoNome = (n) => path.basename(String(n)).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
  const bancoLocal = (nome) => { const f = path.join(BANCO_DIR(), bancoNome(nome)); return fs.existsSync(f) ? f : null; };
  const bancoGet = async (url) => {
    const r = await net.fetch(url, { headers: { 'User-Agent': 'OpenLuz', Accept: 'application/vnd.github+json' } });
    if (r.status === 404) { const e = new Error('404'); e.semBanco = true; throw e; }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  };
  ipcMain.handle('banco:listar', async () => {
    const guardada = path.join(BANCO_DIR(), 'lista.json');
    const marca = (itens) => itens.map(i => ({ ...i, local: bancoLocal(i.nome) }));
    try {
      const arv = await bancoGet(BANCO.api + '/git/trees/HEAD?recursive=1');
      const itens = [], vistos = new Set();
      for (const t of (arv.tree || [])) {
        if (t.type !== 'blob' || !BANCO_EXT.test(t.path) || t.path.split('/').some(p => p.startsWith('.'))) continue;
        const nome = bancoNome(t.path); if (vistos.has(nome)) continue; vistos.add(nome);
        itens.push({ nome, tipo: bancoTipo(nome), tam: t.size || 0, url: BANCO.raw + '/HEAD/' + t.path.split('/').map(encodeURIComponent).join('/') });
      }
      let rels = []; try { rels = await bancoGet(BANCO.api + '/releases'); } catch { }
      for (const r of (Array.isArray(rels) ? rels : [])) for (const a of (r.assets || [])) {
        const nome = bancoNome(a.name); if (!BANCO_EXT.test(nome) || vistos.has(nome)) continue; vistos.add(nome);
        itens.push({ nome, tipo: bancoTipo(nome), tam: a.size || 0, url: a.browser_download_url, release: true });
      }
      fs.mkdirSync(BANCO_DIR(), { recursive: true }); writeAtomic(guardada, JSON.stringify({ quando: Date.now(), itens }));
      return { itens: marca(itens), quando: Date.now() };
    } catch (e) {
      if (e.semBanco) return { semBanco: true, itens: [] };
      try { const g = JSON.parse(fs.readFileSync(guardada, 'utf8')); return { itens: marca(g.itens || []), quando: g.quando, offline: true }; }
      catch { return { itens: [], offline: true }; }
    }
  });
  // Miniatura de imagem/GIF do banco pelo próprio programa (a página só carrega imagem do app://): o arquivo baixado, ou
  // uma cópia guardada em banco/.mini (aparece também sem internet), ou baixa agora pelo endereço da última lista.
  bancoMiniatura = async (nome) => {
    nome = bancoNome(nome);
    const tipos = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml' };
    const ext = path.extname(nome).slice(1).toLowerCase(), tipo = tipos[ext];
    if (!tipo) return new Response('', { status: 404 });
    const manda = (f) => new Response(fs.readFileSync(f), { headers: { 'Content-Type': tipo, 'Cross-Origin-Resource-Policy': 'same-origin' } });
    const local = bancoLocal(nome); if (local) return manda(local);
    const mini = path.join(BANCO_DIR(), '.mini', nome); if (fs.existsSync(mini)) return manda(mini);
    let url = null; try { url = (JSON.parse(fs.readFileSync(path.join(BANCO_DIR(), 'lista.json'), 'utf8')).itens || []).find(i => i.nome === nome)?.url; } catch { }
    if (!url) return new Response('', { status: 404 });
    try {
      const r = await net.fetch(url, { headers: { 'User-Agent': 'OpenLuz' } }); if (!r.ok) return new Response('', { status: 404 });
      const buf = Buffer.from(await r.arrayBuffer());
      fs.mkdirSync(path.dirname(mini), { recursive: true }); fs.writeFileSync(mini, buf);
      return manda(mini);
    } catch { return new Response('', { status: 404 }); }
  };
  const bancoBaixando = new Map();
  ipcMain.handle('banco:baixar', (e, item) => {
    const nome = bancoNome(item && item.nome), url = String(item && item.url || '');
    if (!nome || !BANCO_EXT.test(nome) || !/^https?:\/\//.test(url)) throw new Error('item inválido');
    const ja = bancoLocal(nome); if (ja) return ja;
    if (bancoBaixando.has(nome)) return bancoBaixando.get(nome);
    const wc = e.sender;
    const p = (async () => {
      fs.mkdirSync(BANCO_DIR(), { recursive: true });
      const dest = path.join(BANCO_DIR(), nome), parte = dest + '.part';
      try {
        const r = await net.fetch(url, { headers: { 'User-Agent': 'OpenLuz' } });
        if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
        const total = +r.headers.get('content-length') || +item.tam || 0;
        const out = fs.createWriteStream(parte); let feito = 0, ultimo = 0;
        const rd = r.body.getReader();
        for (;;) {
          const { done, value } = await rd.read(); if (done) break;
          if (!out.write(Buffer.from(value))) await new Promise(ok => out.once('drain', ok));
          feito += value.length;
          const agora = Date.now(); if (total && agora - ultimo > 100 && !wc.isDestroyed()) { ultimo = agora; wc.send('banco:progresso', { nome, f: Math.min(1, feito / total) }); }
        }
        await new Promise((ok, ruim) => out.end(err => err ? ruim(err) : ok()));
        if (total && feito < total) throw new Error('download incompleto');
        fs.renameSync(parte, dest);
        if (!wc.isDestroyed()) wc.send('banco:progresso', { nome, f: 1 });
        return dest;
      } catch (err) { try { fs.rmSync(parte, { force: true }); } catch { } throw err; }
      finally { bancoBaixando.delete(nome); }
    })();
    bancoBaixando.set(nome, p); return p;
  });
  ipcMain.handle('prefs:get', () => { try { return JSON.parse(fs.readFileSync(PREFS_FILE(), 'utf8')); } catch { return {}; } });
  ipcMain.handle('prefs:set', (_e, p) => { writeAtomic(PREFS_FILE(), JSON.stringify(p || {})); return true; });
  ipcMain.handle('comps:list', () => {
    try { return fs.readdirSync(COMP_DIR()).filter(f => f.endsWith('.json') && !f.startsWith('_')).map(f => { const full = path.join(COMP_DIR(), f); let layers = 0; try { layers = (JSON.parse(fs.readFileSync(full, 'utf8')).layers || []).length; } catch { } return { name: f.slice(0, -5), mtime: fs.statSync(full).mtimeMs, layers }; }).sort((a, b) => b.mtime - a.mtime); } catch { return []; }
  });
  ipcMain.handle('comps:load', (_e, name) => fs.readFileSync(path.join(COMP_DIR(), safeName(name) + '.json'), 'utf8'));
  ipcMain.handle('comps:save', (_e, name, json) => { if (typeof json !== 'string' || json.length > 50e6) throw new Error('composição inválida'); fs.mkdirSync(COMP_DIR(), { recursive: true }); writeAtomic(path.join(COMP_DIR(), safeName(name) + '.json'), json); return true; });
  ipcMain.handle('comps:remove', async (_e, name) => { await paraLixeira(path.join(COMP_DIR(), safeName(name) + '.json')); return true; });
  ipcMain.handle('rec:save', (_e, name, bytes, dir) => { const d = REC_DIR(dir); fs.mkdirSync(d, { recursive: true }); const full = path.join(d, safeName(name)); fs.writeFileSync(full, Buffer.from(bytes)); return { name: safeName(name), path: full, size: fs.statSync(full).size }; });
  // Gravação em pedaços: o arquivo é aberto no começo e cada segundo gravado é acrescentado. A memória não cresce com a duração,
  // nada atravessa o IPC de uma vez só no fim, e se o programa cair o que já foi gravado está no disco.
  const recAbertas = new Map(); let recSeq = 0;
  ipcMain.handle('rec:begin', (_e, name, dir) => { const d = REC_DIR(dir); fs.mkdirSync(d, { recursive: true }); const full = path.join(d, safeName(name)); const fd = fs.openSync(full, 'w'); const id = ++recSeq; recAbertas.set(id, { fd, full, name: safeName(name) }); return id; });
  ipcMain.handle('rec:chunk', async (_e, id, bytes) => { const r = recAbertas.get(id); if (!r) throw new Error('gravação não está aberta'); await new Promise((ok, no) => fs.write(r.fd, Buffer.from(bytes), (e) => e ? no(e) : ok())); return true; });
  ipcMain.handle('rec:end', (_e, id) => { const r = recAbertas.get(id); if (!r) throw new Error('gravação não está aberta'); recAbertas.delete(id); fs.closeSync(r.fd); return { name: r.name, path: r.full, size: fs.statSync(r.full).size }; });
  ipcMain.handle('rec:list', (_e, dir) => { const d = REC_DIR(dir); try { return fs.readdirSync(d).filter(f => /\.(webm|mp4)$/i.test(f)).map(f => ({ name: f, path: path.join(d, f), size: fs.statSync(path.join(d, f)).size })); } catch { return []; } });
  // gravação em MP4 (12-29): converte o .webm gravado e apaga o .webm se der certo; pela placa NVIDIA quando houver
  ipcMain.handle('rec:mp4', (_e, src) => new Promise((resolve, reject) => {
    src = String(src); if (!/\.webm$/i.test(src) || !fs.existsSync(src)) return reject(new Error('arquivo não achado'));
    const out = src.replace(/\.webm$/i, '.mp4');
    const roda = (venc) => new Promise((ok) => {
      const args = ['-y', '-hide_banner', '-loglevel', 'error', '-i', src, ...venc, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '192k', out];
      let p; try { p = spawn(findFfmpeg(), args, { windowsHide: true }); } catch { return ok(false); }
      p.on('error', () => ok(false)); p.on('close', (code) => ok(code === 0 && fs.existsSync(out) && fs.statSync(out).size > 0));
    });
    (async () => {
      const ok = await roda(['-c:v', 'h264_nvenc', '-preset', 'p5', '-cq', '19']) || await roda(['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18']);
      if (!ok) return reject(new Error('o ffmpeg não converteu'));
      try { fs.unlinkSync(src); } catch { }
      resolve({ name: path.basename(out), path: out, size: fs.statSync(out).size });
    })();
  }));
  ipcMain.handle('rec:show', (_e, p) => { shell.showItemInFolder(String(p)); return true; });
  ipcMain.handle('media:prepare', (e, src, fmt) => prepareMedia(String(src), fmt, (f) => { if (!e.sender.isDestroyed()) e.sender.send('media:progress', { src, f }); }));
  ipcMain.handle('media:read', (_e, p) => { const b = fs.readFileSync(String(p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); });
  // um trecho do arquivo: o reprodutor próprio lê o cabeçalho em pedaços e depois só os quadros que vai mostrar
  // som do clipe inteiro em PCM (float 32, 48 kHz, estéreo intercalado) para o loop sem buraco (audio.js, 12-34); null sem áudio
  ipcMain.handle('media:audioPcm', (_e, src, maxS) => new Promise((resolve) => {
    const args = ['-v', 'error', '-nostdin', '-i', String(src), '-vn', '-ac', '2', '-ar', '48000', '-t', String(Math.max(1, Math.min(600, Number(maxS) || 300))), '-f', 'f32le', 'pipe:1'];
    let p; try { p = spawn(findFfmpeg(), args, { windowsHide: true }); } catch { return resolve(null); }
    const parts = []; let n = 0;
    p.stdout.on('data', (d) => { parts.push(d); n += d.length; });
    p.stderr.on('data', () => { });
    p.on('error', () => resolve(null));
    p.on('close', () => { if (!n) return resolve(null); const b = Buffer.concat(parts, n); resolve(b.buffer.slice(b.byteOffset, b.byteOffset + n)); });
  }));
  ipcMain.handle('media:readRange', (_e, p, off, len) => {
    off = Math.max(0, Number(off) || 0); len = Math.max(0, Math.min(64 * 1024 * 1024, Number(len) || 0));
    const fd = fs.openSync(String(p), 'r');
    try { const size = fs.fstatSync(fd).size; len = Math.max(0, Math.min(len, size - off)); const b = Buffer.alloc(len); let got = 0; while (got < len) { const n = fs.readSync(fd, b, got, len - got, off + got); if (!n) break; got += n; } return { size, data: b.buffer.slice(b.byteOffset, b.byteOffset + got) }; }
    finally { fs.closeSync(fd); }
  });

  // laser: um LaserCube por vez, controlado pela janela principal
  const laser = new LaserCube();
  desligaLaser = () => { try { laser.disconnect(); } catch { } logLine('laser', 'laser desligado antes de sair'); };
  // com a saida ligada, a cada 10 s o registro ganha as estatisticas do fluxo de pontos (para achar a causa de piscadas)
  setInterval(() => { try { if (laser.outputOn && laser.ip) { const s = laser.stats; logLine('laser', JSON.stringify({ quadros: s.frames, maiorPausaQuadroMs: s.maxGapMs, quadroApagado: s.blankPumps, bufferVazio: s.underruns, errosPacote: s.errMax, bufLivreMin: s.minFree, pacotes: s.pktsSent, pps: laser.rate, preenchimento: laser.fill })); laser.resetStats(); } } catch { } }, 10000);
  ipcMain.handle('laser:discover', () => laser.discover());
  ipcMain.handle('laser:connect', (_e, ip) => laser.connect(String(ip)));
  ipcMain.handle('laser:disconnect', () => { laser.disconnect(); return true; });
  ipcMain.handle('laser:output', (_e, on) => { laser.setOutput(!!on); return true; });
  ipcMain.handle('laser:rate', (_e, r) => { laser.setRate(r | 0); return true; });
  ipcMain.handle('laser:fill', (_e, f) => { laser.setFill(+f); return true; });
  ipcMain.handle('laser:status', () => laser.status());
  ipcMain.on('laser:frame', (_e, buf) => { laser.setFrame(new Uint16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2)); });
  app.on('before-quit', () => { fechando = true; laser.disconnect(); });

  instalarLizu({ ipcMain, aoConverter: (original, novo) => { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('lizu:convertido', { original, novo }); }, log: (k, m) => logLine(k, m) });
  ipcMain.handle('lizu:abrir', () => { abrirLizu(); });
  ipcMain.handle('lizu:abrirOpenLuz', () => { abrirOpenLuz(); });
  const win = SO_LIZU ? null : createMain();
  // atualização automática pelo GitHub (13-06): só no instalado; procura ao abrir, instala ao fechar
  require('./live-main.js').instalarLive({ ipcMain, janela: () => mainWin, achaFfmpeg: findFfmpeg, log: (k, m) => logLine(k, m) });   // Transmitir ao vivo (15-02)
  require('./atualizar-main.js').instalarAtualizador({ app, ipcMain, janela: () => mainWin, prefsFile: PREFS_FILE, log: (k, m) => logLine(k, m) });
  if (SO_LIZU) abrirLizu();
  // Background Removal nativo: um utilityProcess roda os modelos no onnxruntime-node com DirectML (como o Resolume);
  // a janela pede a porta (seg:port) e fala direto com ele, sem passar pelo processo principal
  let segProc = null;
  ipcMain.on('seg:port', (e) => {
    try {
      if (!segProc) { segProc = utilityProcess.fork(path.join(__dirname, 'app', 'seg-native.js'), [], { serviceName: 'OpenLuz segmentação' }); segProc.on('exit', (code) => { segProc = null; logLine('processo', 'OpenLuz segmentação saiu (código ' + code + ')'); if (!fechando && !win.isDestroyed()) win.webContents.send('nativo:saiu', 'seg'); }); }
      const { port1, port2 } = new MessageChannelMain();
      segProc.postMessage({ type: 'port' }, [port1]);
      e.sender.postMessage('seg:port', null, [port2]);
    } catch (err) { logLine('erro', 'seg nativo: ' + (err.message || err)); }
  });
  // Seguir rosto (11-01): outro utilityProcess, com o detector de rosto (YuNet) no onnxruntime-node; a janela fala direto com ele
  let faceProc = null;
  ipcMain.on('face:port', (e) => {
    try {
      if (!faceProc) { faceProc = utilityProcess.fork(path.join(__dirname, 'app', 'face-native.js'), [], { serviceName: 'OpenLuz rosto' }); faceProc.on('exit', (code) => { faceProc = null; logLine('processo', 'OpenLuz rosto saiu (código ' + code + ')'); if (!fechando && !win.isDestroyed()) win.webContents.send('nativo:saiu', 'face'); }); }
      const { port1, port2 } = new MessageChannelMain();
      faceProc.postMessage({ type: 'port' }, [port1]);
      e.sender.postMessage('face:port', null, [port2]);
    } catch (err) { logLine('erro', 'rosto: ' + (err.message || err)); }
  });
  // Webcam virtual: outro utilityProcess, que escreve os quadros na câmera virtual do OBS; a janela fala direto com ele
  let camProc = null;
  ipcMain.on('webcam:port', (e) => {
    try {
      if (!camProc) { camProc = utilityProcess.fork(path.join(__dirname, 'app', 'webcam-native.js'), [], { serviceName: 'OpenLuz webcam' }); camProc.on('exit', (code) => { camProc = null; logLine('processo', 'OpenLuz webcam saiu (código ' + code + ')'); if (!fechando && !win.isDestroyed()) win.webContents.send('nativo:saiu', 'webcam'); }); }
      const { port1, port2 } = new MessageChannelMain();
      camProc.postMessage({ type: 'port' }, [port1]);
      e.sender.postMessage('webcam:port', null, [port2]);
    } catch (err) { logLine('erro', 'webcam: ' + (err.message || err)); }
  });
  ipcMain.handle('webcam:obsSite', () => shell.openExternal('https://obsproject.com/download'));
  laser.on('status', (s) => { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('laser:status', s); });
  laser.on('error', (m) => { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('laser:error', m); });
  if (process.env.PROJ_TEST && win) require('./tools/selftest-main.js')(win, app, laser);
});

app.on('window-all-closed', () => app.quit());
