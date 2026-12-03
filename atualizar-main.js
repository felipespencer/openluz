// Atualização automática pelas releases do GitHub (plano 13-06).
// Procura alguns segundos depois de abrir (se "Atualizar sozinho" estiver ligado), baixa quieto e instala quando o
// programa é fechado. Nunca reinicia sem clique: "Reiniciar e atualizar" só pelo aviso ou pelo menu.
// Só liga no programa instalado; no desenvolvimento e no PROJ_TEST fica desligado. PROJ_UPDATE_URL (só para a
// bateria tools/atualizar-check.mjs) troca o GitHub por um servidor local.
const fs = require('node:fs');

function instalarAtualizador({ app, ipcMain, janela, prefsFile, log }) {
  let estado = { fase: 'parado' };
  const manda = (e) => { estado = e; const w = janela(); if (w && !w.isDestroyed()) w.webContents.send('update:estado', e); };
  const ligado = app.isPackaged && !process.env.PROJ_TEST;
  let au = null;
  if (ligado) {
    try {
      ({ autoUpdater: au } = require('electron-updater'));
      au.autoDownload = true; au.autoInstallOnAppQuit = true; au.allowDowngrade = false;
      au.logger = { info: (m) => log('atualizar', String(m)), warn: (m) => log('atualizar', String(m)), error: (m) => log('erro', 'atualizar: ' + m), debug: () => {} };
      if (process.env.PROJ_UPDATE_URL) au.setFeedURL({ provider: 'generic', url: process.env.PROJ_UPDATE_URL });
      au.on('checking-for-update', () => manda({ fase: 'procurando' }));
      au.on('update-not-available', () => manda({ fase: 'em-dia', versao: app.getVersion() }));
      au.on('update-available', (i) => manda({ fase: 'baixando', versao: i.version, pct: 0 }));
      au.on('download-progress', (p) => manda({ fase: 'baixando', versao: estado.versao, pct: Math.round(p.percent || 0) }));
      au.on('update-downloaded', (i) => manda({ fase: 'pronto', versao: i.version }));
      au.on('error', (e) => manda({ fase: 'erro', msg: simples(e) }));
    } catch (e) { au = null; log('erro', 'atualizar: ' + (e.message || e)); }
  }
  const procurar = async () => {
    if (!au) return { fase: 'desligado' };
    if (estado.fase === 'baixando' || estado.fase === 'pronto' || estado.fase === 'procurando') return estado;
    try { await au.checkForUpdates(); } catch (e) { manda({ fase: 'erro', msg: simples(e) }); }
    return estado;
  };
  ipcMain.handle('update:estado', () => (au ? estado : { fase: 'desligado' }));
  ipcMain.handle('update:procurar', () => procurar());
  ipcMain.handle('update:instalar', () => { if (au && estado.fase === 'pronto') { setImmediate(() => au.quitAndInstall(false, true)); /* 13-07: com a janela do instalador (barra de progresso) */ return true; } return false; });
  if (au) {
    let sozinho = true;
    try { sozinho = JSON.parse(fs.readFileSync(prefsFile(), 'utf8')).atualizarSozinho !== false; } catch {}
    if (sozinho) setTimeout(procurar, Number(process.env.PROJ_UPDATE_DEMORA || 10000));
  }
}

// erro em uma frase de gente
function simples(e) {
  const m = String((e && e.message) || e || '');
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ECONNRESET|net::|getaddrinfo|network/i.test(m)) return 'Sem conexão com a internet (ou o GitHub não respondeu). Tente de novo mais tarde.';
  if (/404|latest\.yml/i.test(m)) return 'A página de versões ainda não tem a atualização pronta. Tente de novo mais tarde.';
  return 'Não deu para procurar a atualização agora.';
}

module.exports = { instalarAtualizador };
