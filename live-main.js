// Transmitir ao vivo (plano 15-02): o ffmpeg embarcado recebe pela entrada padrão o vídeo e o som que a página grava
// (MediaRecorder em H.264 + Opus, num contêiner Matroska) e manda para o serviço por RTMP/RTMPS (FLV, H.264 + AAC).
// O vídeo vai copiado (a página já codifica na placa); só o som é convertido para AAC, que é o que YouTube, Instagram,
// Twitch e Facebook aceitam. Sem som na página, entra um silêncio (algumas redes recusam live sem áudio).
// As chaves ficam em userData/live.json cifradas pelo Windows (safeStorage), uma por serviço, e nunca vão para log:
// o comando registrado troca a chave por ••••.
const { app, safeStorage } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const FILE = () => path.join(app.getPath('userData'), 'live.json');
function ler() { try { return JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { return { chaves: {}, opts: {} }; } }
function gravar(c) { fs.writeFileSync(FILE(), JSON.stringify(c, null, 1)); }
function chaveDe(servico) {
  const c = ler(), b = c.chaves && c.chaves[servico]; if (!b) return '';
  try { return safeStorage.decryptString(Buffer.from(b, 'base64')); } catch { return ''; }
}
// endereço final: base do serviço + "/" + chave (a chave pode já vir com ?parâmetros, como no Facebook)
function destino(url, chave) { const u = String(url || '').trim().replace(/\/+$/, ''); const k = String(chave || '').trim().replace(/^\/+/, ''); return k ? u + '/' + k : u; }
const mascara = (s, chave) => chave ? String(s).split(chave).join('••••') : String(s);

// argumentos do ffmpeg; exportado para a bateria conferir sem abrir o programa
function argsFfmpeg({ alvo, fps = 30, audio = true, abps = 160, venc = 'copy', vbps = 6, g }) {
  const a = ['-hide_banner', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1',
    '-fflags', '+genpts', '-thread_queue_size', '512', '-f', 'matroska', '-i', 'pipe:0'];
  if (!audio) a.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000');
  a.push('-map', '0:v:0', '-map', audio ? '0:a:0' : '1:a:0');
  if (venc === 'copy') a.push('-c:v', 'copy');
  else {   // reserva: se o codificador da página não servir, a placa (ou o processador) recodifica com quadro-chave a cada 2 s
    const kb = Math.round(vbps * 1000);
    a.push('-c:v', venc, '-b:v', kb + 'k', '-maxrate', kb + 'k', '-bufsize', (kb * 2) + 'k', '-g', String(g || fps * 2), '-r', String(fps));
    if (venc === 'h264_nvenc') a.push('-preset', 'p4', '-tune', 'll', '-rc', 'cbr');
    else if (venc === 'libx264') a.push('-preset', 'veryfast', '-tune', 'zerolatency', '-pix_fmt', 'yuv420p');
  }
  a.push('-c:a', 'aac', '-b:a', abps + 'k', '-ar', '48000', '-ac', '2');
  if (!audio) a.push('-shortest');
  a.push('-flvflags', 'no_duration_filesize', '-f', 'flv', alvo);
  return a;
}

function instalarLive({ ipcMain, janela, achaFfmpeg, log }) {
  const vivas = new Map();   // id → { p, chave, buf, t0, ultimo }
  let seq = 0;
  const manda = (id, e) => { const w = janela(); if (w && !w.isDestroyed()) w.webContents.send('live:estado', { id, ...e }); };

  ipcMain.handle('live:config', () => {
    const c = ler(); return { opts: c.opts || {}, temChave: Object.fromEntries(Object.entries(c.chaves || {}).map(([k, v]) => [k, !!v])) };
  });
  ipcMain.handle('live:salvar', (_e, o) => {
    const c = ler(); c.chaves = c.chaves || {};
    if (o && o.opts) c.opts = o.opts;
    if (o && o.servico && o.chave !== undefined) {
      if (!o.chave) delete c.chaves[o.servico];
      else { if (!safeStorage.isEncryptionAvailable()) throw new Error('o Windows não liberou a cifra para guardar a chave'); c.chaves[o.servico] = safeStorage.encryptString(String(o.chave).trim()).toString('base64'); }
    }
    gravar(c); return true;
  });
  // a página só vê a chave quando a pessoa clica no 👁
  ipcMain.handle('live:verChave', (_e, servico) => chaveDe(servico));

  // upload da internet (15-03): envia 2 MB de zeros a um servidor de teste e mede o tempo; nada do usuário vai no pedido.
  // Um pedido vazio antes abre a conexão, para o aperto de mão não entrar na conta. null = não deu para medir.
  ipcMain.handle('live:upload', async () => {
    const https = require('node:https'), agente = new https.Agent({ keepAlive: true, maxSockets: 1 });
    const posta = (n) => new Promise((ok, erro) => {
      const req = https.request({ host: 'speed.cloudflare.com', path: '/__up', method: 'POST', agent: agente, headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': n }, timeout: 20000 }, (res) => { res.resume(); res.on('end', () => res.statusCode < 400 ? ok() : erro(new Error('http ' + res.statusCode))); });
      req.on('timeout', () => req.destroy(new Error('tempo esgotado'))); req.on('error', erro);
      const bloco = Buffer.alloc(65536); let falta = n;
      const escreve = () => { while (falta > 0) { const k = Math.min(falta, bloco.length); falta -= k; if (!req.write(k === bloco.length ? bloco : bloco.subarray(0, k))) return req.once('drain', escreve); } req.end(); };
      escreve();
    });
    try {
      await posta(0); const N = 2 * 1024 * 1024, t = process.hrtime.bigint(); await posta(N);
      const s = Number(process.hrtime.bigint() - t) / 1e9; agente.destroy();
      const mbps = N * 8 / 1e6 / s; log('live', 'upload medido: ' + mbps.toFixed(1) + ' Mbps'); return Math.round(mbps * 10) / 10;
    } catch (e) { agente.destroy(); log('live', 'upload não medido: ' + e.message); return null; }
  });

  ipcMain.handle('live:begin', (_e, o) => {
    const chave = o.chave != null ? String(o.chave) : chaveDe(o.servico);
    const alvo = destino(o.url, chave);
    if (!/^rtmps?:\/\//i.test(alvo)) throw new Error('endereço do serviço precisa começar com rtmp:// ou rtmps://');
    if (!chave) throw new Error('falta a chave da live');
    const args = argsFfmpeg({ alvo, fps: o.fps, audio: o.audio !== false, abps: o.abps, venc: o.venc || 'copy', vbps: o.vbps });
    const id = ++seq, bin = achaFfmpeg();
    log('live', 'começando: ' + mascara([bin, ...args].join(' '), chave));
    const p = spawn(bin, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    const v = { p, chave, t0: Date.now(), err: '', prog: {}, escrito: 0 };
    vivas.set(id, v);
    p.stdin.on('error', () => { });   // ffmpeg caiu no meio de uma escrita: o 'close' avisa
    let resto = '';
    p.stdout.on('data', (d) => {
      resto += d.toString(); const linhas = resto.split('\n'); resto = linhas.pop();
      for (const l of linhas) {
        const i = l.indexOf('='); if (i < 0) continue; const k = l.slice(0, i).trim(), val = l.slice(i + 1).trim(); v.prog[k] = val;
        if (k === 'progress') {
          const kbps = parseFloat(v.prog.bitrate) || 0;
          manda(id, { fase: 'no-ar', segs: Math.round((Date.now() - v.t0) / 1000), kbps, quadros: +v.prog.frame || 0, perdidos: +v.prog.drop_frames || 0, fila: p.stdin.writableLength || 0 });
        }
      }
    });
    p.stderr.on('data', (d) => { v.err = (v.err + d.toString()).slice(-2000); });
    p.on('error', (e) => { v.err = 'ffmpeg não abriu: ' + e.message; });
    p.on('close', (code) => {
      const parado = v.parando; vivas.delete(id);
      const msg = mascara(v.err.split('\n').filter(Boolean).slice(-2).join(' '), chave);
      log(parado ? 'live' : 'erro', 'live terminou (código ' + code + ')' + (msg ? ': ' + msg : ''));
      manda(id, parado ? { fase: 'parado' } : { fase: 'caiu', msg: msg || ('o envio parou (código ' + code + ')') });
    });
    return id;
  });
  // pedaços do gravador da página, na ordem; devolve quanto ainda falta o ffmpeg ler (a página avisa se a internet não acompanha)
  ipcMain.handle('live:chunk', async (_e, id, bytes) => {
    const v = vivas.get(id); if (!v || !v.p.stdin.writable) return -1;
    v.escrito += bytes.byteLength;
    v.p.stdin.write(Buffer.from(bytes));
    return v.p.stdin.writableLength;
  });
  ipcMain.handle('live:end', (_e, id) => {
    const v = vivas.get(id); if (!v) return false; v.parando = true;
    try { v.p.stdin.end(); } catch { }
    // o ffmpeg fecha sozinho quando a entrada acaba; se a rede travou, não fica pendurado
    setTimeout(() => { if (vivas.get(id) === v) { try { v.p.kill(); } catch { } } }, 3000);
    return true;
  });
  app.on('will-quit', () => { for (const v of vivas.values()) { v.parando = true; try { v.p.kill(); } catch { } } });
}

module.exports = { instalarLive, argsFfmpeg, destino, mascara };
