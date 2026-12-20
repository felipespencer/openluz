// Ponte entre a janela de controle e o processo principal: só o que a página precisa e
// o navegador não dá — monitores, disco (pastas, presets, composições, gravações) e o LaserCube.
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('projDesktop', {
  displays: () => ipcRenderer.invoke('displays'),
  onDisplays: (fn) => ipcRenderer.on('displays:changed', (_e, d) => fn(d)),
  acordado: () => ipcRenderer.invoke('power:awake'),   // a tela está impedida de apagar? (ligado enquanto há saída aberta)
  isTest: () => ipcRenderer.invoke('env:test'),
  log: { write: (kind, msg) => ipcRenderer.send('log', kind, msg), show: () => ipcRenderer.invoke('log:show'), lastCrash: () => ipcRenderer.invoke('log:lastCrash'), path: () => ipcRenderer.invoke('log:path'), relaunch: () => ipcRenderer.invoke('app:relaunch') },
  windows: () => ipcRenderer.invoke('windows'),
  showOutputs: () => ipcRenderer.invoke('outputs:show'),
  // fechar: o processo principal segura o X e pergunta à página; a página responde com quit()
  onCloseRequested: (fn) => ipcRenderer.on('app:closeRequested', () => { ipcRenderer.send('app:closeAck'); fn(); }),
  quit: () => ipcRenderer.invoke('app:quit'),
  info: () => ipcRenderer.invoke('app:info'),
  algodao: process.argv.includes('--algodao'),   // modo leve (18-02), sabido já na abertura
  reabrir: (algodao) => ipcRenderer.invoke('app:reabrir', !!algodao),
  // Texto com IA (ia-main.js): a chave fica no processo principal; a página só pede e recebe o JSON
  ia: { config: () => ipcRenderer.invoke('ia:config'), salvar: (o) => ipcRenderer.invoke('ia:salvar', o), testar: (s) => ipcRenderer.invoke('ia:testar', s), pedir: (r) => ipcRenderer.invoke('ia:pedir', r), site: (s) => ipcRenderer.invoke('ia:site', s) },
  iaImg: { espera: () => ipcRenderer.invoke('iaimg:espera'), config: () => ipcRenderer.invoke('iaimg:config'), servico: (s) => ipcRenderer.invoke('iaimg:servico', s), site: (s) => ipcRenderer.invoke('iaimg:site', s), gerar: (r) => ipcRenderer.invoke('iaimg:gerar', r) },
  localPort: () => ipcRenderer.invoke('local:port'),
  // celular como fonte: endereço para o celular abrir, ofertas WebRTC que chegam e a resposta
  phone: { info: () => ipcRenderer.invoke('phone:info'), onOffer: (fn) => ipcRenderer.on('phone:offer', (_e, o) => fn(o)), answer: (id, sdp, erro) => ipcRenderer.invoke('phone:answer', id, sdp, erro), fechar: () => ipcRenderer.invoke('phone:fechar') },
  // Background Removal nativo: pede a porta ao processo principal; ela chega à página por window.postMessage (ports)
  segPort: () => { ipcRenderer.once('seg:port', (e) => { window.postMessage({ type: 'seg:port' }, '*', e.ports); }); ipcRenderer.send('seg:port'); },
  // Seguir rosto: a porta do processo do detector de rosto, do mesmo jeito que a do recorte
  facePort: () => { ipcRenderer.once('face:port', (e) => { window.postMessage({ type: 'face:port' }, '*', e.ports); }); ipcRenderer.send('face:port'); },
  // webcam virtual: a porta do processo que escreve na câmera do OBS, do mesmo jeito que a do recorte; e o site para baixar o OBS
  webcamPort: () => { ipcRenderer.once('webcam:port', (e) => { window.postMessage({ type: 'webcam:port' }, '*', e.ports); }); ipcRenderer.send('webcam:port'); },
  webcamObsSite: () => ipcRenderer.invoke('webcam:obsSite'),
  // um processo nativo (recorte, rosto, webcam) morreu: a janela solta o que esperava dele e pede a porta de novo
  onNativoSaiu: (fn) => ipcRenderer.on('nativo:saiu', (_e, qual) => fn(qual)),
  // caminho no disco de um arquivo solto na janela (para salvar a composição por caminho)
  pathOf: (file) => { try { return webUtils.getPathForFile(file) || ''; } catch { return ''; } },
  // OpenLuz Lízu (17-02): avisa quando um original virou .proj.mp4, para a grade trocar os clipes; abrir a janela dele
  lizu: { onConvertido: (fn) => ipcRenderer.on('lizu:convertido', (_e, d) => fn(d)), abrir: () => ipcRenderer.invoke('lizu:abrir') },
  fs: { roots: () => ipcRenderer.invoke('fs:roots'), list: (dir) => ipcRenderer.invoke('fs:list', dir) },
  banco: { listar: () => ipcRenderer.invoke('banco:listar'), baixar: (item) => ipcRenderer.invoke('banco:baixar', item), onProgresso: (fn) => ipcRenderer.on('banco:progresso', (_e, d) => fn(d)) },
  prefs: { get: () => ipcRenderer.invoke('prefs:get'), set: (p) => ipcRenderer.invoke('prefs:set', p) },
  update: { estado: () => ipcRenderer.invoke('update:estado'), procurar: () => ipcRenderer.invoke('update:procurar'), instalar: () => ipcRenderer.invoke('update:instalar'), onEstado: (fn) => ipcRenderer.on('update:estado', (_e, d) => fn(d)) },
  // Claude dentro do OpenLuz (16-04)
  claudeChat: { modelos: () => ipcRenderer.invoke('claudechat:modelos'), enviar: (o) => ipcRenderer.invoke('claudechat:enviar', o), nova: () => ipcRenderer.invoke('claudechat:nova'), parar: () => ipcRenderer.invoke('claudechat:parar'), onEvento: (fn) => ipcRenderer.on('claudechat:evento', (_e, ev) => fn(ev)) },
  // conector para IAs (Fase 16)
  mcp: { get: () => ipcRenderer.invoke('mcp:get'), set: (c) => ipcRenderer.invoke('mcp:set', c), ferramentas: (l) => ipcRenderer.send('mcp:ferramentas', l),
    onChamada: (fn) => ipcRenderer.on('mcp:chamada', (_e, m) => fn(m)), responde: (r) => ipcRenderer.send('mcp:resposta', r), onEstado: (fn) => ipcRenderer.on('mcp:estado', (_e, s) => fn(s)), baixar: (url, nome) => ipcRenderer.invoke('mcp:baixar', url, nome), copiar: (t) => ipcRenderer.invoke('mcp:copiar', t) },
  presets: {
    list: () => ipcRenderer.invoke('presets:list'),
    load: (name) => ipcRenderer.invoke('presets:load', name),
    save: (name, json) => ipcRenderer.invoke('presets:save', name, json),
    remove: (name) => ipcRenderer.invoke('presets:remove', name),
    rename: (de, para) => ipcRenderer.invoke('presets:rename', de, para),
    show: (name) => ipcRenderer.invoke('presets:show', name),
    pick: () => ipcRenderer.invoke('presets:pick'),
    exportSvg: (arquivos, prova) => ipcRenderer.invoke('presets:exportSvg', arquivos, prova),
  },
  comps: {
    list: () => ipcRenderer.invoke('comps:list'),
    load: (name) => ipcRenderer.invoke('comps:load', name),
    save: (name, json) => ipcRenderer.invoke('comps:save', name, json),
    remove: (name) => ipcRenderer.invoke('comps:remove', name),
  },
  media: {
    prepare: (src, fmt) => ipcRenderer.invoke('media:prepare', src, fmt),
    onProgress: (fn) => ipcRenderer.on('media:progress', (_e, p) => fn(p)),
    read: (p) => ipcRenderer.invoke('media:read', p),
    readRange: (p, off, len) => ipcRenderer.invoke('media:readRange', p, off, len),
    audioPcm: (p, maxS) => ipcRenderer.invoke('media:audioPcm', p, maxS),
  },
  capture: {
    sources: () => ipcRenderer.invoke('capture:sources'),
    webOpen: (key, url, w, h, opts) => ipcRenderer.invoke('capture:web:open', key, url, w, h, opts),
    webClose: (key) => ipcRenderer.invoke('capture:web:close', key),
    pick: (p) => ipcRenderer.invoke('capture:pick', p),
    webShot: (key) => ipcRenderer.invoke('capture:web:shot', key),
    webInfo: (key) => ipcRenderer.invoke('capture:web:info', key),
    webShow: (key, on) => ipcRenderer.invoke('capture:web:show', key, on),   // mostra a página escondida para entrar/mexer (Esc esconde)
  },
  rec: {
    begin: (name, dir) => ipcRenderer.invoke('rec:begin', name, dir), chunk: (id, bytes) => ipcRenderer.invoke('rec:chunk', id, bytes), end: (id) => ipcRenderer.invoke('rec:end', id),   // gravação em pedaços
    save: (name, bytes, dir) => ipcRenderer.invoke('rec:save', name, bytes, dir),
    list: (dir) => ipcRenderer.invoke('rec:list', dir),
    show: (path) => ipcRenderer.invoke('rec:show', path),
    mp4: (path) => ipcRenderer.invoke('rec:mp4', path),
  },
  // Transmitir ao vivo (15-02): o vídeo e o som gravados pela página vão em pedaços para o ffmpeg, que manda ao serviço
  live: {
    config: () => ipcRenderer.invoke('live:config'),
    salvar: (o) => ipcRenderer.invoke('live:salvar', o),
    verChave: (servico) => ipcRenderer.invoke('live:verChave', servico),
    begin: (o) => ipcRenderer.invoke('live:begin', o),
    chunk: (id, bytes) => ipcRenderer.invoke('live:chunk', id, bytes),
    end: (id) => ipcRenderer.invoke('live:end', id),
    upload: () => ipcRenderer.invoke('live:upload'),
    onEstado: (fn) => ipcRenderer.on('live:estado', (_e, s) => fn(s)),
  },
});
contextBridge.exposeInMainWorld('projLaser', {
  discover: () => ipcRenderer.invoke('laser:discover'),
  connect: (ip) => ipcRenderer.invoke('laser:connect', ip),
  disconnect: () => ipcRenderer.invoke('laser:disconnect'),
  output: (on) => ipcRenderer.invoke('laser:output', on),
  rate: (r) => ipcRenderer.invoke('laser:rate', r),
  fill: (f) => ipcRenderer.invoke('laser:fill', f),
  status: () => ipcRenderer.invoke('laser:status'),
  frame: (u16) => ipcRenderer.send('laser:frame', u16),
  onStatus: (fn) => { ipcRenderer.on('laser:status', (_e, s) => fn(s)); ipcRenderer.invoke('laser:status').then(fn); },
  onError: (fn) => ipcRenderer.on('laser:error', (_e, m) => fn(m)),
});
