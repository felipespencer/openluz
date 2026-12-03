// Ponte da janela do OpenLuz Lízu (17-02): só a fila de conversão e os botões da janela.
const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('lizu', {
  adicionar: (caminhos) => ipcRenderer.invoke('lizu:adicionar', caminhos),
  escolher: (tipo) => ipcRenderer.invoke('lizu:escolher', tipo),
  remover: (ids) => ipcRenderer.invoke('lizu:remover', ids),
  limparProntos: () => ipcRenderer.invoke('lizu:limparProntos'),
  opcoes: (o) => ipcRenderer.invoke('lizu:opcoes', o),
  converter: () => ipcRenderer.invoke('lizu:converter'),
  cancelar: () => ipcRenderer.invoke('lizu:cancelar'),
  estado: () => ipcRenderer.invoke('lizu:estado'),
  disco: (alvo) => ipcRenderer.invoke('lizu:disco', alvo),
  mostrar: (p) => ipcRenderer.invoke('lizu:mostrar', p),
  janela: (acao) => ipcRenderer.invoke('lizu:janela', acao),
  abrirOpenLuz: () => ipcRenderer.invoke('lizu:abrirOpenLuz'),
  caminhoDe: (file) => { try { return webUtils.getPathForFile(file) || ''; } catch { return ''; } },
  aoMudar: (fn) => ipcRenderer.on('lizu:fila', (_e, d) => fn(d)),
});
