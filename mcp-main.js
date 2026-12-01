// Conector para IAs (Fase 16, plano 16-01): servidor MCP do OpenLuz, no processo principal.
// MCP é JSON-RPC 2.0 por HTTP (transporte "Streamable HTTP", só a parte de POST com resposta JSON). O endereço é
// http://127.0.0.1:<porta>/mcp/<chave>: sem a chave certa, nada responde. Pedido com cabeçalho Origin (página de navegador)
// é recusado. "Acesso pela internet" liga um túnel do Cloudflare (cloudflared, baixado na primeira vez) que leva um
// endereço https público até aqui; a chave continua no caminho. As ferramentas rodam na janela (app/mcp.js): o pedido vai
// por IPC e a resposta volta pelo mesmo caminho.
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const VERSOES = ['2025-06-18', '2025-03-26', '2024-11-05'];
const PORTA_PADRAO = 47800;

function criaConector({ app, ipcMain, janela, log, versao }) {
  const ARQ = () => path.join(app.getPath('userData'), 'conector.json');
  let cfg = { local: false, internet: false, nivel: 'ver', chave: '' };
  try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(ARQ(), 'utf8')) }; } catch { }
  if (!cfg.chave) cfg.chave = crypto.randomBytes(24).toString('base64url');
  const guarda = () => { try { fs.writeFileSync(ARQ(), JSON.stringify(cfg)); } catch { } };
  let srv = null, porta = 0, tunel = null, urlPublica = '', erroTunel = '', seq = 0;
  const esperando = new Map();
  const registro = [];   // o que a IA fez por último (mostrado na janela)
  const anota = (txt) => { registro.unshift({ t: Date.now(), txt }); registro.length = Math.min(registro.length, 30); avisa(); };
  const avisa = () => { const w = janela(); if (w && !w.isDestroyed()) w.webContents.send('mcp:estado', estado()); };
  const estado = () => ({ ...cfg, porta, urlLocal: porta ? `http://127.0.0.1:${porta}/mcp/${cfg.chave}` : '', urlPublica: urlPublica ? `${urlPublica}/mcp/${cfg.chave}` : '', erroTunel, registro });

  // pergunta à janela; ela roda a ferramenta e responde
  function chamaJanela(nome, args, nivel = cfg.nivel) {
    const w = janela(); if (!w || w.isDestroyed()) return Promise.resolve({ isError: true, content: [{ type: 'text', text: 'A janela do OpenLuz não está aberta.' }] });
    const id = ++seq;
    return new Promise((ok) => {
      const t = setTimeout(() => { esperando.delete(id); ok({ isError: true, content: [{ type: 'text', text: 'O OpenLuz não respondeu a tempo.' }] }); }, 30000);
      esperando.set(id, (r) => { clearTimeout(t); ok(r); });
      w.webContents.send('mcp:chamada', { id, nome, args: args || {}, nivel });
    });
  }
  ipcMain.on('mcp:resposta', (_e, { id, resultado, nota }) => { const f = esperando.get(id); if (f) { esperando.delete(id); f(resultado); } if (nota) anota(nota); });
  let ferramentas = [];
  ipcMain.on('mcp:ferramentas', (_e, lista) => { ferramentas = lista || []; });

  async function rpc(m) {
    const r = (result) => ({ jsonrpc: '2.0', id: m.id, result }), e = (code, message) => ({ jsonrpc: '2.0', id: m.id, error: { code, message } });
    switch (m.method) {
      case 'initialize': {
        const v = m.params && VERSOES.includes(m.params.protocolVersion) ? m.params.protocolVersion : VERSOES[0];
        const quem = m.params && m.params.clientInfo ? m.params.clientInfo.name : 'IA';
        anota('conectou: ' + quem);
        return r({ protocolVersion: v, capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'openluz', title: 'OpenLuz', version: versao },
          instructions: 'Controla o OpenLuz, programa de VJ e projeção mapeada. Camadas e colunas são numeradas como na tela: a camada 1 é a de baixo, a coluna 1 a da esquerda. Comece por estado para ver o que há. ' + (cfg.nivel === 'mexer' ? 'Pode mexer; tudo volta com Ctrl+Z no programa.' : 'Está em "só ver": as ferramentas que mexem recusam.') });
      }
      case 'ping': return r({});
      case 'tools/list': return r({ tools: ferramentas });
      case 'tools/call': {
        const p = m.params || {};
        if (!ferramentas.some(f => f.name === p.name)) return e(-32602, 'ferramenta desconhecida: ' + p.name);
        return r(await chamaJanela(p.name, p.arguments));
      }
      default: return m.id === undefined ? null : e(-32601, 'método não suportado: ' + m.method);
    }
  }

  function trata(req, res) {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname !== '/mcp/' + cfg.chave) { res.writeHead(404); res.end(); return; }
    if (req.headers.origin) { res.writeHead(403); res.end(); return; }   // página de navegador tentando falar com o PC
    if (req.method === 'GET' || req.method === 'DELETE') { res.writeHead(405, { Allow: 'POST' }); res.end(); return; }
    if (req.method !== 'POST') { res.writeHead(405); res.end(); return; }
    let corpo = '';
    req.on('data', (d) => { corpo += d; if (corpo.length > 2e6) req.destroy(); });
    req.on('end', async () => {
      let msg; try { msg = JSON.parse(corpo); } catch { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON inválido' } })); return; }
      const lista = Array.isArray(msg) ? msg : [msg];
      const resp = (await Promise.all(lista.map(rpc))).filter(Boolean);
      if (!resp.length) { res.writeHead(202); res.end(); return; }
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(Array.isArray(msg) ? resp : resp[0]));
    });
  }

  function liga() {
    if (srv) return Promise.resolve();
    return new Promise((ok) => {
      srv = http.createServer(trata);
      const tenta = (p) => { srv.once('error', () => { if (p) tenta(0); else { srv = null; ok(); } }); srv.listen(p, '127.0.0.1', () => { porta = srv.address().port; log('conector', 'ligado na porta ' + porta); ok(); }); };
      tenta(PORTA_PADRAO);
    });
  }
  function desliga() { paraTunel(); if (srv) { srv.close(); srv = null; porta = 0; } }

  // ---- túnel do Cloudflare (endereço público trycloudflare.com) ----
  const CF = () => path.join(app.getPath('userData'), 'cloudflared.exe');
  async function baixaCloudflared() {
    if (fs.existsSync(CF())) return CF();
    const url = 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe';
    const r = await fetch(url); if (!r.ok) throw new Error('não consegui baixar o cloudflared (' + r.status + ')');
    const tmp = CF() + '.baixando'; fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer())); fs.renameSync(tmp, CF());
    return CF();
  }
  // O túnel roda solto (detached) e sobrevive ao OpenLuz fechar: ao reabrir, o mesmo endereço volta a valer (até o PC reiniciar
  // ou a pessoa desligar o "Pela internet"). tunel.json guarda pid, endereço e porta; a porta é fixa (47800) para isso funcionar.
  const TUN = () => path.join(app.getPath('userData'), 'tunel.json'), TLOG = () => path.join(app.getPath('userData'), 'cloudflared.log');
  const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
  let vigia = null;
  function vigiar() {
    clearInterval(vigia);
    vigia = setInterval(() => {
      if (!tunel || vivo(tunel)) return;
      log('conector', 'o túnel caiu; ' + (cfg.internet ? 'religando' : 'fica desligado'));
      tunel = null; urlPublica = ''; try { fs.unlinkSync(TUN()); } catch { }
      if (cfg.internet) { erroTunel = 'o túnel caiu; religando…'; ligaTunel(); }
      avisa();
    }, 10000);
  }
  async function ligaTunel() {
    if ((tunel && urlPublica) || !porta) return;
    erroTunel = ''; avisa();
    let t = null; try { t = JSON.parse(fs.readFileSync(TUN(), 'utf8')); } catch { }
    if (t && t.porta === porta && t.url && vivo(t.pid)) { tunel = t.pid; urlPublica = t.url; log('conector', 'túnel de antes reaproveitado ' + urlPublica); vigiar(); avisa(); return; }
    if (t && vivo(t.pid)) { try { process.kill(t.pid); } catch { } }
    let exe; try { exe = await baixaCloudflared(); } catch (e) { erroTunel = e.message; avisa(); return; }
    const fd = fs.openSync(TLOG(), 'w');
    const p = spawn(exe, ['tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:' + porta], { windowsHide: true, detached: true, stdio: ['ignore', fd, fd] });
    p.unref(); fs.closeSync(fd); tunel = p.pid;
    for (let i = 0; i < 60 && !urlPublica; i++) {
      await new Promise(r => setTimeout(r, 500));
      let txt = ''; try { txt = fs.readFileSync(TLOG(), 'utf8'); } catch { }
      const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(txt); if (m) urlPublica = m[0];
      if (!vivo(p.pid)) break;
    }
    if (!urlPublica) { erroTunel = 'o túnel não abriu (veja cloudflared.log na pasta de dados)'; try { process.kill(p.pid); } catch { } tunel = null; avisa(); return; }
    fs.writeFileSync(TUN(), JSON.stringify({ pid: p.pid, url: urlPublica, porta }));
    log('conector', 'túnel ' + urlPublica); vigiar(); avisa();
  }
  function paraTunel() { clearInterval(vigia); if (tunel) { try { process.kill(tunel); } catch { } tunel = null; } try { fs.unlinkSync(TUN()); } catch { } urlPublica = ''; }

  async function aplica() {
    if (cfg.local || cfg.internet) await liga(); else desliga();
    if (cfg.internet) await ligaTunel(); else paraTunel();
    avisa();
  }
  // 09-04: baixa uma mídia de um endereço https para Vídeos/OpenLuz/IA (o Higgsfield apaga o dele em 7 dias)
  const TIPOS = { 'video/mp4': '.mp4', 'video/quicktime': '.mov', 'video/webm': '.webm', 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' };
  ipcMain.handle('mcp:baixar', async (_e, url, nome) => {
    let u; try { u = new URL(String(url)); } catch { throw new Error('endereço inválido'); }
    if (u.protocol !== 'https:') throw new Error('só endereços https');
    const r = await fetch(u, { redirect: 'follow' }); if (!r.ok) throw new Error('o endereço respondeu ' + r.status);
    const tipo = String(r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase(), extUrl = (/\.(mp4|mov|webm|png|jpe?g|webp|gif)$/i.exec(u.pathname) || [])[0];
    const ext = TIPOS[tipo] || (extUrl ? extUrl.toLowerCase().replace('.jpeg', '.jpg') : '');
    if (!ext) throw new Error('não é vídeo nem imagem (' + (tipo || 'tipo desconhecido') + ')');
    const tam = +r.headers.get('content-length') || 0; if (tam > 500e6) throw new Error('arquivo maior que 500 MB');
    const buf = Buffer.from(await r.arrayBuffer()); if (buf.length > 500e6) throw new Error('arquivo maior que 500 MB');
    const dir = path.join(app.getPath('videos'), 'OpenLuz', 'IA'); fs.mkdirSync(dir, { recursive: true });
    const base = String(nome || path.basename(u.pathname, extUrl || '') || 'ia').replace(/[^\w\-áéíóúâêôãõç ]+/gi, '_').slice(0, 60) || 'ia';
    const d = new Date(), p2 = (n) => String(n).padStart(2, '0'), carimbo = d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '-' + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds());
    const arq = path.join(dir, base + '-' + carimbo + ext); fs.writeFileSync(arq, buf);
    return { path: arq, name: path.basename(arq), size: buf.length };
  });
  ipcMain.handle('mcp:get', () => estado());
  // copiar pela área de transferência do Windows: a do navegador falha em silêncio nesta janela
  ipcMain.handle('mcp:copiar', (_e, txt) => { require('electron').clipboard.writeText(String(txt || '')); return true; });
  ipcMain.handle('mcp:set', async (_e, novo) => {
    const antes = cfg.chave;
    cfg = { ...cfg, ...novo }; if (novo && novo.novaChave) { cfg.chave = crypto.randomBytes(24).toString('base64url'); delete cfg.novaChave; }
    if (cfg.chave !== antes) anota('chave trocada: endereços antigos param de valer');
    guarda(); await aplica(); return estado();
  });
  app.on('before-quit', () => { clearInterval(vigia); if (srv) { srv.close(); srv = null; } });   // o túnel fica vivo para o mesmo endereço valer ao reabrir
  aplica();
  return { estado, executa: chamaJanela, ferramentas: () => ferramentas };
}
module.exports = { criaConector };
