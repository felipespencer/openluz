// Controle da câmera (plano 12-28, maquete camera-mockup.html): resolução, quadros por segundo e os ajustes que o próprio
// aparelho aceita (brilho, contraste, exposição, balanço de branco…). O pedido vai para a câmera por applyConstraints; o que
// chega de fato é lido de volta (getSettings). Fica guardado no clipe (clip.cam) e lembrado por câmera para o próximo clipe.
export const CAM_RES = [[3840, 2160], [2560, 1440], [1920, 1080], [1600, 900], [1280, 720], [1024, 576], [800, 600], [640, 480]];
export const CAM_FPS = [60, 50, 30, 25, 15];
export const CAM_IMG = [['brightness', 'Brilho'], ['contrast', 'Contraste'], ['saturation', 'Saturação'], ['sharpness', 'Nitidez'], ['zoom', 'Zoom da câmera']];
const CHAVES = ['brightness', 'contrast', 'saturation', 'sharpness', 'zoom', 'exposureTime', 'exposureCompensation', 'colorTemperature'];
export const CAM_PADRAO = () => ({ w: 1920, h: 1080, fps: 30, adj: {}, exp: '', wb: '' });

const chave = (label) => 'openluz.camera.' + String(label || '').replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '');
export function camLembrada(label) { try { return JSON.parse(localStorage.getItem(chave(label)) || 'null'); } catch { return null; } }
function camLembra(c) { try { localStorage.setItem(chave(c.camLabel || c.name), JSON.stringify(c.cam)); } catch { } }

export const camTrack = (c) => (c && c.stream && c.stream.getVideoTracks()[0]) || null;
// o que a câmera aceita: capacidades do aparelho (null no celular ou sem stream)
export function camCaps(c) { const t = camTrack(c); try { return t && t.getCapabilities ? t.getCapabilities() : null; } catch { return null; } }
export function camAgora(c) { const t = camTrack(c); try { return t ? t.getSettings() : {}; } catch { return {}; } }

// pedido de formato para o getUserMedia / applyConstraints: o mais perto do pedido, sem a câmera recortar para escalar
export const camFormatoPedido = (cam) => ({ width: { ideal: cam.w }, height: { ideal: cam.h }, frameRate: { ideal: cam.fps }, resizeMode: { ideal: 'none' } });

// resoluções e qps que fazem sentido para este aparelho (até o máximo dele)
export function camResolucoes(c) {
  const k = camCaps(c), a = camAgora(c);
  const l = CAM_RES.filter(([w, h]) => !k || !k.width || (w <= k.width.max && h <= k.height.max));
  if (a.width && !l.some(([w, h]) => w === a.width && h === a.height)) l.push([a.width, a.height]);
  return l.sort((p, q) => q[0] * q[1] - p[0] * p[1]);
}
export function camQps(c) { const k = camCaps(c), mx = k && k.frameRate && k.frameRate.max; return CAM_FPS.filter(f => !mx || f <= Math.round(mx)); }

// guarda os valores de fábrica do aparelho (para o "padrão ↺") e reaplica o que estava escolhido
export async function camPrepara(c) {
  const a = camAgora(c);
  c.camDef = {}; for (const k of CHAVES) if (a[k] != null) c.camDef[k] = a[k];
  c.camDef.exp = a.exposureMode || ''; c.camDef.wb = a.whiteBalanceMode || '';
  await camAplicaAjustes(c);
  camLe(c);
}
// lê o tamanho que está chegando de verdade
export function camLe(c) {
  const a = camAgora(c), v = c.el;
  const w = (v && v.videoWidth) || a.width, h = (v && v.videoHeight) || a.height;
  if (w && h) { c.w = w; c.h = h; }
  c.camReal = { w: a.width || w, h: a.height || h, fps: a.frameRate ? Math.round(a.frameRate) : 0 };
  return c.camReal;
}
export async function camFormato(c, w, h, fps) {
  const t = camTrack(c); if (!t) return;
  c.cam = { ...(c.cam || CAM_PADRAO()), w, h, fps };
  try { await t.applyConstraints(camFormatoPedido(c.cam)); } catch { }
  await new Promise(r => setTimeout(r, 350));
  camLe(c); camLembra(c);
}
// ajustes: só manda o que o aparelho tem; modo manual antes do valor (a câmera ignora o tempo de exposição no automático)
export async function camAplicaAjustes(c) {
  const t = camTrack(c), k = camCaps(c); if (!t || !k || !c.cam) return;
  const adv = {}, cam = c.cam; c.camDef = c.camDef || {};
  if (cam.exp && (k.exposureMode || []).includes(cam.exp)) adv.exposureMode = cam.exp;
  if (cam.wb && (k.whiteBalanceMode || []).includes(cam.wb)) adv.whiteBalanceMode = cam.wb;
  for (const [n, v] of Object.entries(cam.adj || {})) if (k[n] && v != null) {
    if (n === 'exposureTime' && cam.exp !== 'manual') continue;
    if (n === 'colorTemperature' && cam.wb !== 'manual') continue;
    adv[n] = Math.max(k[n].min, Math.min(k[n].max, v));
  }
  // o aparelho só sai do automático com o valor junto: sem tempo/temperatura escolhidos, manda o atual
  const agora = camAgora(c);
  if (adv.exposureMode === 'manual' && adv.exposureTime == null && k.exposureTime) adv.exposureTime = agora.exposureTime ?? c.camDef.exposureTime ?? Math.round((k.exposureTime.min + k.exposureTime.max) / 2);
  if (adv.whiteBalanceMode === 'manual' && adv.colorTemperature == null && k.colorTemperature) adv.colorTemperature = agora.colorTemperature ?? c.camDef.colorTemperature ?? Math.round((k.colorTemperature.min + k.colorTemperature.max) / 2);
  if (!Object.keys(adv).length) return;
  try { await t.applyConstraints({ ...camFormatoPedido(cam), advanced: [adv] }); } catch { }
}
export async function camAjusta(c, nome, valor) {
  c.cam = c.cam || CAM_PADRAO();
  if (nome === 'exp' || nome === 'wb') c.cam[nome] = valor; else c.cam.adj = { ...(c.cam.adj || {}), [nome]: valor };
  await camAplicaAjustes(c); camLembra(c);
}
export async function camZera(c) {
  const d = c.camDef || {}; c.cam = { ...(c.cam || CAM_PADRAO()), adj: {}, exp: d.exp || '', wb: d.wb || '' };
  const adj = {}; for (const k of CHAVES) if (d[k] != null) adj[k] = d[k];
  c.cam.adj = adj; await camAplicaAjustes(c); c.cam.adj = {}; camLembra(c);
}
// troca o aparelho do clipe sem refazer o clipe
export async function camTroca(c, deviceId, label) {
  const cam = camLembrada(label) || c.cam || CAM_PADRAO();
  const s = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: deviceId }, ...camFormatoPedido(cam) }, audio: false });
  const velho = c.stream; c.stream = s; c.deviceId = deviceId; c.camLabel = label; c.cam = { ...CAM_PADRAO(), ...cam };
  if (c.el) { c.el.srcObject = s; await c.el.play().catch(() => { }); await new Promise(r => { if (c.el.videoWidth) r(); else { c.el.onloadedmetadata = r; setTimeout(r, 3000); } }); }
  try { for (const t of velho.getTracks()) t.stop(); } catch { }
  await camPrepara(c);
}
// lista de câmeras ligadas (atualizada quando algo é plugado)
let lista = [];
export const camLista = () => lista;
export async function camAtualizaLista() {
  try { lista = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput').map(d => ({ id: d.deviceId, label: d.label || 'Câmera' })); } catch { }
  return lista;
}
if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', camAtualizaLista);
