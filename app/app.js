// OpenLuz — janela de controle.
// Estado: uma composição com camadas; cada camada tem uma casa por coluna e mostra um clipe
// por vez. Regras de uso (definidas pelo usuário em 2026-10-13):
//   - clicar na miniatura ou no nome (rodapé) dispara o clipe do começo, sempre (mudado em 2026-10-14; antes o rodapé só mostrava a prévia);
//   - clicar numa casa vazia não abre nada: a camada fica preta;
//   - coluna dispara todas as camadas; a que não tem clipe naquela coluna fica preta;
//   - arquivo solto numa casa vira clipe guardado, sem ir para o ar;
//   - abrir o programa começa sempre do zero.
import { Engine, IDENT_TR } from './engine.js';
import { MIXER_OPT, MIXER_OPTS, randomMixer } from './mixers.js';
import * as M from './screens.js';
import * as C from './clips.js';
const { PLAY_MODES } = C;
import { AdvancedOutput } from './ao.js';
import { LaserModule } from './laser.js';
import { Panels } from './panels.js';
import { Browser } from './browser.js';
import { Recorder } from './record.js';
import { Live, liveDialog } from './live.js';
import { mkFx, cloneFx } from './effects.js';
import { AUTOPILOT, GROUP, XFADE, serializeComposition, deserializeComposition, SETTINGS } from './composition.js';
import { Menubar, openDialog, askText, confirmBox, installShortcuts, shortcutsDialog } from './menus.js';
import { KeyMap } from './keymap.js';
import { EditorTexto } from './text-editor.js';
import { Automape } from './automape.js';
import { WebcamOut } from './webcam.js';
import { tickFace, marcaNaPrevia, desenharMarca, nativoSaiu as rostoSaiu } from './face.js';
import { tickAdesivos } from './adesivos.js';
import { initSplitters } from './splitters.js';
import { paintScan } from './laser-model.js';
import { ligaConector } from './mcp.js';
import { ESTILOS_CARTAZ, caixasDoEstilo } from './cartaz.js';
import { FramePlayer } from './player.js';
import { listFonts } from './text.js';
import { BPM, SNAPS, advance, tap, resync, setBpm, click, effBpm, applyAnims } from './beat.js';
import { APC40 } from './apc40.js';
import { AudioEngine, mkAudioFx } from './audio.js';
import { Segmenter } from './segment.js';
import { effectById, EFFECTS, PESADOS } from './effects.js';
import { sourceById } from './sources.js';

let COLS = 8; const COMP_W = 1920, COMP_H = 1080;
const $ = (id) => document.getElementById(id);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const D = window.projDesktop || null;
// OpenLuz Algodão-doce (18-02): o mesmo programa, leve, para PC fraco com 2 projetores. Aberto pelo atalho (--algodao).
// Não sobe o recorte de fundo nem o Seguir rosto; laser, Automape, IA, conector, webcam virtual e APC40 avisam que estão
// desligados; até 4 camadas, só efeitos leves, Prévia desligada, Ctrl+Z de 3 passos. Nada é apagado da composição.
const ALGODAO = !!(D && D.algodao), ALGO_CAMADAS = 4;
const fora = (nome) => toast('“' + nome + '” está desligado no Algodão-doce. Para usar: OpenLuz › Reabrir no modo normal.', 4500);
const pesado = (id) => ALGODAO && PESADOS.has(id);
// vídeos preparados (Lízu) decodificam na placa de vídeo (12-34, pedido do Felipe em 2026-12-05): no processador, 4K a 2x e
// de trás para frente ficavam picados (30 repetidos e 37 pulados em 5 s); na placa, 0 e 0, com as duas saídas e 8 camadas de
// efeitos e Background Removal no ar. Em outubro a placa caía com 3 decodificadores, num código que já não existe; se um
// vídeo der erro na placa, só ele volta ao processador (player.js). A preferência nova (decodProcessador) não herda a antiga
// (hwDecode), que gravava "desligado" ao dar OK na Configuração
window.__projSoftDecode = false;
if (D) D.prefs.get().then(p => { window.__projSoftDecode = !!p.decodProcessador; }).catch(() => { });
// registro: tudo que dá errado na janela vai para o processo principal (openluz.log)
const logW = (kind, msg) => { try { if (D && D.log) D.log.write(kind, msg); } catch { } };
addEventListener('error', (e) => logW('erro', (e.message || '') + ' @ ' + (e.filename || '') + ':' + (e.lineno || 0) + (e.error && e.error.stack ? ' | ' + e.error.stack : '')));
addEventListener('unhandledrejection', (e) => logW('promise', (e.reason && (e.reason.stack || e.reason.message)) || String(e.reason)));

let seq = 1;
const mkLayer = (n) => ({ id: seq++, name: typeof n === 'string' ? n : 'Camada ' + n, master: 1, volume: 1, opacity: 1, blend: 'normal', bypass: false, on: -1, clips: Array(COLS).fill(null), autopilot: AUTOPILOT(), fx: [], transform: IDENT_TR(), transition: 0, transMode: 'alpha', transOpt: MIXER_OPT(), blendOpt: MIXER_OPT(), prev: null, group: null, solo: false, bus: null, ghost: null });
// deck: guarda uma linha de clipes por camada (cells[layer.id]); a camada mostra a linha do deck atual em L.clips
let dseq = 1, gseq = 1;
const mkDeck = (name) => ({ id: dseq++, name: name || 'Deck ' + dseq, color: '', closed: false, cells: {}, sel: null, selLayer: null });
const mkGroup = (name) => Object.assign(GROUP(name || 'Grupo ' + gseq), { id: gseq++ });
// composição nova: 5 camadas (4 no Algodão-doce)
const camadasIniciais = () => (ALGODAO ? [4, 3, 2, 1] : [5, 4, 3, 2, 1]).map(n => mkLayer(n));
const state = { name: '', layers: camadasIniciais(), selLayer: 0, sel: null, master: 1, opacity: 1, speed: 1, compAutopilot: AUTOPILOT(), settings: SETTINGS(), colNames: {}, groups: [], decks: [mkDeck('Deck 1')], deck: 0, xfade: XFADE(), selGroup: null, bpm: BPM(), colSnap: {} };   // layers[0] = a de cima
let drag = null;
// o clipe no ar da camada: o da casa ligada ou, depois de trocar de deck, o que continua tocando (ghost)
const liveClip = (L) => L.on >= 0 ? L.clips[L.on] : (L.ghost || null);
const groupOf = (L) => L && L.group != null ? state.groups.find(g => g.id === L.group) || null : null;
const groupLayers = (g) => state.layers.map((L, i) => L.group === g.id ? i : -1).filter(i => i >= 0);
const layerSpeed = (L) => state.speed * ((groupOf(L) || {}).speed ?? 1);
const lockedLayer = (li) => !!(groupOf(state.layers[li]) || {}).lock;
// as linhas de clipes de uma camada em todos os decks (a atual primeiro)
const rowsOf = (L) => [L.clips, ...state.decks.filter((d, i) => i !== state.deck).map(d => d.cells[L.id]).filter(Boolean)];

// o motor desenha num canvas escondido; o monitor da composição é um canvas 2D que recebe a cópia
let engine;
try { engine = new Engine(COMP_W, COMP_H); }
catch (e) {
  // a placa de vídeo pode estar reiniciando (o processo de GPU acabou de cair): tenta de novo por 8 s, depois reabre o programa
  logW('webgl', 'WebGL2 indisponível ao abrir: ' + e.message);
  document.body.insertAdjacentHTML('beforeend', '<div id="glWait" style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#0e0e0e;color:#ececec;font:14px Segoe UI;z-index:9999">A placa de vídeo está reiniciando… aguarde</div>');
  let n = 0; const again = () => { try { engine = new Engine(COMP_W, COMP_H); location.reload(); } catch { if (++n < 8) setTimeout(again, 1000); else { logW('webgl', 'WebGL2 não voltou; reabrindo o programa'); if (D && D.log) D.log.relaunch(); } } };
  setTimeout(again, 1000);
  throw e;
}
engine.canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); logW('webgl', 'contexto WebGL perdido (a placa de vídeo travou): salvando e reabrindo');
  toast('A placa de vídeo travou. Salvando a composição e reabrindo…');
  autosave().then(() => { try { sessionStorage.setItem('projRecover', 'gpu'); } catch { } setTimeout(() => location.reload(), 3000); });   // normalmente o processo principal reabre o programa antes disso
});
// composição automática: salva sozinho a cada 30 s (e antes de reabrir); depois de uma queda, volta de onde estava
let lastAutosave = '';
async function autosave() {
  if (!D) return;
  try {
    const j = serializeComposition(state, laser, COLS);
    // primeira rodada com o programa como abriu (sem clipes e sem nome): esse retrato não é gravado, para não passar por cima da
    // composição automática da sessão anterior; qualquer mudança depois disso é gravada, mesmo com a grade vazia (só mapeamento, por exemplo)
    if (autosave.vazia === undefined) autosave.vazia = state.name || state.layers.some(L => L.clips.some(Boolean)) ? null : j;
    if (j === lastAutosave || j === autosave.vazia) return;
    await D.comps.save('_automatica', j); lastAutosave = j; autosave.falhou = false;   // só conta como salvo depois de gravar
  } catch (e) { logW('autosave', e.message); if (!autosave.falhou) { autosave.falhou = true; toast('Não consegui gravar a composição automática: ' + e.message); } }
}
setInterval(autosave, 30000);
addEventListener('beforeunload', () => { try { if (sessionStorage.getItem('projRecover')) return; } catch { } });
(async () => {
  if (!D) return;
  let why = ''; try { why = sessionStorage.getItem('projRecover') || ''; sessionStorage.removeItem('projRecover'); } catch { }
  let crash = ''; try { crash = await D.log.lastCrash(); } catch { }
  if (!why && !crash) return;
  try { const j = await D.comps.load('_automatica'); await loadComposition(j, state.name, { noAr: true }); zeraHist();
    try { if (localStorage.getItem('projSaidaAberta') === '1') setTimeout(() => openOutputs(), 600); } catch { }   // as saídas que estavam abertas reabrem sozinhas
    toast('O programa reabriu depois de travar (' + (crash || 'placa de vídeo') + ') e recuperou a composição automática. Registro: Projecionista → Abrir o registro.'); }
  catch { toast('O programa reabriu depois de travar' + (crash ? ': ' + crash : '') + '. Veja OpenLuz → Abrir o registro.'); }
})();
// a cada minuto: memória da janela e o que está no ar, para achar vazamentos
setInterval(() => { const m = performance.memory; logW('memoria', (m ? Math.round(m.usedJSHeapSize / 1048576) + ' MB de JS' : '?') + ' · ' + state.layers.filter(L => L.on >= 0).length + ' no ar · ' + state.layers.reduce((a, L) => a + L.clips.filter(Boolean).length, 0) + ' clipes · ' + state.decks.length + ' decks · fps ' + state.settings.fps); }, 60000);
engine.compTransform = IDENT_TR();
// a composição salva os efeitos e a transformação que moram no motor (antes compFx saía vazio no arquivo)
Object.defineProperty(state, 'compFx', { get: () => engine.compFx, enumerable: false }); Object.defineProperty(state, 'compTransform', { get: () => engine.compTransform, enumerable: false });
engine.groups = state.groups; engine.xfade = state.xfade; engine.beat = state.bpm; C.setBeatClock(state.bpm);
const seg = new Segmenter(engine); let segErrShown = '';
// o worker e o processo nativo do recorte sobem logo depois do programa abrir (e aquecem os modelos no DirectML), para o
// Background Removal recortar desde o primeiro quadro em vez de ficar ~5 s sem máscara (Felipe, 2026-10-30)
// 18-02: não sobe mais sozinho na abertura (custava ≈550 MB a quem não usa): sobe quando algum clipe, camada, grupo ou a
// composição ganha o Background Removal (o laço confere a cada segundo), ainda antes de ir para o ar. No Algodão-doce, nunca.
const temRecorte = () => { const tem = (fx) => (fx || []).some(f => f.id === 'backgroundremoval'); return tem(engine.compFx) || state.groups.some(g => tem(g.fx)) || state.layers.some(L => tem(L.fx) || L.clips.some(c => c && tem(c.fx))); };
let segOlhado = 0;
const segSobDemanda = (now) => { if (ALGODAO || seg.worker || now - segOlhado < 1) return; segOlhado = now; try { if (temRecorte()) seg.start(); } catch (e) { console.warn('recorte: não subiu', e); } };
// 12-35: com recorte em algum lugar, o Lízu decodifica no processador (player.js, FramePlayer.setIA); conferido a cada segundo
let iaOlhado = 0;
const iaTiraDaPlaca = (now) => { if (now - iaOlhado < 1) return; iaOlhado = now; try { FramePlayer.setIA(!ALGODAO && temRecorte()); } catch (e) { console.warn('recorte × placa', e); } };
const audio = new AudioEngine(); audio.desktop = D; C.setAudioEngine(audio); state.audioSettings = audio.settings; state.bpm.audio = audio.levels; state.bpm.audioBy = { comp: audio.compLevels, mic: audio.micLevels }; state.bpm.audioBand = (src, f0, f1) => audio.bandLevel(src, f0, f1);   // a FFT entra nas animações pelo relógio
const monCanvas = document.createElement('canvas'); monCanvas.width = COMP_W; monCanvas.height = COMP_H;
$('outScr').appendChild(monCanvas);
// Ajuda de primeira vez (13-02): convite na grade vazia e aviso de que falta clicar para pôr no ar. São elementos da janela de
// controle, fora do canvas do motor: nada disso vai para a saída, a gravação ou a webcam virtual.
const airHint = document.createElement('div'); airHint.id = 'airHint'; airHint.textContent = 'Clique na miniatura do clipe para pôr no ar'; airHint.hidden = true; $('outScr').appendChild(airHint);
const gridHint = document.createElement('div'); gridHint.id = 'gridHint'; gridHint.hidden = true;
gridHint.innerHTML = '<b>Arraste um vídeo ou uma imagem para uma casa</b><span>ou dê duplo clique em algo da aba Fontes</span>';
let airedOnce = null;   // null: ainda não li as preferências (o aviso espera); true: a pessoa já pôs um clipe no ar neste computador
const airedSave = () => { try { localStorage.setItem('projJaPosNoAr', '1'); } catch { } if (D) D.prefs.get().then(p => D.prefs.set({ ...p, airedOnce: true })).catch(() => { }); };
function firstHints() {
  const has = state.layers.some(L => L.clips.some(Boolean)) || state.decks.some(d => Object.values(d.cells).some(row => row && row.some(Boolean)));
  const air = state.layers.some(L => L.on >= 0);
  if (air && airedOnce === false) { airedOnce = true; airedSave(); }
  gridHint.hidden = has; if (!has) $('grid').appendChild(gridHint);
  airHint.hidden = !(has && !air && airedOnce === false);
}
const monCtx = monCanvas.getContext('2d');
$('compInfo').textContent = COMP_W + '×' + COMP_H;

// conta-gotas (12-24, maquete aprovada): armado por um botão do painel, o próximo clique na Prévia ou na Composição
// pega a cor (média de 5 × 5 pixels do quadro) e devolve "#rrggbb"; Esc ou clicar de novo no botão cancela
// desligar(): tira a chave do ar enquanto lê (a cor tem de vir da imagem antes da chave, senão o segundo clique pega o
// que ficou no lugar do verde) e devolve a função que religa
let gota = null, gotaDesl = null;
function pegarCor(onPick, desligar) {
  if (gota) { fimGota(); return false; }
  gota = onPick; gotaDesl = desligar || null; document.body.classList.add('gota'); toast('Conta-gotas: clique na cor na Prévia ou na Composição. Esc cancela.'); return true;
}
function fimGota() { gota = null; gotaDesl = null; document.body.classList.remove('gota'); }
// 20-01: ⤢ no canto inferior direito da Composição e da Prévia amplia a imagem no meio do programa; ✕, Esc ou clique fora
// voltam. A própria tela (o mesmo canvas, ao vivo) muda de lugar e volta: nada é desenhado a mais.
let ampliado = null;
function ampliar(id) {
  if (ampliado) desampliar();
  const scr = $(id), volta = scr.parentNode, fundo = el('div', 'ampliaFundo'), mon = el('div', 'mon ampliaMon'), cx = el('div', 'caixa');
  const cap = el('div', 'cap'); cap.append(el('span', '', id === 'outScr' ? 'Composição' : 'Prévia'), el('span', '', 'Esc ou ✕ para voltar'));
  const x = el('button', 'ampliaX', '✕'); x.type = 'button'; x.title = 'Fechar (Esc)'; x.onclick = desampliar;
  fundo.addEventListener('pointerdown', (e) => { if (e.target === fundo) desampliar(); });
  cx.appendChild(scr); mon.append(cap, cx, x); fundo.appendChild(mon); document.body.appendChild(fundo);
  scr.classList.add('ampliada'); ampliado = { id, scr, volta, fundo };
}
function desampliar() { if (!ampliado) return; const a = ampliado; ampliado = null; a.scr.classList.remove('ampliada'); a.volta.appendChild(a.scr); a.fundo.remove(); }
function botaoAmpliar(id) {
  const scr = $(id); if (scr.querySelector(':scope > .ampliaBt')) return;
  const b = el('button', 'ampliaBt'); b.type = 'button'; b.innerHTML = '⤢';
  b.title = id === 'outScr' ? 'Ampliar a Composição (Esc volta)' : 'Ampliar a Prévia (Esc volta)'; b.dataset.help = 'Ampliar|Mostra a imagem grande no meio do programa. ✕ ou Esc volta.';
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  b.onclick = (e) => { e.stopPropagation(); if (ampliado && ampliado.id === id) desampliar(); else ampliar(id); };
  scr.appendChild(b);
}
botaoAmpliar('outScr'); if (!ALGODAO) botaoAmpliar('prevScr');
addEventListener('keydown', (e) => { if (e.key === 'Escape' && ampliado && !gota) { e.preventDefault(); e.stopPropagation(); desampliar(); } }, true);
for (const id of ['outScr', 'prevScr']) $(id).addEventListener('pointerdown', (e) => {
  if (!gota || e.button !== 0) return;
  const cv = $(id).querySelector($(id).classList.contains('montado') ? '.mont canvas' : 'canvas'); if (!cv) return;
  if (e.target.closest('button')) return;
  e.preventDefault(); e.stopPropagation();
  if (id === 'prevScr' && !previewCell() && !previewPath) { toast('A Prévia está vazia: clique na cor na Composição, ou no nome de um clipe antes. Esc cancela.'); return; }   // não pega o preto da Prévia vazia
  const r = cv.getBoundingClientRect(), s = Math.min(r.width / cv.width, r.height / cv.height), ox = r.left + (r.width - cv.width * s) / 2, oy = r.top + (r.height - cv.height * s) / 2;
  const x = Math.round((e.clientX - ox) / s), y = Math.round((e.clientY - oy) / s);
  if (x < 0 || y < 0 || x >= cv.width || y >= cv.height) return;
  const f = gota, religa = gotaDesl ? gotaDesl() : null; fimGota();
  const le = () => {
    const d = cv.getContext('2d').getImageData(Math.max(0, x - 2), Math.max(0, y - 2), 5, 5).data; let rr = 0, gg = 0, bb = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { rr += d[i]; gg += d[i + 1]; bb += d[i + 2]; n++; }
    const hex = '#' + [rr, gg, bb].map(v => Math.round(v / n).toString(16).padStart(2, '0')).join('');
    if (religa) religa(); f(hex); toast('Cor pega: ' + hex.toUpperCase());
  };
  if (!religa) return le();
  let q = 0; const espera = () => { if (++q < 6) requestAnimationFrame(espera); else le(); }; requestAnimationFrame(espera);   // a chave sai do ar por alguns quadros
}, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && gota) { e.preventDefault(); e.stopPropagation(); fimGota(); toast('Conta-gotas cancelado'); } }, true);
function toast(msg, ms = 2200) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), ms); }

// ---------- clipes na grade ----------
function putClip(li, col, clip) {
  if (lockedLayer(li)) { toast('Grupo travado: destrave no menu Grupo'); return; }
  if (clip && clip.trig === 'normal' && state.settings.trig !== 'normal') clip.trig = state.settings.trig;
  const L = state.layers[li], old = L.clips[col];
  if (old) { if (L.on === col) { C.stopClip(old); L.on = -1; } dropClip(old); }
  L.clips[col] = clip; state.sel = { l: li, c: col }; render();
}
async function putFiles(li, col, files) {
  const L = state.layers[li]; let ok = 0;
  for (let i = 0; i < files.length && col + i < COLS; i++) {
    try { putClip(li, col + i, await C.clipFromFile(files[i], D ? D.pathOf : null)); ok++; } catch (e) { toast(e.message); }
  }
  return ok;
}
// ✦ IA generativa (plano 09-02): a casa começa com a imagem de espera e o pedido no painel; cada versão escolhida troca a imagem
// no mesmo lugar, com os mesmos ajustes (e no ar, se estava)
const IAGEN = () => ({ pedido: '', estilo: 'ia', prop: '16:9', qtd: 4, depois: 'parada', versoes: [], esc: -1, gerando: false, erro: '' });
async function putIaGen(li, col) {
  if (!D || !D.iaImg) { toast('A IA generativa só funciona no programa instalado no Windows'); return false; }
  try { const c = await C.clipFromPath(await D.iaImg.espera()); c.name = 'IA generativa'; c.iagen = IAGEN(); putClip(li, col, c); panels.tab = 'clip'; render(); return true; }
  catch (e) { toast(e.message); return false; }
}
async function iaTrocarImagem(old, path) {
  let li = -1, col = -1; state.layers.forEach((L, i) => { const k = L.clips.indexOf(old); if (k >= 0) { li = i; col = k; } });
  if (li < 0) return null;
  const L = state.layers[li], noAr = L.on === col;
  const n = await C.clipFromPath(path);
  C.applyClipProps(n, { ...C.serializeClip(old), kind: 'image' }); n.iagen = old.iagen; n.name = (old.iagen.pedido || 'IA generativa').slice(0, 28);
  markUndo(); putClip(li, col, n); if (noAr) trigger(li, col);
  render(); return n;
}
async function putPath(li, col, path, name) {
  try { putClip(li, col, await C.clipFromPath(path, name, D)); return true; }
  catch (e) {
    // vídeo que o motor não lê (ProRes, DNxHD, HAP...): o Resolume toca; aqui ele é preparado (H.264 todo intra) e entra na
    // mesma casa quando acabar (12-34). Antes só aparecia "Não consegui abrir"
    const nm = name || String(path).split(/[\\/]/).pop();
    if (D && C.isVideoName(nm) && !/\.proj\.(mp4|mov)$/i.test(nm) && !preparingNow.has(path)) { prepararNaCasa(li, col, path, nm); return false; }
    toast(e.message); return false;
  }
}
async function prepararNaCasa(li, col, path, nm) {
  const L = state.layers[li];
  toast(nm + ': este formato não toca direto (ProRes e parecidos). Preparando em H.264 todo intra; entra nesta casa quando acabar');
  preparingNow.set(path, 0); render();
  try {
    const r = await D.media.prepare(path, 'h264'), arq = r.path.split(/[\\/]/).pop(), l2 = state.layers.indexOf(L);
    if (l2 < 0 || L.clips[col]) toast('Preparado: ' + arq + ' (a casa foi ocupada nesse meio-tempo; o arquivo está ao lado do original)');
    else { putClip(l2, col, await C.clipFromPath(r.path, undefined, D)); toast('Preparado: ' + arq + ' (' + (r.size / 1e6).toFixed(0) + ' MB)'); }
  } catch (e) { toast('Não consegui abrir nem preparar ' + nm + ': ' + e.message); }
  preparingNow.delete(path); render();
}
// preparar: converte o arquivo (H.264 todo intra ou DXV) e troca o clipe no lugar, mantendo os ajustes
const preparingNow = new Map();
if (D) D.media.onProgress(({ src, f }) => { preparingNow.set(src, f); if (panels) panels.render(); if (browser && browser.tab === 'files') browser.render(); });
async function prepareFile(path, fmt = 'h264') {
  if (!D || preparingNow.has(path)) return;
  preparingNow.set(path, 0); browser.render();
  try { const r = await D.media.prepare(path, fmt); toast('Preparado: ' + r.path.split(/[\\/]/).pop() + ' (' + (r.size / 1e6).toFixed(0) + ' MB)'); browser.listing = null; }
  catch (e) { toast('Não consegui preparar: ' + e.message); }
  preparingNow.delete(path); browser.render();
}
async function prepareClip(li, col, fmt) {
  const L = state.layers[li], c = L.clips[col]; if (!c || !c.path || !D) return;
  preparingNow.set(c.path, 0); panels.render();
  try {
    const r = await D.media.prepare(c.path, fmt);
    const n = await trocarPorPreparado(c, r.path);
    if (!n) toast('Preparado: ' + r.path.split(/[\\/]/).pop() + ' (o clipe saiu da grade enquanto preparava; o arquivo está na pasta do original)');
    else toast('Preparado: ' + n.name + ' (' + (r.size / 1e6).toFixed(0) + ' MB)');
  } catch (e) { toast('Não consegui preparar: ' + e.message); }
  preparingNow.delete(c.path); render();
}
// troca o clipe c pelo arquivo preparado (o "Preparar" do clipe e o OpenLuz Lízu), sem perder efeitos, posição nem mapeamento;
// o que estava no ar continua no ar. Devolve o clipe novo, ou null se c já não está na grade.
async function trocarPorPreparado(c, novoPath) {
  const n = await C.clipFromPath(novoPath, undefined, D);
  n.fx = c.fx; n.transform = c.transform; n.ap = c.ap; n.audio = c.audio; n.blend = c.blend; n.opacity = c.opacity; n.trig = c.trig; n.ignoreColumn = c.ignoreColumn; n.fit = c.fit; n.speed = c.speed; n.tr = { ...c.tr, out: Math.min(c.tr.out || n.dur, n.dur) }; n.name = c.name.replace(/\.[^.]+$/, '') + (/\.mov$/i.test(novoPath) ? '.proj.mov' : /\.alfa\.proj\.mp4$/i.test(novoPath) ? '.alfa.proj.mp4' : '.proj.mp4');
  // a conversão demora: nesse meio-tempo o clipe pode ter mudado de casa (ou saído da grade). O preparado entra onde o clipe ESTÁ agora,
  // não onde estava quando o pedido saiu (antes ele gravava por cima do que estivesse na casa antiga e deixava o clipe movido sem imagem).
  let Ld = null, linha = null, cd = -1;
  for (const X of state.layers) { for (const row of rowsOf(X)) { const k = row.indexOf(c); if (k >= 0) { Ld = X; linha = row; cd = k; break; } } if (Ld) break; }
  if (!Ld) { dropClip(n); return null; }
  const noAr = linha === Ld.clips && Ld.on === cd; if (noAr) { C.stopClip(c); Ld.on = -1; }
  dropClip(c); linha[cd] = n; if (noAr) { Ld.on = cd; C.startClip(n, state.speed); }
  return n;
}
// OpenLuz Lízu terminou um arquivo: todo clipe da grade (de todos os decks) que aponta para o original passa para o preparado
async function lizuConvertido(original, novo) {
  const igual = (a, b) => String(a || '').replace(/\//g, '\\').toLowerCase() === String(b || '').replace(/\//g, '\\').toLowerCase();
  const alvos = [];
  for (const X of state.layers) for (const row of rowsOf(X)) for (const c of row) if (c && igual(c.path, original) && !alvos.includes(c)) alvos.push(c);
  let n = 0; for (const c of alvos) { try { if (await trocarPorPreparado(c, novo)) n++; } catch (e) { logW('lizu', 'troca falhou: ' + e.message); } }
  if (n) { toast('OpenLuz Lízu: ' + n + (n > 1 ? ' clipes trocados' : ' clipe trocado') + ' por ' + novo.split(/[\\/]/).pop()); render(); }
  return n;
}
if (D && D.lizu) D.lizu.onConvertido(({ original, novo }) => { lizuConvertido(original, novo); });
// Atualização automática (13-06): o aviso fica num canto, sem janela por cima; só reinicia com clique
let updEstado = { fase: 'desligado' }, updSozinho = true, updDlg = null, updFechado = '';
const UPD_TXT = { procurando: () => 'Procurando versão nova…', 'em-dia': (e) => 'Você já tem a versão mais nova (' + e.versao + ').', baixando: (e) => 'Baixando o OpenLuz ' + e.versao + '… ' + (e.pct || 0) + ' %',
  pronto: (e) => 'OpenLuz ' + e.versao + ' pronto: instala quando você fechar o programa.', erro: (e) => e.msg, desligado: () => 'A atualização automática só funciona no OpenLuz instalado.', parado: () => 'Ainda não procurou.' };
const updTexto = (e) => (UPD_TXT[e.fase] || UPD_TXT.parado)(e);
function updAviso() {
  let a = $('updAviso');
  const mostra = updEstado.fase === 'pronto' && updFechado !== updEstado.versao;
  if (!mostra) { if (a) a.remove(); return; }
  if (!a) {
    a = el('div'); a.id = 'updAviso';
    const t = el('span'), b = el('button', 'primary', 'Reiniciar e atualizar'), x = el('button', 'x', '×');
    b.type = x.type = 'button'; b.title = 'Fecha o OpenLuz, instala a versão nova e abre de novo. Salve a composição antes.';
    x.title = 'Esconder: a versão nova se instala quando você fechar o programa';
    b.onclick = () => D.update.instalar(); x.onclick = () => { updFechado = updEstado.versao; updAviso(); };
    a.append(t, b, x); document.body.appendChild(a);
  }
  a.firstChild.textContent = updTexto(updEstado);
}
if (D && D.update) {
  D.update.onEstado((e) => { updEstado = e; updAviso(); if (updDlg) updDlg.redo(); });
  D.update.estado().then((e) => { updEstado = e; updAviso(); });
  if (D.prefs) D.prefs.get().then((p) => { updSozinho = p.atualizarSozinho !== false; });
}
function atualizacaoDialog() {
  if (D && D.update && updEstado.fase !== 'baixando' && updEstado.fase !== 'pronto') D.update.procurar().then((e) => { if (e) { updEstado = e; if (updDlg) updDlg.redo(); } });
  updDlg = openDialog({ title: 'Procurar atualização', width: 420, onClose: () => { updDlg = null; },
    build: (body) => {
      const p = el('p', 'dtext big upd', updTexto(updEstado)); body.appendChild(p);
      if (updEstado.fase === 'baixando') { const m = el('progress'); m.max = 100; m.value = updEstado.pct || 0; m.style.width = '100%'; body.appendChild(m); }
      if (updEstado.fase === 'pronto') { const b = el('button', 'primary wide', 'Reiniciar e atualizar'); b.type = 'button'; b.onclick = () => D.update.instalar(); body.appendChild(b); }
      body.appendChild(el('p', 'dtext', updSozinho ? 'Atualizar sozinho está ligado: o OpenLuz procura ao abrir e instala quando você fecha.' : 'Atualizar sozinho está desligado: procure por aqui quando quiser.'));
    },
    buttons: [{ label: 'Fechar', primary: true }] });
}
async function trocaAtualizarSozinho() {
  updSozinho = !updSozinho;
  if (D && D.prefs) { const p = await D.prefs.get(); p.atualizarSozinho = updSozinho; await D.prefs.set(p); }
  toast(updSozinho ? 'Atualizar sozinho: ligado' : 'Atualizar sozinho: desligado (procure pelo menu OpenLuz)');
}
function putSource(li, col, id) { const c = C.sourceClip(id); if (c) putClip(li, col, c); return c; }
// Texto Riso (09-06): um cartaz já no estilo da skill estilo-riso-halftone-brasil (Anton, azul e destaque vermelho com sombra verde)
// com o efeito Riso Brasil no clipe (papel amarelo, retícula, chapas desencontradas). Dois cliques abrem o editor de texto.
// texto com um estilo pronto (ESTILOS_CARTAZ: riso, lambe, neon…); o Riso Brasil leva também o efeito no clipe
async function putTextoEstilo(li, col, texto, estilo) {
  const p = ESTILOS_CARTAZ.find(e => e.id === estilo); if (!p) throw new Error('estilo desconhecido: ' + estilo);
  if (p.id === 'riso') return putTextoRiso(li, col, texto);
  const c = putText(li, col, null, 'cartaz'); let inst = []; try { inst = await listFonts(); } catch { }
  c.text.caixas = caixasDoEstilo(p, texto, inst); c.name = String(texto).split('\n')[0].slice(0, 40); C.renderText(c); render(); return c;
}
async function putTextoRiso(li, col, texto = 'DEZ ANOS DEPOIS\nFOI GOLPE') {
  const c = putText(li, col, null, 'cartaz'), p = ESTILOS_CARTAZ.find(e => e.id === 'riso');
  let inst = []; try { inst = await listFonts(); } catch { }
  c.text.fundo = 'none'; c.text.caixas = caixasDoEstilo(p, texto, inst); c.name = 'Texto Riso';
  const d = EFFECTS.find(e => e.id === 'risobrasil'); if (d) c.fx = [{ id: d.id, params: Object.fromEntries(d.params.map(q => [q.key, q.def])), bypass: false, anim: {}, panim: {} }];
  C.renderText(c); render(); return c;
}
function putText(li, col, text, animator = false) { const c = C.textClip(text, animator); putClip(li, col, c); return c; }
async function putCamera(li, col, cam) { try { putClip(li, col, await C.cameraClip(cam.id, cam.label)); } catch (e) { toast('Câmera: ' + e.message); } }
const dropClip = (c) => { engine.drop(c.id); if (c.player) { c.player.close(); c.player = null; } C.freeClip(c); };
// captura de tela/janela, ou página web (pergunta o endereço)
// endereço do YouTube → id do vídeo (watch?v=, youtu.be/, shorts/, live/, embed/)
const youtubeId = (s) => { const m = String(s).trim().match(/(?:v=|youtu\.be\/|shorts\/|live\/|embed\/)([\w-]{11})/) || String(s).trim().match(/^([\w-]{11})$/); return m ? m[1] : null; };
async function putCapture(li, col, cap) {
  if (cap.youtube && !cap.url) {
    const s = await askText('YouTube', 'Endereço do vídeo ou da live', 'https://www.youtube.com/watch?v='); if (!s) return;
    const id = youtubeId(s); if (!id) { toast('Não achei o id do vídeo nesse endereço'); return; }
    // o player embutido, sem controles, em loop; começa mudo porque o navegador escondido não deixa som (o áudio vem pela sua mesa, não daqui)
    const port = D && D.localPort ? await D.localPort() : 0; if (!port) { toast('Servidor local do OpenLuz não subiu'); return; }
    cap = { url: 'http://127.0.0.1:' + port + '/yt.html?v=' + id, w: 1920, h: 1080, youtube: id };   // yt.html embute o player num iframe, servida por http (o YouTube recusa embed solto ou sem referer http: erros 152 e 153)
  }
  if (cap.web && !cap.url) { const url = await askText('Página web', 'Endereço', 'https://'); if (!url || url === 'https://') return; cap = { url: /^https?:\/\//.test(url) ? url : 'https://' + url, w: 1920, h: 1080 }; }
  try { const c = await C.captureClip(cap); if (cap.youtube) c.name = 'YouTube ' + cap.youtube; putClip(li, col, c); } catch (e) { toast('Captura: ' + e.message); }
}
// celular como fonte: mostra o endereço, espera a oferta WebRTC do celular e põe o clipe na casa escolhida
let phoneWait = null;   // { li, col } da casa que espera um celular
async function putPhone(li, col) {
  if (!D || !D.phone) { toast('Só na versão de computador'); return; }
  const info = await D.phone.info();
  if (!info.port || !info.urls.length) { toast('O servidor do celular não subiu (sem rede local?)'); return; }
  phoneWait = { li, col };
  const d = openDialog({ title: 'Celular como câmera', buttons: [{ label: 'Fechar', primary: true }], build: (body) => {
    body.append(el('p', 'dtext', 'No celular, na mesma rede Wi-Fi, abra este endereço e toque em "Enviar câmera":'));
    for (const u of info.urls) body.appendChild(el('p', 'dtext big', u));
    body.append(el('p', 'dtext', 'O navegador vai avisar que o certificado é do próprio OpenLuz: aceite (Avançado → continuar). A imagem entra na casa escolhida assim que o celular ligar.'));
    body.append(el('p', 'dtext', 'O endereço vale por ' + (info.minutos || 10) + ' minutos, para um celular, e só enquanto esta janela estiver aberta.'));
  } });
  phoneDlg = d;
  // fechou a janela sem celular: ninguém mais é esperado e o endereço deixa de valer
  const ob = new MutationObserver(() => { if (!document.body.contains(d.body)) { ob.disconnect(); if (phoneDlg === d) { phoneDlg = null; phoneWait = null; if (D.phone.fechar) D.phone.fechar().catch(() => { }); } } });
  ob.observe(document.body, { childList: true });
}
let phoneDlg = null;
if (D && D.phone) D.phone.onOffer(async (o) => {
  // sem ninguém esperando (o diálogo "Celular como câmera" fechado), a oferta é recusada: antes ela entrava na casa selecionada e trocava o clipe que estivesse lá
  if (!phoneWait) { try { await D.phone.answer(o.id, null, 'O OpenLuz não está esperando um celular. Peça o endereço de novo em Fontes › Celular (câmera).'); } catch { } return; }
  const alvo = phoneWait; let r = null;
  try {
    r = await C.phoneAnswer(o);
    await D.phone.answer(o.id, r.sdp);
    const c = await r.clip();
    phoneWait = null; const dl = phoneDlg; phoneDlg = null; if (dl) dl.close();
    putClip(alvo.li, alvo.col, c); toast('Celular ligado: ' + c.name);
  } catch (e) { try { if (r && r.pc) r.pc.close(); } catch { } try { await D.phone.answer(o.id, null, e.message); } catch { } toast('Celular: ' + e.message); }
});
function putLaserClip(li, col, frame) { putClip(li, col, C.laserClip(frame, laser.thumbSvg(frame))); }
// soltar qualquer coisa numa casa
function dropInto(li, col, d, files, ctrl) {
  if (files && files.length) return putFiles(li, col, files);
  if (!d) return;
  if (d.path) return putPath(li, col, d.path, d.name);
  if (d.banco) return putBanco(li, col, d.banco);
  if (d.source) return putSource(li, col, d.source);
  if (d.iagen) return putIaGen(li, col);
  if (d.text === 'riso') return putTextoRiso(li, col);
  if (d.text === 'cartaz') return putText(li, col, null, 'cartaz');
  if (d.text === 'ia') { const c = C.textClip(null, false); c.text.iaFonte = true; putClip(li, col, c); return c; }   // Text Block com o ✦ Montar com IA
  if (d.text) return putText(li, col, null, d.text === 'animator');
  if (d.lasermirror) return putClip(li, col, C.laserMirrorClip());
  if (d.camera) return putCamera(li, col, d.camera);
  if (d.capture) return putCapture(li, col, d.capture);
  if (d.phone) return putPhone(li, col);
  if (d.laser) return putLaserClip(li, col, d.laser);
  if (d.effect) { if (pesado(d.effect)) { fora(effectById(d.effect).name); return; } const c = state.layers[li].clips[col]; if (c) { c.fx.push(mkFx(d.effect)); render(); } return; }
  if (d.afx) { const c = state.layers[li].clips[col]; if (c && c.kind === 'video') { c.afx.push(mkAudioFx(d.afx)); C.rebuildAudioFx(c); render(); } else toast('Efeito de áudio só entra em clipe de vídeo'); return; }
  if (d.l != null) return moveClip(d.l, d.c, li, col, ctrl);
}
// 19-02 Democracia: item do banco na grade. Já no PC → entra na hora; senão baixa com a barrinha magenta por cima da casa
// (presa à casa pela posição, porque a grade se redesenha durante o download) e entra na mesma casa no fim.
const bancoBarras = new Map();   // nome → [{ li, col, bar }]
function bancoPosiciona() {
  for (const lst of bancoBarras.values()) for (const b of lst) {
    const c = document.querySelector(`#grid .cell[data-layer="${b.li}"][data-col="${b.col}"]`);
    if (!c) { b.bar.style.display = 'none'; continue; }
    const r = c.getBoundingClientRect(); Object.assign(b.bar.style, { display: '', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  }
}
if (D && D.banco) D.banco.onProgresso(({ nome, f }) => { const lst = bancoBarras.get(nome); if (!lst) return; for (const b of lst) b.bar.firstChild.firstChild.style.width = Math.round(f * 100) + '%'; bancoPosiciona(); });
async function putBanco(li, col, it) {
  if (it.local) return putPath(li, col, it.local, it.nome);
  if (!D || !D.banco) return;
  const bar = el('div', 'bancoBarra'); const bx = el('div', 'bx'); bx.appendChild(el('i')); bar.append(bx, el('span', '', 'baixando ' + it.nome));
  bar.dataset.nome = it.nome; document.body.appendChild(bar);
  const reg = { li, col, bar }; if (!bancoBarras.has(it.nome)) bancoBarras.set(it.nome, []); bancoBarras.get(it.nome).push(reg); bancoPosiciona();
  const tick = setInterval(bancoPosiciona, 250);
  try {
    const caminho = await D.banco.baixar({ nome: it.nome, url: it.url, tam: it.tam });
    it.local = caminho; if (browser) browser.bancoBaixou(it.nome, caminho);
    return await putPath(li, col, caminho, it.nome);
  } catch (e) { toast('Não consegui baixar ' + it.nome + ': ' + (e && e.message ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : e)); }
  finally { clearInterval(tick); bar.remove(); const lst = bancoBarras.get(it.nome) || []; lst.splice(lst.indexOf(reg), 1); if (!lst.length) bancoBarras.delete(it.nome); }
}
// clicar num item do banco e depois numa casa põe o item nela (como na maquete); o clique na casa não dispara o clipe
(function () {
  let engole = false;
  addEventListener('pointerdown', (e) => {
    const it = browser && browser.bancoItemSel && browser.bancoItemSel(); if (!it || e.button !== 0) return;
    const c = e.target.closest && e.target.closest('#grid .cell'); if (!c) return;
    e.preventDefault(); e.stopImmediatePropagation(); engole = true;
    browser.bancoSel = null; browser.render();
    putBanco(+c.dataset.layer, +c.dataset.col, it);
  }, true);
  for (const tipo of ['pointerup', 'click', 'mousedown', 'mouseup']) addEventListener(tipo, (e) => { if (!engole) return; e.preventDefault(); e.stopImmediatePropagation(); if (tipo === 'click') engole = false; else if (tipo === 'pointerup') setTimeout(() => { engole = false; }, 60); }, true);
})();
// o quadro do laser segue a grade: o clipe de laser no ar (o mais de cima) é o que vai para o LaserCube
function syncLaser() {
  const on = state.layers.find(L => { const c = liveClip(L); return c && c.kind === 'laser' && !L.bypass; });
  const frame = on ? laser.byId(liveClip(on).laserId) : null;
  if (frame) { if (laser.active !== frame) laser.setActive(frame); laser.activeFromGrid = true; }
  else if (laser.activeFromGrid) { laser.activeFromGrid = false; laser.setActive(null); }
}
// troca de clipe na camada: com duração, o antigo sai pelo modo de transição da camada (ou um ao acaso)
function swapClip(L, col) {
  const old = liveClip(L), clip = L.clips[col]; L.ghost = null;
  if (L.prev && L.prev.clip !== clip) C.stopClip(L.prev.clip);
  const own = clip.trans && clip.trans.own ? clip.trans : null, tDur = own ? (own.dur || 0) : L.transition, tMode = own ? own.mode : L.transMode;   // o clipe que entra pode ter transição própria
  if (old && tDur > 0 && old.kind !== 'laser' && clip.kind !== 'laser') {
    const mode = tMode === 'random' ? randomMixer() : (tMode || 'alpha');
    L.prev = { clip: old, t0: engine.time, dur: tDur, mode, opt: { ...(L.transOpt || MIXER_OPT()) }, seed: Math.random() * 100 };
  } else { C.stopClip(old); L.prev = null; }
  L.on = col; C.startClip(clip, layerSpeed(L), awayStart(clip, old));
}
// "ao voltar" do Resolume: Restart começa da entrada; Continue retoma de onde o clipe parou;
// Relative começa na mesma fração da faixa em que estava o clipe que sai da camada
function awayStart(clip, old) {
  const t = clip.tr; if (clip.kind !== 'video' || !t) return null;
  if (t.away === 'continue') return t.last ?? null;
  if (t.away === 'relative' && old && old.kind === 'video') {
    const ot = old.tr, ov = C.mediaOf(old); if (!ov || !old.dur) return null;
    const oi = ot.in || 0, oo = ot.out || old.dur, f = (ov.currentTime - oi) / Math.max(0.001, oo - oi);
    return t.in + Math.max(0, Math.min(1, f)) * ((t.out || clip.dur) - t.in);
  }
  return null;
}
const clearAfterOnce = [];   // camadas cujo clipe "uma vez e limpa" acabou neste quadro
const pending = [];   // disparos esperando o Beat Snap: { li, col, L } ou { col, onlyGroup }, com a batida `at`
// a fila guarda a camada em si (L): se ela mudar de lugar o índice acompanha, se sumir (removida, desfazer, outra composição) o disparo sai da fila
function prunePending() { for (let i = pending.length - 1; i >= 0; i--) { const q = pending[i]; if (q.li == null) continue; q.li = state.layers.indexOf(q.L); if (q.li < 0 || q.col >= COLS) pending.splice(i, 1); } }
const snapOf = (col) => state.colSnap[col] ?? state.bpm.snap;
function queueTrigger(q, snap) {
  const B = state.bpm; q.at = Math.ceil(B.beat / snap - 1e-6) * snap; if (q.at <= B.beat) q.at += snap;
  const i = pending.findIndex(x => x.li === q.li && x.col === q.col && x.onlyGroup === q.onlyGroup);
  if (i >= 0 && pending[i].at === q.at) return;   // o mesmo disparo já espera a mesma batida (o Autopilot pede de novo a cada quadro): nada a refazer
  if (i >= 0) pending.splice(i, 1);
  pending.push(q); render();
}
function trigger(li, col, now, quiet) {   // quiet: disparo que não é da pessoa (Autopilot): a seleção e o painel Clipe ficam onde estão
  const L = state.layers[li]; if (!L) return;   // camada que não existe mais (fila, teclado, APC40): nada a disparar
  const clip = L.clips[col];
  if (!quiet) { state.selLayer = li; state.sel = { l: li, c: col }; }
  if (!clip) return eject(li);                 // casa vazia: a camada fica preta
  const snap = snapOf(col);
  if (snap > 0 && !now && L.on !== col) return queueTrigger({ li, col, L, quiet }, snap);
  if (L.on !== col) swapClip(L, col);
  else if (clip.kind === 'video') C.startClip(clip, layerSpeed(L));   // já no ar: clicar de novo recomeça do começo (regra de 2026-10-14)
  L.bypass = false;                            // disparar põe a camada no ar
  recorder.onTrigger();
  render();
}
function eject(li) { const L = state.layers[li]; C.stopClip(liveClip(L)); L.ghost = null; if (L.prev) C.stopClip(L.prev.clip); L.on = -1; L.prev = null; render(); }
function triggerColumn(col, onlyGroup, now) {   // onlyGroup: id do grupo, para o disparo de coluna do grupo
  const snap = snapOf(col);
  if (snap > 0 && !now) return queueTrigger({ col, onlyGroup: onlyGroup ?? null }, snap);
  if (onlyGroup == null) state.colOn = col;
  state.layers.forEach((L, li) => {
    if (onlyGroup != null && L.group !== onlyGroup) return;
    if (L.ignoreColumn || (onlyGroup == null && (groupOf(L) || {}).ignoreColumn) || (L.clips[col] && L.clips[col].ignoreColumn)) return;   // a camada, o grupo ou a casa ignora o disparo de coluna
    if (L.clips[col]) { if (L.on !== col) swapClip(L, col); L.bypass = false; }
    else { C.stopClip(liveClip(L)); L.ghost = null; if (L.prev) C.stopClip(L.prev.clip); L.on = -1; L.prev = null; }
  });
  recorder.onTrigger();
  render();
}
function clearCell(li, col) {
  const L = state.layers[li], c = L.clips[col];
  if (!c) return;
  if (lockedLayer(li)) { toast('Grupo travado: destrave no menu Grupo'); return; }
  if (L.on === col) { C.stopClip(c); L.on = -1; }
  dropClip(c); L.clips[col] = null;
  if (state.sel && state.sel.l === li && state.sel.c === col) state.sel = null;
  render();
}
function moveClip(fl, fc, tl, tc, copy) {
  if (fl === tl && fc === tc) return;
  if (lockedLayer(fl) || lockedLayer(tl)) { toast('Grupo travado: destrave no menu Grupo'); return; }
  const A = state.layers[fl], B = state.layers[tl], src = A.clips[fc], dst = B.clips[tc];
  if (!src) return;
  if (copy) {
    if (dst) { if (B.on === tc) { C.stopClip(dst); B.on = -1; } dropClip(dst); }
    B.clips[tc] = C.cloneClip(src);
  } else {
    const aOn = A.on === fc, bOn = B.on === tc;
    B.clips[tc] = src; A.clips[fc] = dst || null;
    if (A === B) { if (aOn) A.on = tc; else if (bOn) A.on = dst ? fc : -1; }
    else {                                     // o que estava no ar numa camada não toca na outra
      if (aOn) { C.stopClip(src); A.on = -1; }
      if (bOn) { C.stopClip(dst); B.on = -1; }
    }
  }
  state.sel = { l: tl, c: tc };
  render();
}
// ---------- menus: camadas, colunas, área de transferência ----------
function insertLayer(at, name) {
  if (!podeCamada()) return null;
  const n = mkLayer(name || state.layers.length + 1);
  // inserida entre duas camadas do mesmo grupo, a nova entra no grupo
  const below = state.layers[at], above = state.layers[at - 1];
  if (below && above && below.group != null && below.group === above.group) n.group = below.group;
  state.layers.splice(at, 0, n); if (state.sel && state.sel.l >= at) state.sel.l++; state.selLayer = at; render(); return n;
}
function podeCamada() { if (!ALGODAO || state.layers.length < ALGO_CAMADAS) return true; toast('O Algodão-doce vai até ' + ALGO_CAMADAS + ' camadas. Para mais: OpenLuz › Reabrir no modo normal.', 4500); return false; }
function cloneLayer(L, name) {
  const n = mkLayer(name || L.name + ' cópia');
  n.opacity = L.opacity; n.blend = L.blend; n.autopilot = { ...L.autopilot }; n.fx = L.fx.map(f => cloneFx(f)); n.transform = { ...L.transform }; n.transition = L.transition; n.transMode = L.transMode; n.transOpt = { ...(L.transOpt || MIXER_OPT()) }; n.blendOpt = { ...(L.blendOpt || MIXER_OPT()) }; n.ignoreColumn = L.ignoreColumn; n.group = L.group; n.bus = L.bus;
  n.clips = L.clips.map(c => c ? C.cloneClip(c) : null);
  return n;
}
function duplicateLayer(li) {
  if (!podeCamada()) return;
  const n = cloneLayer(state.layers[li]);
  state.layers.splice(li, 0, n); if (state.sel && state.sel.l >= li) state.sel.l++; state.selLayer = li; render();
}
function clearLayer(li) { state.layers[li].clips.forEach((c, i) => { if (c) clearCell(li, i); }); }
function setCols(n) {
  n = Math.max(1, Math.min(64, n | 0));
  for (const L of state.layers) for (const row of rowsOf(L)) { const cur = row === L.clips; while (row.length < n) row.push(null); while (row.length > n) { const c = row.pop(); if (c) { if (cur && L.on === row.length) { C.stopClip(c); L.on = -1; } dropClip(c); } } if (cur && L.on >= n) L.on = -1; }
  COLS = n; if (state.sel && state.sel.c >= n) state.sel = null; render();
}
const shiftNames = (fn) => { const o = {}; for (const k in state.colNames) { const i = fn(+k); if (i >= 0) o[i] = state.colNames[k]; } state.colNames = o; };
function insertColumn(at) {
  for (const L of state.layers) { for (const row of rowsOf(L)) row.splice(at, 0, null); if (L.on >= at) L.on++; }
  shiftNames(i => i >= at ? i + 1 : i); COLS++; if (state.sel && state.sel.c >= at) state.sel.c++; render();
}
function removeColumn(at) {
  if (COLS <= 1 || at < 0 || at >= COLS) return;   // coluna que já não existe (o mesmo comando duas vezes): sem isso a conta de colunas caía e os clipes da última ficavam sem casa
  for (const L of state.layers) { for (const row of rowsOf(L)) { const c = row[at]; if (c) { if (row === L.clips && L.on === at) { C.stopClip(c); L.on = -1; } dropClip(c); } row.splice(at, 1); } if (L.on > at) L.on--; }
  shiftNames(i => i === at ? -1 : i > at ? i - 1 : i); COLS--;
  if (state.sel) { if (state.sel.c === at) state.sel = null; else if (state.sel.c > at) state.sel.c--; }
  render();
}
function clearColumn(at) { state.layers.forEach((L, li) => clearCell(li, at)); }
function duplicateColumn(at) { insertColumn(at + 1); for (const L of state.layers) if (L.clips[at]) L.clips[at + 1] = C.cloneClip(L.clips[at]); if (state.colNames[at]) state.colNames[at + 1] = state.colNames[at] + ' cópia'; render(); }
// ---------- decks ----------
// trocar de deck: a grade passa a mostrar os clipes do outro deck; o que está no ar continua
// tocando (ghost) até a camada disparar outro clipe ou sair do ar, como no Resolume
function switchDeck(i) {
  if (!state.decks[i] || i === state.deck) return;
  const cur = state.decks[state.deck];
  for (const L of state.layers) {
    cur.cells[L.id] = L.clips;
    if (L.on >= 0 && L.clips[L.on]) L.ghost = L.clips[L.on];
    L.on = -1;
    const row = state.decks[i].cells[L.id] || (state.decks[i].cells[L.id] = Array(COLS).fill(null));
    while (row.length < COLS) row.push(null);
    L.clips = row;
    if (L.ghost) { const k = row.indexOf(L.ghost); if (k >= 0) { L.on = k; L.ghost = null; } }   // o clipe que seguiu tocando é deste deck: a casa dele volta a marcar "no ar"
  }
  cur.sel = state.sel; cur.selLayer = state.selLayer;   // cada deck lembra o clipe selecionado
  const back = state.decks[i], bs = back.sel;
  state.deck = i; state.sel = bs && state.layers[bs.l] && state.layers[bs.l].clips[bs.c] ? bs : null; if (back.selLayer != null && state.layers[back.selLayer]) state.selLayer = back.selLayer; render();
}
function addDeck(at, name) { const d = mkDeck(name); at = Math.max(0, Math.min(state.decks.length, at)); state.decks.splice(at, 0, d); if (at <= state.deck) state.deck++; switchDeck(at); render(); return d; }
function duplicateDeck(i) {
  const s = state.decks[i], d = mkDeck(s.name + ' cópia'); d.color = s.color;
  for (const L of state.layers) { const row = i === state.deck ? L.clips : s.cells[L.id]; if (row) d.cells[L.id] = row.map(c => c ? C.cloneClip(c) : null); }
  state.decks.splice(i + 1, 0, d); if (i + 1 <= state.deck) state.deck++; switchDeck(i + 1); render();
}
function removeDeck(i) {
  if (state.decks.length <= 1 || !state.decks[i]) return;
  const d = state.decks[i];
  if (i === state.deck) switchDeck(i === 0 ? 1 : 0);
  for (const L of state.layers) { const row = d.cells[L.id]; if (row) for (const c of row) if (c) { if (L.ghost === c) { C.stopClip(c); L.ghost = null; } if (L.prev && L.prev.clip === c) { C.stopClip(c); L.prev = null; } dropClip(c); } }
  const idx = state.decks.indexOf(d); state.decks.splice(idx, 1); if (state.deck > idx) state.deck--; render();
}
function clearDeck(i) {
  if (i === state.deck) { state.layers.forEach((L, li) => clearLayer(li)); return; }
  const d = state.decks[i]; for (const L of state.layers) { const row = d.cells[L.id]; if (row) row.forEach((c, k) => { if (c) { dropClip(c); row[k] = null; } }); } render();
}
function renderDecks() {
  const box = $('decks'); box.textContent = '';
  state.decks.forEach((d, i) => {
    if (d.closed) return;
    const b = el('button', i === state.deck ? 'on' : '', d.name); b.type = 'button'; b.title = 'Deck ' + d.name + ': clique para trocar, duplo clique para renomear';
    if (d.color) b.style.setProperty('--gc', d.color);
    b.onclick = () => switchDeck(i);
    b.ondblclick = async () => { const n = await askText('Renomear deck', 'Nome', d.name); if (n) { d.name = n; render(); } };
    box.appendChild(b);
  });
  const add = el('button', 'add', '+'); add.type = 'button'; add.title = 'Deck novo'; add.onclick = () => addDeck(state.decks.length); box.appendChild(add);
  // crossfader
  const x = $('xfade'), X = state.xfade; x.textContent = '';
  const bA = el('button', X.pos <= 0 ? 'act' : '', 'A'); bA.type = 'button'; bA.title = 'Ir para o bus A (corta ou esmaece, conforme o painel Composição)'; bA.onclick = () => fadeTo('A');
  const bB = el('button', X.pos >= 1 ? 'act' : '', 'B'); bB.type = 'button'; bB.title = 'Ir para o bus B'; bB.onclick = () => fadeTo('B');
  const r = el('input'); r.type = 'range'; r.min = 0; r.max = 1000; r.value = Math.round(X.pos * 1000); r.title = 'Crossfader: esquerda mostra o bus A, direita o bus B';
  r.oninput = () => { X.pos = r.value / 1000; X.target = null; if (panels.tab === 'comp') panels.render(); };
  const nA = state.layers.filter(L => L.bus === 'A').length + state.groups.filter(g => g.bus === 'A').length, nB = state.layers.filter(L => L.bus === 'B').length + state.groups.filter(g => g.bus === 'B').length;
  // crossfader curto embaixo das camadas, como no Resolume; quantas camadas e grupos há em cada lado fica na dica
  x.title = 'Crossfader: ' + (nA ? nA + ' no lado A' : 'lado A vazio') + ', ' + (nB ? nB + ' no lado B' : 'lado B vazio') + '. Esquerda mostra o A, direita o B.';
  x.append(bA, r, bB);
}
// ---------- relógio de BPM ----------
let lastBeatIdx = -1;
function tickBeat() {
  const B = state.bpm, idx = Math.floor(B.beat), bar = $('bpmBar');
  if (idx !== lastBeatIdx) {
    lastBeatIdx = idx;
    const inBar = ((idx % 4) + 4) % 4, bl = bar.querySelector('.bl');
    if (bl) { bl.querySelectorAll('i').forEach((e, i) => e.classList.toggle('on', i === inBar)); bl.classList.toggle('bar', inBar === 0 && Math.floor(idx / 4) % 4 === 0); }
    if (B.metronome && B.running) click(inBar === 0);
  }
  if (pending.length) {
    prunePending();
    const left = [];
    for (const q of pending) { if (B.beat >= q.at) { if (q.li != null) trigger(q.li, q.col, true, q.quiet); else triggerColumn(q.col, q.onlyGroup, true); } else left.push(q); }
    pending.length = 0; pending.push(...left);
  }
}
function buildBpmBar() {
  const bar = $('bpmBar'), B = state.bpm; bar.textContent = '';
  const btn = (txt, title, fn, cls) => { const b = el('button', cls || '', txt); b.type = 'button'; b.title = title; if (fn) b.onclick = fn; return b; };
  bar.append(btn('▶', 'Tocar todos os clipes no ar', () => playAll(1)), btn('‖', 'Pausar todos os clipes no ar', () => playAll(0)), btn('■', 'Parar: tirar tudo do ar', stopAll), el('span', 'xl', '·'));
  bar.append(el('span', 'xl', 'BPM'));
  const v = el('input', 'bv'); v.type = 'text'; v.title = 'Batidas por minuto: clique e digite (20 a 500)';
  v.onchange = () => { setBpm(B, parseFloat(v.value.replace(',', '.'))); syncBpm(); }; v.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') v.blur(); }; bar.appendChild(v);
  bar.append(btn('−', 'BPM −1', () => { setBpm(B, B.bpm - 1); syncBpm(); }), btn('+', 'BPM +1', () => { setBpm(B, B.bpm + 1); syncBpm(); }));
  const nudge = (sign, txt, title) => { const b = btn(txt, title); b.onpointerdown = (e) => { e.preventDefault(); B.nudge = sign * B.nudgePct; b.classList.add('act'); const up = () => { B.nudge = 0; b.classList.remove('act'); removeEventListener('pointerup', up); }; addEventListener('pointerup', up); }; return b; };
  bar.append(nudge(-1, '◁|', 'Nudge: enquanto segura, o BPM cai um pouco (o percentual fica nas Preferências)'), nudge(1, '|▷', 'Nudge: enquanto segura, o BPM sobe um pouco'));
  bar.append(btn('/2', 'Metade do BPM', () => { setBpm(B, B.bpm / 2); syncBpm(); }), btn('×2', 'Dobro do BPM', () => { setBpm(B, B.bpm * 2); syncBpm(); }));
  bar.append(btn('TAP', 'Bata no ritmo da música: 2 cliques no mínimo, 4 ou mais acertam melhor', () => { tap(B, performance.now() / 1000); syncBpm(); }), btn('RESYNC', 'Recomeça o compasso agora: este instante vira a batida 1', () => { resync(B); lastBeatIdx = -1; }));
  bar.append(btn('‖', 'Pausar o relógio de BPM (os clipes em BPM Sync param junto)', () => { B.running = !B.running; syncBpm(); }, 'pause'), btn('♩', 'Metrônomo: um clique por batida, mais agudo na primeira do compasso', () => { B.metronome = !B.metronome; syncBpm(); }, 'metro'));
  const bl = el('span', 'bl'); for (let i = 0; i < 4; i++) bl.appendChild(el('i')); bl.title = '4 batidas por compasso; a borda amarela marca cada 4 compassos'; bar.appendChild(bl);
  bar.append(el('span', 'xl', 'Beat Snap'));
  const s = el('select', 'snap'); s.title = 'Beat Snap: o disparo espera a próxima batida (ou compasso). Por coluna, no menu Coluna.';
  for (const [val, tx] of SNAPS) { const o = el('option', '', tx); o.value = String(val); s.appendChild(o); }
  s.onchange = () => { B.snap = +s.value; s.blur(); }; bar.appendChild(s);
  syncBpm();
}
function syncBpm() {
  const bar = $('bpmBar'), B = state.bpm; if (!bar.querySelector('.bv')) return;
  bar.querySelector('.bv').value = String(Math.round(B.bpm * 10) / 10).replace('.', ',');
  bar.querySelector('.pause').classList.toggle('act', !B.running); bar.querySelector('.metro').classList.toggle('act', !!B.metronome);
  bar.querySelector('.snap').value = String(B.snap);
}
// "ir para A/B": corta ou esmaece no tempo do painel Composição
function fadeTo(bus) { const X = state.xfade, to = bus === 'A' ? 0 : 1; if (X.behaviour === 'fade' && X.secs > 0) { X.target = to; X.from = X.pos; X.t0 = performance.now() / 1000; } else { X.pos = to; X.target = null; } renderDecks(); if (panels.tab === 'comp') panels.render(); }
// barrinha da transição (12-23, maquete aprovada: opção C): no pé da miniatura do clipe que entra, e a casa do que sai
// fica de contorno apagado até acabar. O laço de quadros põe e tira, sem refazer a grade (se ela for refeita, volta no quadro seguinte).
function tickTransBars(now) {
  const g = $('grid'), vivas = new Set(), casa = (li, c) => g.querySelector('.cell[data-layer="' + li + '"][data-col="' + c + '"]');
  state.layers.forEach((L, li) => {
    const tr = L.prev, k = tr && tr.dur > 0 ? Math.min(1, (now - tr.t0) / tr.dur) : 1;
    if (k >= 1 || L.on < 0) return;
    const th = casa(li, L.on)?.querySelector('.th');
    if (th) {
      let p = th.querySelector('.ptrans'); if (!p) { p = el('div', 'ptrans'); p.append(el('b')); th.append(p); }
      p.firstChild.style.width = (k * 100).toFixed(1) + '%'; vivas.add(p);
    }
    const de = L.clips.indexOf(tr.clip), sai = de >= 0 && de !== L.on ? casa(li, de) : null;
    if (sai) { sai.classList.add('saindo'); vivas.add(sai); }
  });
  for (const e of g.querySelectorAll('.ptrans, .cell.saindo')) if (!vivas.has(e)) { if (e.classList.contains('ptrans')) e.remove(); else e.classList.remove('saindo'); }
}
function tickXfade(now) { const X = state.xfade; if (X.target == null) return; const k = Math.min(1, (now - X.t0) / Math.max(0.01, X.secs)); X.pos = X.from + (X.target - X.from) * k; if (k >= 1) { X.target = null; renderDecks(); } else { const r = $('xfade').querySelector('input'); if (r) r.value = Math.round(X.pos * 1000); } }

// ---------- grupos ----------
// um grupo são camadas vizinhas que entram na composição como uma só (opacidade, mistura, efeitos)
function pruneGroups() {
  const keep = state.groups.filter(g => state.layers.some(L => L.group === g.id));
  state.groups.length = 0; state.groups.push(...keep);
  if (state.selGroup != null && !keep.some(g => g.id === state.selGroup)) { state.selGroup = null; if (panels.tab === 'group') panels.tab = 'layer'; }
}
function newGroup(li, name) {
  const L = state.layers[li]; if (!L || L.group != null) { toast('A camada já está num grupo'); return null; }
  const g = mkGroup(name); state.groups.push(g); L.group = g.id; state.selGroup = g.id; state.selLayer = li; panels.tab = 'group'; render(); return g;
}
// põe a camada no grupo (logo acima dos membros, para o grupo continuar vizinho) ou tira dela
function setLayerGroup(li, gid) {
  const L = state.layers[li]; if (!L) return; const sel = state.sel && state.layers[state.sel.l];
  if (gid == null) { L.group = null; pruneGroups(); render(); return; }
  const g = state.groups.find(x => x.id === gid); if (!g) return;
  const idx = groupLayers(g);
  if (idx.length && (li === idx[0] - 1 || li === idx[idx.length - 1] + 1)) { L.group = gid; pruneGroups(); render(); return; }   // já é vizinha: fica onde está
  state.layers.splice(li, 1); const top = state.layers.findIndex(x => x.group === gid); state.layers.splice(top < 0 ? li : top, 0, L); L.group = gid;
  state.selLayer = state.layers.indexOf(L); if (sel) state.sel.l = state.layers.indexOf(sel); pruneGroups(); render();
}
function addLayerToGroup(g) { if (!podeCamada()) return; const top = Math.max(0, state.layers.findIndex(x => x.group === g.id)); const L = mkLayer(state.layers.length + 1); L.group = g.id; state.layers.splice(top, 0, L); if (state.sel && state.sel.l >= top) state.sel.l++; state.selLayer = top; render(); }
function removeGroup(g, withLayers) {
  if (withLayers) for (const i of groupLayers(g).reverse()) if (state.layers.length > 1) removeLayer(i);
  for (const L of state.layers) if (L.group === g.id) L.group = null;
  pruneGroups(); render();
}
function duplicateGroup(g) {
  if (ALGODAO && state.layers.length + groupLayers(g).length > ALGO_CAMADAS) { toast('O Algodão-doce vai até ' + ALGO_CAMADAS + ' camadas. Para mais: OpenLuz › Reabrir no modo normal.', 4500); return; }
  const idx = groupLayers(g); if (!idx.length) return;
  const n = mkGroup(g.name + ' cópia'); Object.assign(n, { color: g.color, opacity: g.opacity, blend: g.blend, blendOpt: { ...g.blendOpt }, fx: fxCopy(g.fx), transform: { ...g.transform }, ignoreColumn: g.ignoreColumn, firstCol: g.firstCol, lock: g.lock, speed: g.speed, bus: g.bus });
  state.groups.push(n);
  const copies = idx.map(i => { const c = cloneLayer(state.layers[i]); c.group = n.id; return c; });
  state.layers.splice(idx[0], 0, ...copies); if (state.sel && state.sel.l >= idx[0]) state.sel.l += copies.length; state.selGroup = n.id; state.selLayer = idx[0]; render();
}
function ejectGroup(g) { for (const i of groupLayers(g)) eject(i); }
function clearGroupClips(g) { for (const i of groupLayers(g)) clearLayer(i); }
const selectedGroup = () => (state.selGroup != null && state.groups.find(g => g.id === state.selGroup)) || groupOf(state.layers[state.selLayer]) || null;
// a linha do grupo na grade: recolher, X, B, S, nome, fader e os disparos de coluna só do grupo
function renderGroupRow(grid, g, first) {
  const gh = el('div', 'grp' + (panels.tab === 'group' && state.selGroup === g.id ? ' sel' : '') + (g.bypass ? ' off' : ''));
  gh.style.setProperty('--gc', g.color || '#8b8d95'); gh.dataset.group = g.id;
  const bb = el('div', 'b');
  const mk = (txt, cls, title, fn) => { const b = el('button', cls, txt); b.type = 'button'; b.title = title; b.onclick = (e) => { e.stopPropagation(); fn(); }; return b; };
  bb.append(
    mk(g.folded ? '▸' : '▾', '', g.folded ? 'Mostrar as camadas do grupo' : 'Recolher o grupo', () => { g.folded = !g.folded; render(); }),
    mk('X', '', 'Tirar o grupo inteiro do ar', () => ejectGroup(g)),
    mk('B', g.bypass ? 'act' : '', 'Desligar ou ligar o grupo inteiro', () => { g.bypass = !g.bypass; render(); }),
    mk('S', g.solo ? 'act' : '', 'Solo: só este grupo aparece', () => { g.solo = !g.solo; render(); }));
  const op = el('input'); op.type = 'range'; op.min = 0; op.max = 100; op.value = Math.round(g.opacity * 100); op.title = 'Opacidade do grupo';
  op.onclick = (e) => e.stopPropagation(); op.oninput = () => { g.opacity = op.value / 100; if (panels.tab === 'group' && state.selGroup === g.id) panels.render(); };
  gh.append(bb, el('div', 'nm', g.name + (g.folded ? ' · ' + groupLayers(g).length + ' camadas' : '')), op);
  gh.onclick = () => { state.selGroup = g.id; state.selLayer = first; panels.tab = 'group'; render(); };
  grid.appendChild(gh);
  const idx = groupLayers(g);
  for (let c = 0; c < COLS; c++) {
    const b = el('button', 'gcol', '▶'); b.type = 'button'; b.title = 'Dispara a coluna só nas camadas deste grupo';
    const tem = idx.filter(i => state.layers[i].clips[c]);
    if (tem.length && tem.every(i => state.layers[i].on === c)) b.classList.add('on');
    b.onclick = () => triggerColumn(c, g.id);
    grid.appendChild(b);
  }
  grid.appendChild(el('div', 'sceneBtn gap'));   // preenche a nona coluna (cena)
}
const COLORS = [['', 'Nenhuma'], ['#ff3b30', 'Vermelho'], ['#ff9500', 'Laranja'], ['#ffd60a', 'Amarelo'], ['#39ff14', 'Verde'], ['#6ec1ff', 'Azul'], ['#bf5af2', 'Roxo'], ['#ff2d90', 'Rosa']];

let clipboard = null, fxClipboard = null;
const fxCopy = (list) => list.map(f => cloneFx(f));
function copyClip(cut) { const s = selectedCell(); if (!s) { toast('Selecione um clipe'); return; } clipboard = C.cloneClip(s.clip); if (cut) clearCell(state.layers.indexOf(s.L), s.idx); toast(cut ? 'Clipe recortado' : 'Clipe copiado'); }
function pasteClip() {
  if (!clipboard) { toast('Nada copiado'); return; }
  const l = state.sel ? state.sel.l : state.selLayer, c = state.sel ? state.sel.c : state.layers[l].clips.findIndex(x => !x);
  putClip(l, c < 0 ? 0 : c, C.cloneClip(clipboard)); state.sel = { l, c: c < 0 ? 0 : c }; render();
}
// próximo ou anterior clipe da camada (botões da APC40 e menus), dando a volta
function stepClip(li, dir) {
  const L = state.layers[li], idx = L.clips.map((c, i) => c ? i : -1).filter(i => i >= 0); if (!idx.length) return;
  let next;
  if (dir > 0) { next = idx.find(i => i > L.on); if (next == null) next = idx[0]; }
  else { const b = idx.filter(i => i < L.on); next = b.length ? b[b.length - 1] : idx[idx.length - 1]; }
  trigger(li, next);
}
let lastColumn = -1;
function stepColumn(dir) { lastColumn = ((lastColumn + dir) % COLS + COLS) % COLS; triggerColumn(lastColumn); }
// os parâmetros que um knob pode mexer: os da fonte e, depois, os dos efeitos (clipe ou camada)
function knobTargets(holder) {
  const out = [];
  if (holder.kind === 'source') { const def = sourceById(holder.source); if (def) for (const p of def.params) out.push({ holder, p }); }
  for (const f of holder.fx || []) { const def = effectById(f.id); if (def && !f.bypass) for (const p of def.params) if (!p.color) out.push({ holder: f, p }); }
  return out;
}
function knobSet(target, f) { if (!target) return; const { holder, p } = target; const v = p.min + f * (p.max - p.min); holder.params[p.key] = p.step >= 1 ? Math.round(v) : Math.round(v / p.step) * p.step; clearTimeout(knobSet.h); knobSet.h = setTimeout(() => panels.render(), 80); }
function playAll(dir) { for (const L of state.layers) { const c = liveClip(L); if (c && c.kind === 'video') { if (dir === 0) C.pauseClip(c); else C.playClip(c, dir, layerSpeed(L)); } } render(); }
function stopAll() { state.layers.forEach((_, li) => eject(li)); }
// instantâneo: PNG da composição (ou do clipe selecionado) na pasta das gravações
async function snapshot(what) {
  const cv = what === 'clip' ? prevCanvas : monCanvas; if (what === 'clip' && !previewCell()) { toast('Mande um clipe para a Prévia (clique no nome dele)'); return; }
  const blob = await new Promise(r => cv.toBlob(r, 'image/png')); const bytes = new Uint8Array(await blob.arrayBuffer());
  const name = (what === 'clip' ? 'clipe' : 'composicao') + '-' + new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '').replace(/(\d{8})/, '$1-') + '.png';
  if (!D) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); return; }
  try { const r = await D.rec.save(name, bytes, recorder.c.dir); toast('Instantâneo salvo: ' + r.path); recorder.refresh && recorder.refresh(); } catch (e) { toast('Não consegui salvar: ' + e.message); }
}
// Test Card: como no Resolume, não é um clipe. Substitui a composição na saída (passa pelos slices, warps e máscaras
// da Saída avançada) e escreve o nome e o tamanho de cada tela por cima; o menu OUTPUT liga e desliga
function toggleTestCard() {
  const i = state.layers.findIndex(L => L.testCard); if (i >= 0) removeLayer(i);   // versões antigas punham uma camada "Test Card"
  state.testCard = !state.testCard; engine.testCard = state.testCard;
  syncOverlay(); render(); renderScreens();
}
// Malha do Automape: a ÁREA TOTAL de projeção de cada tela (borda clara + malha fina cobrindo a janela de saída inteira,
// sem passar pelos slices), desenhada pela janela de saída por cima de tudo. Liga e desliga a qualquer hora pelo menu
// Saída ou pelo assistente do Automape; não é camada nem clipe.
function setAutomapeGrid(on) {
  const i = state.layers.findIndex(L => L.automapeGrid); if (i >= 0) removeLayer(i);   // versões antigas punham uma camada
  state.mesh = !!on; syncOverlay(); renderScreens();
}
const automapeGridOn = () => !!state.mesh;
// o que a janela de saída desenha por cima da imagem (Test Card: nome e tamanho da tela; malha: área total): mantém
// os ajudantes de cada tela em dia com o estado e com o nome/tamanho da tela
function syncOverlay() {
  for (const sc of state.screens) {
    const h = window.__projHelpers[sc.id] || {};
    const want = { card: state.testCard ? { name: sc.name, w: sc.w, h: sc.h } : undefined, mesh: state.mesh ? { cells: 32 } : undefined };
    if (JSON.stringify({ card: h.card, mesh: h.mesh }) === JSON.stringify(want) && (!h.card || (h.w === sc.w && h.h === sc.h))) continue;
    const rest = { ...h }; delete rest.card; delete rest.mesh; delete rest.w; delete rest.h;
    if (!want.card && !want.mesh) helpers.set(sc, Object.keys(rest).length ? rest : null);
    else helpers.set(sc, { ...rest, ...want });
  }
}
// O Automape criou o mapa: cada item vira máscara ou slice (4 cantos + máscara de entrada com o contorno) na primeira tela
function automapeCreate(result) {
  const sc = state.screens[0]; if (!sc) return 0;
  if (ao.open) ao.pushUndo();   // com o editor já aberto: um Ctrl+Z tira o que o Automape criou, e o Cancelar continua voltando ao começo da sessão
  const kx = sc.w / state.settings.w, ky = sc.h / state.settings.h;   // o Automape trabalha em px da composição; a tela pode ter outro tamanho
  let n = 0;
  for (const it of result) {
    if (it.type === 'mask') { sc.items.push(M.mkMask(it.name, it.pts.map(p => [p[0] * kx, p[1] * ky]))); n++; continue; }
    const pts = it.warp.pts.map(p => [p[0] * kx, p[1] * ky]), bb = { x: Math.min(...pts.map(p => p[0])), y: Math.min(...pts.map(p => p[1])) };
    bb.w = Math.max(...pts.map(p => p[0])) - bb.x; bb.h = Math.max(...pts.map(p => p[1])) - bb.y;
    const sl = M.mkSlice(it.name, { x: it.in.x, y: it.in.y, w: it.in.w, h: it.in.h }, bb);
    sl.warp.pts = pts.map(p => [p[0], p[1]]);
    if (it.inMask) sl.inMask = { pts: it.inMask.pts.map(p => [p[0], p[1]]), invert: false, rev: 1 };
    M.touch(sl); sc.items.push(sl); n++;
  }
  M.touch(sc); renderScreens(); if (ao.open) { ao.c.onChange(); ao.layout(); ao.refresh(); } else ao.show(); return n;
}
function removeLayer(li) {
  const L = state.layers[li]; if (state.layers.length <= 1) return;
  if (L.ghost) C.stopClip(L.ghost);
  for (const row of rowsOf(L)) row.forEach(c => { if (c) { C.stopClip(c); dropClip(c); } });
  for (const d of state.decks) delete d.cells[L.id];
  state.layers.splice(li, 1); if (state.sel) { if (state.sel.l === li) state.sel = null; else if (state.sel.l > li) state.sel.l--; } state.selLayer = Math.min(state.selLayer, state.layers.length - 1); pruneGroups(); prunePending(); render();
}
function applySpeed() { for (const L of state.layers) for (const c of [...L.clips, L.ghost]) if (c && c.kind === 'video' && c.el) C.setRate(c, layerSpeed(L)); }
// a casa selecionada (clique no nome) ou, sem seleção, o que está no ar na camada selecionada
function selectedCell() {
  let L = state.sel ? state.layers[state.sel.l] : null, idx = L ? state.sel.c : -1;
  if (!L || !L.clips[idx]) { L = state.layers[state.selLayer]; idx = L ? L.on : -1; }
  return L && idx >= 0 && L.clips[idx] ? { L, idx, clip: L.clips[idx] } : null;
}
function selectedClip() { const c = selectedCell(); return c ? c.clip : null; }
// a Prévia mostra a casa mandada pelo nome (Previewing do Resolume), não a seleção
function previewCell() { const p = state.pv, L = p ? state.layers[p.l] : null; return L && L.clips[p.c] ? { L, idx: p.c, clip: L.clips[p.c] } : null; }
// autopilot: quando o clipe acaba, a camada passa para o próximo, o anterior ou um ao acaso
function tickAutopilot(now) {
  let anyOn = false, allEnded = true;
  for (let li = 0; li < state.layers.length; li++) {
    const L = state.layers[li]; if (L.on < 0) continue; anyOn = true;
    const clip = L.clips[L.on]; if (!clip) continue;
    // o clipe pode ter o seu próprio destino; senão vale o autopilot da camada
    const cap = clip.ap && clip.ap.mode !== 'layer' ? clip.ap : null;
    const ap = cap ? { dir: cap.mode, dur: cap.dur, secs: cap.secs, loop: true } : L.autopilot;
    // Duração e Loops do clipe (como Duration e Loops do clipe no Resolume): segundos próprios valem em qualquer Destino,
    // inclusive "Seguir a camada"; em "Do clipe", o vídeo fica Loops voltas antes de o Autopilot agir
    const own = clip.ap && clip.ap.dur === 'fixed';
    const dur = own ? clip.ap.secs : ap.dur === 'fixed' ? ap.secs : ap.dur === 'beats' ? (ap.beats || 4) * 60 / effBpm(state.bpm) : (clip.kind === 'video' && clip.dur ? Math.max(0.05, ((clip.tr.out || clip.dur) - clip.tr.in)) / (clip.speed * layerSpeed(L)) * Math.max(1, Math.round((clip.ap && clip.ap.loops) || 1)) : ap.secs);
    const elapsed = now - (clip.startedAt || now);
    if (elapsed < dur && !(clip.kind === 'video' && (clip.tr.mode === 'once' || clip.tr.mode === 'onceclear') && !clip.tr.playing)) { allEnded = false; continue; }
    if (ap.dir === 'off') { if (clip.kind === 'video') { const m = clip.el || clip.player; allEnded = allEnded && (!m || !!m.ended); } continue; }   // clipe preparado não tem el: o reprodutor próprio diz se acabou
    if (ap.dir === 'stop') { eject(li); continue; }
    if (ap.dir === 'cell') { const tgt = cap || ap, tl = tgt.l == null || tgt.l < 0 ? li : Math.min(tgt.l, state.layers.length - 1), tc = tgt.c || 0; if (state.layers[tl].clips[tc]) { if (tl !== li) clip.startedAt = now; trigger(tl, tc, false, true); } else clip.startedAt = now; continue; }
    const idx = L.clips.map((c, i) => c ? i : -1).filter(i => i >= 0);
    if (idx.length < 2) { clip.startedAt = now; continue; }
    let next = -1;
    if (ap.dir === 'next') { next = idx.find(i => i > L.on); if (next == null) next = ap.loop ? idx[0] : -1; }
    else if (ap.dir === 'prev') { const b = idx.filter(i => i < L.on); next = b.length ? b[b.length - 1] : ap.loop ? idx[idx.length - 1] : -1; }
    else { const others = idx.filter(i => i !== L.on); next = others[Math.floor(Math.random() * others.length)]; }
    if (next >= 0) trigger(li, next, false, true); else clip.startedAt = now;
  }
  if (anyOn && allEnded) recorder.onAllEnded();
}

// ---------- grade ----------
function render() {
  const g = $('grid'); g.style.setProperty('--cols', COLS);
  const wrap = $('gridWrap'), st = wrap.scrollTop, sl = wrap.scrollLeft;
  g.textContent = '';
  // linha da composição, como a primeira linha do Resolume: ✕ tira tudo do ar, B desliga a saída sem tirar nada do ar,
  // ◀ ‖ ▶ tocam todos os clipes no ar para trás, pausam ou para a frente, |◀ ▶| disparam a coluna anterior e a próxima
  const corner = el('div', 'gh corner comp' + (state.compBypass ? ' off' : ''));
  // M e S da composição, como no Resolume: faders deitados de master e velocidade (os mesmos do painel Composição)
  const hfader = (cls, label, title, get, set, txt) => {
    const f = el('div', 'hf ' + cls); f.title = title; const fi = el('i'); f.append(fi, el('span', '', label));
    const show = () => { const p = Math.max(0, Math.min(1, get())); fi.style.width = (p * 100) + '%'; f.dataset.v = txt ? txt() : Math.round(p * 100) + '%'; };
    show();
    const put = (e) => { const r = f.getBoundingClientRect(); set(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))); show(); if (panels.tab === 'comp') panels.render(); };
    f.onpointerdown = (e) => { if (e.button !== 0) return; e.stopPropagation(); e.preventDefault(); f.setPointerCapture(e.pointerId); put(e); f.onpointermove = put; };
    f.onpointerup = f.onpointercancel = () => { f.onpointermove = null; };
    f.onclick = (e) => e.stopPropagation();
    f.ondblclick = (e) => { e.stopPropagation(); if (cls === 's') { state.speed = 1; applySpeed(); } else { set(1); } show(); if (panels.tab === 'comp') panels.render(); };
    return f;
  };
  const cb = (cls, txt, title, fn) => { const b = el('button', cls, txt); b.type = 'button'; b.title = title; b.onclick = (e) => { e.stopPropagation(); fn(); }; return b; };
  const add = cb('add', '+', 'Nova camada, por cima das outras', () => { state.layers.unshift(mkLayer(state.layers.length + 1)); state.selLayer = 0; if (state.sel) state.sel.l++; render(); });
  corner.append(
    cb('x', '✕', 'Tirar tudo do ar', stopAll),
    cb('by' + (state.compBypass ? ' act' : ''), 'B', 'Bypass da composição: a saída fica no fundo, sem tirar nada do ar', () => { state.compBypass = engine.compBypass = !state.compBypass; render(); }),
    hfader('m', 'M', 'Master da composição: brilho geral de tudo que sai', () => state.master, v => { state.master = v; engine.master = state.master * state.opacity; }),
    hfader('s', 'S', 'Velocidade da composição: multiplica a velocidade de todos os vídeos (0,1× a 4×)', () => (state.speed - 0.1) / 3.9, v => { state.speed = Math.round((0.1 + v * 3.9) * 100) / 100; applySpeed(); }, () => state.speed.toFixed(2).replace('.', ',') + '×'),
    cb('tr', '◀', 'Tocar para trás todos os clipes no ar', () => playAll(-1)), cb('tr', '‖', 'Pausar todos os clipes no ar', () => playAll(0)), cb('tr', '▶', 'Tocar todos os clipes no ar', () => playAll(1)),
    cb('tr', '|◀', 'Disparar a coluna anterior', () => stepColumn(-1)), cb('tr', '▶|', 'Disparar a próxima coluna', () => stepColumn(1)), add);
  corner.onclick = () => { panels.tab = 'comp'; render(); };
  g.appendChild(corner);
  for (let c = 0; c < COLS; c++) {
    // como no Resolume: ▶ (coluna com clipe) ou ■ (vazia) dispara; o nome só seleciona. Contorno verde-água = coluna no ar
    const tem = state.layers.some(L => L.clips[c]);
    const h = el('div', 'colh' + (state.colOn === c ? (state.layers.some(L => L.on === c) ? ' on' : ' was') : '') + ((state.selCol ?? 0) === c ? ' sel' : '')); h.dataset.col = c;
    const b = el('button', 'gh col', tem ? '▶' : '■'); b.type = 'button'; b.dataset.col = c;
    b.title = tem ? 'Dispara a coluna: camada sem clipe nela fica preta' : 'Coluna vazia: apaga todas as camadas';
    b.onclick = () => { state.selCol = c; triggerColumn(c); };
    const cn = el('button', 'cn', state.colNames[c] || 'Coluna ' + (c + 1)); cn.type = 'button'; cn.title = 'Seleciona a coluna, sem disparar';
    cn.onclick = () => { state.selCol = c; render(); };
    h.append(b, cn); g.appendChild(h);
  }
  { const sc = el('div', 'gh sceneH', 'Layer'); sc.title = 'Nona coluna, como na APC40: o botão de cada linha (Scene Launch) seleciona a layer (camada)'; g.appendChild(sc); }
  let lastG = null;
  state.layers.forEach((L, li) => {
    const grp = groupOf(L);
    if (grp && grp !== lastG) renderGroupRow(g, grp, li);
    lastG = grp;
    if (grp && grp.folded) return;
    const lh = el('div', 'lh' + (li === state.selLayer ? ' sel' : '') + (L.bypass ? ' off' : '') + (grp ? ' ing' : ''));
    if (grp) lh.style.setProperty('--gc', grp.color || '#8b8d95');
    lh.dataset.layer = li;
    // painel da camada como no Resolume 7.28 (maquete aprovada em 2026-11-03): X grande, B e S, mistura embaixo,
    // fader de opacidade no meio, ⏮ ⏭ à direita e, embaixo de tudo, a faixa do nome com A e B do crossfader
    const btn = (cls, txt, title, fn) => { const b = el('button', cls, txt); b.type = 'button'; b.title = title; b.onclick = (e) => { e.stopPropagation(); fn(e); }; return b; };
    const bx = btn('x', '✕', 'Tirar a camada do ar', () => eject(li)); bx.dataset.op = 'X';
    const bo = btn('by' + (L.bypass ? ' act' : ''), 'B', 'Bypass: desligar ou ligar a camada sem perder o clipe', () => { L.bypass = !L.bypass; render(); }); bo.dataset.op = 'B';
    const bs = btn('so' + (L.solo ? ' act' : ''), 'S', 'Solo: só esta camada aparece', () => { L.solo = !L.solo; render(); }); bs.dataset.op = 'S';
    // M, A e V como no Resolume 7.28: três faders verticais lado a lado — M é o master da camada, A o volume do áudio
    // (só aparece com clipe que tem som) e V a opacidade; arrastar para cima ou para baixo, duplo clique volta a 100%
    const vfader = (cls, label, title, get, set) => {
      const fd = el('div', 'fader ' + cls); fd.title = title;
      const fi = el('i'), fk = el('b'), lb = el('span', 'lb', label); fd.append(fi, fk, lb);
      const show = () => { const p = Math.round(get() * 100); fi.style.height = p + '%'; fk.style.bottom = 'calc(' + p + '% - 2px)'; fd.dataset.v = p; };
      show();
      const put = (e) => { const r = fd.getBoundingClientRect(); set(Math.max(0, Math.min(1, (r.bottom - e.clientY) / r.height))); show(); if (li === state.selLayer) panels.render(); };
      fd.onpointerdown = (e) => { if (e.button !== 0) return; e.stopPropagation(); e.preventDefault(); fd.setPointerCapture(e.pointerId); put(e); fd.onpointermove = put; };
      fd.onpointerup = fd.onpointercancel = () => { fd.onpointermove = null; };
      fd.onclick = (e) => e.stopPropagation();
      fd.ondblclick = (e) => { e.stopPropagation(); set(1); show(); if (li === state.selLayer) panels.render(); };
      return fd;
    };
    const temSom = L.clips.some(c => c && c.kind === 'video' && c.wave && !(c.audio && c.audio.off));
    const faders = el('div', 'faders');
    faders.append(
      vfader('m', 'M', 'Master da camada: multiplica a opacidade', () => L.master ?? 1, v => { L.master = v; }),
      temSom ? vfader('a', 'A', 'Volume do áudio da camada', () => L.volume ?? 1, v => { L.volume = v; }) : el('div', 'fader none'),
      vfader('v', 'V', 'Opacidade da camada', () => L.opacity, v => { L.opacity = v; }));
    // T e Alph: duração e modo da transição da camada (os mesmos do painel Camada)
    const tt = el('div', 'tt'); tt.title = 'T: duração da transição ao trocar de clipe (0 corta seco, até 10 s). Arraste para os lados; duplo clique zera.';
    const tf = el('i'); tt.append(tf, el('span', '', 'T'));
    const showT = () => { const v = L.transition || 0; tf.style.width = (v / 10 * 100) + '%'; tt.dataset.v = v.toFixed(1); tt.classList.toggle('on', v > 0); };
    showT();
    const putT = (e) => { const r = tt.getBoundingClientRect(); L.transition = Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 100) / 10; showT(); if (li === state.selLayer) panels.render(); };
    tt.onpointerdown = (e) => { if (e.button !== 0) return; e.stopPropagation(); e.preventDefault(); tt.setPointerCapture(e.pointerId); putT(e); tt.onpointermove = putT; };
    tt.onpointerup = tt.onpointercancel = () => { tt.onpointermove = null; };
    tt.onclick = (e) => e.stopPropagation(); tt.ondblclick = (e) => { e.stopPropagation(); L.transition = 0; showT(); };
    const ta = el('select', 'alph'); ta.title = 'Modo da transição da camada';
    for (const [id, name] of [['random', 'Ao acaso'], ...MIXER_OPTS]) { const o = el('option', '', name); o.value = id; ta.appendChild(o); }
    ta.value = L.transMode || 'alpha'; if (!ta.value) ta.value = 'alpha';
    ta.onclick = (e) => e.stopPropagation(); ta.onpointerdown = (e) => e.stopPropagation();
    ta.onchange = () => { L.transMode = ta.value; ta.blur(); if (li === state.selLayer) panels.render(); };
    const pv = btn('st pv', '|◀', 'Clipe anterior da camada', () => stepClip(li, -1));
    const nx = btn('st nx', '▶|', 'Próximo clipe da camada', () => stepClip(li, 1));
    // modo de mistura da camada na própria faixa, como no Resolume (o mesmo controle do painel Camada)
    const bl = el('select', 'blend'); bl.title = 'Mistura: como a camada entra sobre o que está embaixo';
    for (const [id, name] of MIXER_OPTS) { const o = el('option', '', name); o.value = id; bl.appendChild(o); }
    bl.value = L.blend === 'normal' ? 'alpha' : L.blend; if (bl.value !== (L.blend === 'normal' ? 'alpha' : L.blend)) bl.value = 'alpha';
    bl.onclick = (e) => e.stopPropagation(); bl.onpointerdown = (e) => e.stopPropagation();
    bl.onchange = () => { L.blend = bl.value; bl.blur(); if (li === state.selLayer) panels.render(); };
    const num = state.layers.length - li;
    const nm = el('div', 'nm'); nm.append(el('b', 'num', String(num)), document.createTextNode(L.name)); nm.title = 'Camada ' + num + (L.name !== 'Camada ' + num ? ': ' + L.name : '') + ': clique para selecionar';
    // A e B do crossfader: clicar no lado em que a camada já está tira ela do crossfader (o mesmo do menu da camada)
    const bus = (k) => btn('bus' + (L.bus === k ? ' act' : ''), k, k === 'A' ? 'Lado A do crossfader' : 'Lado B do crossfader', () => { L.bus = L.bus === k ? null : k; render(); });
    lh.append(bx, bo, bs, faders, tt, ta, pv, nx, bl, nm, bus('A'), bus('B'));
    if (L._algoFora) { lh.classList.add('algoFora'); nm.title = 'Não aparece no Algodão-doce (limite de ' + ALGO_CAMADAS + ' camadas). Volta no modo normal: OpenLuz › Reabrir no modo normal.'; }   // número da camada antes do nome: 1 é a de baixo (layers[0] é a de cima)
    lh.onclick = () => { state.selLayer = li; state.selGroup = L.group; panels.tab = 'layer'; render(); };
    g.appendChild(lh);
    for (let c = 0; c < COLS; c++) {
      const clip = L.clips[c], sel = (state.sel && state.sel.l === li && state.sel.c === c) || (clip && state.selMais.includes(clip));
      const cell = el('div', 'cell ' + (clip ? 'full' : 'empty') + (clip && L.on === c ? ' on' : '') + (sel ? ' sel' : '') + (state.pv && state.pv.l === li && state.pv.c === c && clip ? ' pv' : '') + (clip && clip.kind === 'laser' ? ' laser' : '') + (clip && pending.some(q => q.col === c && (q.li === li || (q.li == null && (q.onlyGroup == null || q.onlyGroup === L.group)))) ? ' wait' : ''));
      cell.dataset.layer = li; cell.dataset.col = c;
      if (clip) {
        const th = el('div', 'th'); if (clip.thumb) th.style.backgroundImage = 'url("' + clip.thumb + '")'; else if (clip.kind === 'source') th.textContent = '∿';
        if (clip.wave && !(clip.audio && clip.audio.off)) th.style.backgroundImage = 'url("' + clip.wave + '"), ' + th.style.backgroundImage;   // onda do áudio por cima, como no Resolume
        const nm = el('div', 'nm', (clip.kind === 'video' || clip.kind === 'image') ? clip.name.replace(/\.[a-z0-9]{2,4}$/i, '') : clip.name);   // o Resolume mostra o nome sem a extensão
        cell.append(th, nm);
        cell.title = clip.kind === 'laser' ? clip.name + ' · laser' : clip.name + ' · ' + clip.w + '×' + clip.h;
        cell.draggable = true;
        cell.ondragstart = (e) => { drag = { l: li, c }; e.dataTransfer.effectAllowed = 'copyMove'; e.dataTransfer.setData('text/plain', 'clip'); };
        cell.ondragend = () => { drag = null; };
        if (clip.kind === 'text' && clip.text && clip.text.cartaz) cell.ondblclick = (e) => { e.stopPropagation(); textEditor.abrir(clip); };   // Texto: dois cliques abrem o editor
        cell.oncontextmenu = (e) => { e.preventDefault(); const lista = selecionados(); if (lista.includes(clip)) { if (lista[0] !== clip) state.selMais = lista.filter(x => x !== clip); } else state.selMais = []; state.selLayer = li; state.sel = { l: li, c }; render(); menubar.context(clipMenuItems(), e.clientX, e.clientY); };
      } else {
        cell.append(el('div', 'th'), el('div', 'nm', ' '));
        cell.oncontextmenu = (e) => { e.preventDefault(); state.selLayer = li; state.sel = { l: li, c }; render(); menubar.context([{ label: 'Colar', key: 'Ctrl+V', disabled: !clipboard, fn: pasteClip }], e.clientX, e.clientY); };
      }
      // estilo de disparo: normal dispara; alternar tira do ar se já estiver; piano fica no ar só enquanto segura
      cell.onclick = (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) { if (clip) selClique(li, c, e.shiftKey && !e.ctrlKey); return; }   // Ctrl+clique soma/tira, Shift+clique pega a faixa (12-31); não dispara
        state.selMais = [];
        if (clip && e.target.classList.contains('nm')) { state.selLayer = li; state.sel = { l: li, c }; state.pv = { l: li, c }; previewPath = ''; render(); return; }   // nome: seleciona e manda para a Prévia, sem mexer no que está no ar (como no Resolume)
        if (clip && clip.trig === 'piano') return;
        if (clip && clip.trig === 'toggle' && L.on === c) { eject(li); return; }
        trigger(li, c);
      };
      if (clip && clip.trig === 'piano') { cell.onpointerdown = (e) => { if (e.button === 0 && !e.target.classList.contains('nm')) { trigger(li, c); const up = () => { removeEventListener('pointerup', up); removeEventListener('blur', up); const q = pending.findIndex(x => x.li === li && x.col === c); if (q >= 0) { pending.splice(q, 1); render(); } else eject(li); }; addEventListener('pointerup', up); addEventListener('blur', up); } }; }
      g.appendChild(cell);
    }
    // nona coluna da APC40 (Scene Launch): um botão por linha, seleciona a camada; acende quando ela está selecionada e mostra se tem clipe no ar
    const scb = el('button', 'sceneBtn' + (li === state.selLayer ? ' sel' : '') + (L.on >= 0 ? ' on' : ''), String(state.layers.length - li)); scb.type = 'button'; scb.title = 'Selecionar a camada ' + (state.layers.length - li) + ' (botão de cena da APC40)';
    scb.onclick = () => { state.selLayer = li; state.selGroup = L.group; panels.tab = 'layer'; render(); };
    g.appendChild(scb);
  });
  wrap.scrollTop = st; wrap.scrollLeft = sl;
  firstHints();
  renderDecks(); renderPreview(); panels.render(); apc.refresh();
  syncLaser();
}

// Clique que sobrevive ao refazer da grade (12-13). O render() troca todos os elementos do #grid; se isso acontece entre o
// apertar e o soltar do botão (Autopilot, Beat Snap), o navegador não gera o clique, porque o elemento apertado sumiu.
// Aqui: se o elemento apertado foi trocado e o que está debaixo do mouse ao soltar tem a mesma identidade (mesma casa, ou
// o mesmo botão na mesma posição), o tratador de clique do elemento novo é chamado. Se não foi trocado, o clique nativo vale.
(function () {
  const g = $('grid'); let down = null, esperando = null;
  const alvo = (t) => {
    if (!t || !t.closest) return null;
    const c = t.closest('.cell'); if (c && g.contains(c)) return { el: c, id: 'c:' + c.dataset.layer + ':' + c.dataset.col + ':' + (t.classList.contains('nm') ? 'nm' : ''), target: t };
    const b = t.closest('button'); if (b && g.contains(b)) return { el: b, id: 'b:' + [...g.querySelectorAll('button')].indexOf(b) + ':' + b.textContent, target: b };
    return null;
  };
  g.addEventListener('pointerdown', (e) => { down = null; if (e.button !== 0) return; const a = alvo(e.target); if (a) down = { ...a, x: e.clientX, y: e.clientY }; }, true);
  g.addEventListener('dragstart', () => { down = null; }, true);
  g.addEventListener('click', (e) => { if (esperando && esperando.el.contains(e.target)) esperando = null; }, true);   // o clique nativo chegou: nada a repor
  addEventListener('pointerup', (e) => {
    const d = down; down = null; if (!d || e.button !== 0) return;
    if (d.el.isConnected) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
    const a = alvo(document.elementFromPoint(e.clientX, e.clientY)); if (!a || a.id !== d.id || typeof a.el.onclick !== 'function') return;
    esperando = a;
    setTimeout(() => { if (esperando !== a) return; esperando = null; if (!a.el.isConnected) return; a.el.onclick({ target: a.target, currentTarget: a.el, clientX: e.clientX, clientY: e.clientY, button: 0, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, metaKey: e.metaKey, stopPropagation() { }, preventDefault() { } }); }, 0);
  }, true);
})();
// soltar na grade: arquivos do Windows, item do navegador (arquivo, fonte, efeito, laser) ou clipe de outra casa
(function () {
  const g = $('grid'); let over = null;
  const cellOf = (e) => e.target.closest ? e.target.closest('.cell') : null;
  const mark = (c) => { if (over === c) return; if (over) over.classList.remove('over'); over = c; if (c) c.classList.add('over'); };
  g.addEventListener('dragover', (e) => { const c = cellOf(e); if (!c) return mark(null); e.preventDefault(); e.dataTransfer.dropEffect = (drag && drag.l != null && !e.ctrlKey) ? 'move' : 'copy'; mark(c); });
  g.addEventListener('dragleave', (e) => { if (!g.contains(e.relatedTarget)) mark(null); });
  g.addEventListener('drop', (e) => {
    const c = cellOf(e); mark(null);
    if (!c) return;
    e.preventDefault();
    const li = +c.dataset.layer, col = +c.dataset.col, d = drag; drag = null;
    dropInto(li, col, d, [...(e.dataTransfer.files || [])], e.ctrlKey);
  });
  // soltar fora da grade não pode fazer a janela navegar para o arquivo
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => e.preventDefault());
})();

// ---------- prévia ----------
// o clipe selecionado como ele sai: renderizado pelo motor a cada quadro, com efeitos e tudo
let prevKey = ALGODAO ? null : '';   // Algodão-doce: null força a frase da Prévia desligada já na abertura
const prevCanvas = document.createElement('canvas'); prevCanvas.width = COMP_W; prevCanvas.height = COMP_H;
const prevCtx = prevCanvas.getContext('2d');
function renderPreview() {
  const pvc = previewCell(), clip = pvc ? pvc.clip : null, key = ALGODAO ? 'algo' : clip ? 'c' + clip.id : previewPath ? 'p' + previewPath : '';
  if (key !== prevKey) {
    prevKey = key;
    const p = $('prevScr'); p.textContent = '';
    const src = previewPath ? C.mediaUrl(previewPath) : '';
    if (ALGODAO) p.appendChild(el('div', 'vazio algoPrevia', 'Prévia desligada no Algodão-doce: é um desenho a menos por quadro. Clicar no nome do clipe mostra só o nome e a duração.'));
    else if (clip && clip.kind === 'laser') { const im = el('img'); im.draggable = false; im.src = clip.thumb; p.appendChild(im); }
    else if (clip) p.appendChild(prevCanvas);
    else if (src && C.is3dName(previewName)) p.appendChild(el('div', 'vazio', '◆ modelo 3D: arraste para uma casa para ver'));
    else if (src && C.isVideoName(previewName)) { const v = el('video'); v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true; v.src = src; p.appendChild(v); }
    else if (src) { const im = el('img'); im.draggable = false; im.src = src; p.appendChild(im); }
    if (!ALGODAO) botaoAmpliar('prevScr');   // 20-01: a troca de clipe esvazia o quadro
  }
  $('prevName').textContent = clip ? (clip.kind === 'laser' ? 'laser · ' : clip.kind === 'source' ? 'fonte · ' : clip.w + '×' + clip.h + ' · ') + clip.name : previewPath ? 'arquivo · ' + previewName : '—';
}
let previewPath = '', previewName = '';
// gerador (fonte) não tem arquivo: a miniatura sai de um quadro desenhado pelo motor, um clipe por quadro
const thumbCv = document.createElement('canvas'); thumbCv.width = 160; thumbCv.height = 90;
function thumbSources() {
  for (const L of state.layers) for (const c of L.clips) if (c && c.kind === 'video' && !c.anim && c.url && !c.waveTried) { c.waveTried = true; C.makeWave(c).then(ok => { if (ok) render(); }); }
  for (const L of state.layers) {
    const i = L.clips.findIndex(c => c && c.kind === 'source' && !c.thumb);
    if (i < 0) continue;
    const clip = L.clips[i];
    try { engine.previewLayer(L, i); thumbCv.getContext('2d').drawImage(engine.canvas, 0, engine.canvas.height - engine.H, engine.W, engine.H, 0, 0, 160, 90); clip.thumb = thumbCv.toDataURL('image/jpeg', 0.8); }
    catch { clip.thumb = 'x'; }
    render(); return;
  }
}
function previewFile(path, name) { previewPath = path; previewName = name; state.sel = null; state.pv = null; render(); }

// ---------- telas e saídas ----------
// Cada tela (ver screens.js) tem o seu canvas 2D; a janela de saída dela recebe o stream
// desse canvas. O motor só desenha as telas que estão abertas ou abertas no editor.
state.screens = M.defaultScreens(COMP_W, COMP_H);
let displays = [];
if (D && D.onDisplays) D.onDisplays((d) => { displays = d; renderScreens(); if (ao.open) ao.renderProps(); toast(d.length === 1 ? 'Só o monitor de controle ligado' : d.length + ' monitores ligados'); });   // projetor ligado ou tirado com o programa aberto (achado 36)
if (D) D.displays().then(async (d) => { displays = d; renderScreens(); try { const p = await D.prefs.get(); const test = await D.isTest(); if (p.projAoAbrir !== false && !test) projectorWizard(true); } catch { } }).catch(() => { });   // abre toda vez com projetor ligado (pedido de 2026-12-20); "Ao abrir o programa" no próprio assistente desliga

// ---------- assistente de projetores ----------
// Ao abrir (e no menu OUTPUT → Projetores…): um desenho com os projetores como retângulos que se
// arrastam e giram (em pé ou deitado). As bordas encaixam umas nas outras; onde dois se sobrepõem,
// a emenda ganha soft edge. A composição é o retângulo que envolve todos; cada projetor vira uma
// tela com o seu recorte (girado 90° se o projetor está em pé mas o Windows o vê deitado).
const projDim = (s) => { const lw = Math.max(s.d.w, s.d.h), sw = Math.min(s.d.w, s.d.h); return s.vertical ? { w: sw, h: lw } : { w: lw, h: sw }; };
function projNormalize(sel) { const u = sel.filter(s => s.use); if (!u.length) return; const mx = Math.min(...u.map(s => s.x)), my = Math.min(...u.map(s => s.y)); for (const s of u) { s.x -= mx; s.y -= my; } }
function projBounds(sel) { const u = sel.filter(s => s.use); if (!u.length) return { W: 1920, H: 1080 }; return { W: Math.max(...u.map(s => s.x + projDim(s).w)), H: Math.max(...u.map(s => s.y + projDim(s).h)) }; }
function projArrange(sel, how) {
  let x = 0, y = 0;
  for (const s of sel) { if (!s.use) continue; const d = projDim(s); if (how === 'row') { s.x = x; s.y = 0; x += d.w; } else if (how === 'col') { s.x = 0; s.y = y; y += d.h; } else { s.x = 0; s.y = 0; } }
}
function projectorWizard(auto, depois) {   // depois: o que abrir quando este fechar (composição nova)
  const main = displays.find(d => d.primary) || displays[0];
  const others = displays.filter(d => d !== main);
  if (auto && !others.length) return;
  if (!others.length) { toast('Só há um monitor ligado. Ligue o projetor e abra de novo.'); return; }
  const sel = others.map(d => ({ d, use: true, vertical: d.h > d.w, x: 0, y: 0 }));
  // começa com o arranjo atual das telas (se batem com os monitores) ou lado a lado
  let any = false;
  for (const s of sel) { const sc = state.screens.find(c => c.device === s.d.id), sl = sc && sc.items.find(i => i.type === 'slice'); if (sl) { s.x = sl.in.x; s.y = sl.in.y; s.vertical = sl.in.h > sl.in.w; any = true; } }
  if (!any) projArrange(sel, 'row'); projNormalize(sel);
  const o = { open: true, ask: true, drag: null };
  if (D) D.prefs.get().then(p => { if (p.projAoAbrir === false && o.ask) { o.ask = false; if (o.redo) o.redo(); } }).catch(() => { });
  const colors = ['#ffdf00', '#00c2d1', '#ff7a1a', '#ff2d95', '#bf5af2', '#ff9500'];
  openDialog({
    title: 'Projetores', width: 820, onClose: depois || null,
    build: (body, K, redo) => {
      o.redo = redo;
      body.appendChild(el('p', 'dtext', 'Arraste cada projetor para o lugar dele. ↻ vira em pé ou deitado. Encoste as bordas para emendar; sobreponha um pouco para a emenda suave (soft edge). A composição é o retângulo que envolve todos.'));
      const cv = el('canvas', 'projCv'); cv.width = 720; cv.height = 400; body.appendChild(cv);
      const info = el('p', 'dtext projInfo'); body.appendChild(info);
      const ctx = cv.getContext('2d'); let scale = 1, ox = 20, oy = 20;
      const draw = () => {
        const { W, H } = projBounds(sel); scale = Math.min((cv.width - 40) / W, (cv.height - 40) / H); ox = (cv.width - W * scale) / 2; oy = (cv.height - H * scale) / 2;
        ctx.fillStyle = '#111214'; ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.fillStyle = '#000'; ctx.fillRect(ox, oy, W * scale, H * scale); ctx.strokeStyle = '#555'; ctx.setLineDash([4, 4]); ctx.strokeRect(ox + 0.5, oy + 0.5, W * scale, H * scale); ctx.setLineDash([]);
        const used = sel.filter(s => s.use);
        used.forEach((s, i) => {
          const d = projDim(s), X = ox + s.x * scale, Y = oy + s.y * scale, w = d.w * scale, h = d.h * scale, c = colors[sel.indexOf(s) % colors.length];
          ctx.fillStyle = c + (s === o.drag ? '66' : '33'); ctx.fillRect(X, Y, w, h); ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.strokeRect(X + 1, Y + 1, w - 2, h - 2); ctx.lineWidth = 1;
          ctx.fillStyle = '#fff'; ctx.font = 'bold 13px Segoe UI'; ctx.textAlign = 'center'; ctx.fillText(s.d.label, X + w / 2, Y + h / 2 - 4);
          ctx.font = '11px Segoe UI'; ctx.fillStyle = '#ccc'; ctx.fillText(d.w + '×' + d.h + (s.vertical ? ' · em pé' : ' · deitado'), X + w / 2, Y + h / 2 + 12);
          ctx.fillText('↻', X + w - 12, Y + 16);
        });
        // sobreposições = emendas
        for (let i = 0; i < used.length; i++) for (let j = i + 1; j < used.length; j++) {
          const A = used[i], B = used[j], da = projDim(A), db = projDim(B);
          const x0 = Math.max(A.x, B.x), y0 = Math.max(A.y, B.y), x1 = Math.min(A.x + da.w, B.x + db.w), y1 = Math.min(A.y + da.h, B.y + db.h);
          if (x1 > x0 && y1 > y0) { ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(ox + x0 * scale, oy + y0 * scale, (x1 - x0) * scale, (y1 - y0) * scale); ctx.fillStyle = '#fff'; ctx.font = '11px Segoe UI'; ctx.fillText('emenda ' + Math.round(x1 - x0 === Math.min(da.w, db.w) ? y1 - y0 : x1 - x0) + ' px', ox + (x0 + x1) / 2 * scale, oy + (y0 + y1) / 2 * scale + 4); }
        }
        info.textContent = 'Composição ' + W + '×' + H + ' · ' + used.length + (used.length === 1 ? ' tela' : ' telas') + (used.length ? '' : ' — marque pelo menos um projetor');
      };
      const hit = (px, py) => { for (let i = sel.length - 1; i >= 0; i--) { const s = sel[i]; if (!s.use) continue; const d = projDim(s); if (px >= s.x && px <= s.x + d.w && py >= s.y && py <= s.y + d.h) return s; } return null; };
      cv.onpointerdown = (e) => {
        const r = cv.getBoundingClientRect(), px = (e.clientX - r.left - ox) / scale, py = (e.clientY - r.top - oy) / scale, s = hit(px, py); if (!s) return;
        const d = projDim(s);
        if (px > s.x + d.w - 24 / scale && py < s.y + 24 / scale) { s.vertical = !s.vertical; projNormalize(sel); draw(); return; }   // o ↻ no canto
        o.drag = s; o.dx = px - s.x; o.dy = py - s.y; cv.setPointerCapture(e.pointerId); draw();
      };
      cv.onpointermove = (e) => {
        if (!o.drag || !cv.hasPointerCapture(e.pointerId)) return;
        const r = cv.getBoundingClientRect(), s = o.drag, d = projDim(s);
        let nx = (e.clientX - r.left - ox) / scale - o.dx, ny = (e.clientY - r.top - oy) / scale - o.dy;
        // ímã: encaixa nas bordas dos outros e na origem
        const snap = 24 / scale, xs = [0], ys = [0];
        for (const t of sel) { if (t === s || !t.use) continue; const td = projDim(t); xs.push(t.x, t.x + td.w, t.x - d.w, t.x + td.w - d.w); ys.push(t.y, t.y + td.h, t.y - d.h, t.y + td.h - d.h); }
        for (const x of xs) if (Math.abs(nx - x) < snap) { nx = x; break; }
        for (const y of ys) if (Math.abs(ny - y) < snap) { ny = y; break; }
        s.x = Math.round(nx); s.y = Math.round(ny); draw();
      };
      cv.onpointerup = (e) => { if (o.drag) { o.drag = null; projNormalize(sel); draw(); } try { cv.releasePointerCapture(e.pointerId); } catch { } };
      cv.ondblclick = (e) => { const r = cv.getBoundingClientRect(), s = hit((e.clientX - r.left - ox) / scale, (e.clientY - r.top - oy) / scale); if (s) { s.vertical = !s.vertical; projNormalize(sel); draw(); } };
      draw();
      body.appendChild(K.pseg('Arrumar', 'Arrumar|Posições prontas: lado a lado, empilhados ou a mesma imagem em todos. Depois é só ajustar no desenho.', [['row', 'Lado a lado'], ['col', 'Empilhados'], ['same', 'Mesma imagem']], '', v => { projArrange(sel, v); projNormalize(sel); }));
      body.appendChild(K.phead('Monitores (fora o do controle: ' + main.label + ')'));
      for (const s of sel) body.appendChild(K.pcheck(s.d.label, 'Monitor|Marcado = é um projetor da apresentação e aparece no desenho.', s.use, v => { s.use = v; projNormalize(sel); }, s.d.w + '×' + s.d.h + (s.use ? (s.vertical ? ' · em pé' : ' · deitado') : ' · fora')));
      body.appendChild(K.pcheck('Abrir saídas', 'Abrir saídas|Já abre a saída em cada projetor ao confirmar.', o.open, v => { o.open = v; }, o.open ? 'abre ao confirmar' : 'só monta'));
      body.appendChild(K.pcheck('Ao abrir o programa', 'Perguntar|Desmarcado, o assistente fica só no menu OUTPUT → Projetores….', o.ask, v => { o.ask = v; }, o.ask ? 'perguntar sempre' : 'não perguntar mais'));
    },
    buttons: [{ label: auto || depois ? 'Pular' : 'Cancelar' }, { label: 'Montar', primary: true, fn: () => { applyProjectors(sel.filter(s => s.use), o); if (D) D.prefs.get().then(p => D.prefs.set({ ...p, projAoAbrir: o.ask })).catch(() => { }); } }],
  });
}
// monta a composição e as telas a partir do desenho: list = [{ d, vertical, x, y }]
function applyProjectors(list, o = {}) {
  if (!list.length) { toast('Nenhum projetor marcado'); return; }
  const items = list.map(s => ({ ...s, use: true, ...projDim(s), rotated: s.vertical !== (s.d.h > s.d.w) }));
  if (o.arrange) projArrange(items, o.arrange);
  projNormalize(items);
  const { W, H } = projBounds(items);
  applySettings({ ...state.settings, w: W, h: H });
  const screens = [];
  for (const it of items) {
    const sc = M.mkScreen(it.d.label, { device: it.d.id, w: it.d.w, h: it.d.h });
    const inRect = { x: it.x, y: it.y, w: it.w, h: it.h };
    // a saída é a tela inteira; projetor em pé que o Windows vê deitado (ou o contrário) recebe o recorte girado 90°
    const out = it.rotated ? { x: (it.d.w - it.d.h) / 2, y: (it.d.h - it.d.w) / 2, w: it.d.h, h: it.d.w } : { x: 0, y: 0, w: it.d.w, h: it.d.h };
    const sl = M.mkSlice('Slice 1', inRect, out); if (it.rotated) M.rotateOut(sl, 90);
    // sobrepõe outro projetor: a emenda ganha soft edge
    sl.soft.on = items.some(ot => ot !== it && it.x < ot.x + ot.w && ot.x < it.x + it.w && it.y < ot.y + ot.h && ot.y < it.y + it.h);
    sc.items.push(sl); screens.push(sc);
  }
  setScreens(screens); render();
  if (o.open) openOutputs();
  toast('Composição ' + W + '×' + H + ' com ' + screens.length + (screens.length === 1 ? ' tela' : ' telas') + (screens.some(s => s.items[0].soft.on) ? ', emenda suave onde sobrepõem' : ''));
}
function screenCanvas(sc) {
  if (!sc) return null;
  if (sc.cv && sc.cv.ownerDocument !== document && (!sc.win || sc.win.closed)) { sc.cv = null; sc.ctx = null; delete window.__projCanvas[sc.id]; delete window.__projStreams[sc.id]; }   // o canvas foi morar numa janela de saída que fechou
  if (!sc.cv) { sc.cv = document.createElement('canvas'); sc.ctx = sc.cv.getContext('2d'); }
  if (sc.cv.width !== sc.w || sc.cv.height !== sc.h) { sc.cv.width = sc.w; sc.cv.height = sc.h; }
  return sc.cv;
}
window.__projStreams = {};
window.__projCanvas = {};   // o canvas 2D de cada tela: a janela de saída desenha ele direto (mesmo processo)
window.__projHelpers = {};
// a janela de saída avisa o tamanho real que ganhou (o monitor manda no tamanho da tela)
window.__projOutSize = (sid, w, h, cheia) => {
  const sc = state.screens.find(s => String(s.id) === String(sid));
  if (sc && cheia && sc.device !== 'window' && w > 0 && h > 0 && (sc.w !== w || sc.h !== h)) { M.resizeScreen(sc, w, h); renderScreens(); if (ao.open) ao.layout(); }
};
const helpers = {
  set: (sc, h) => { if (h) window.__projHelpers[sc.id] = { ...h, w: sc.w, h: sc.h }; else delete window.__projHelpers[sc.id]; },
  clear: () => { window.__projHelpers = {}; },
};
// trocar o conjunto de telas (Saída avançada: Cancelar, desfazer, preset; abrir composição) SEM derrubar a saída
// (Felipe, 2026-10-30: "quando dou Ctrl+Z no avançado ele pisca a tela"): a tela nova entra DENTRO do objeto da tela que já
// existe na mesma posição da lista (mesmo id, mesma janela de saída, mesmo canvas adotado pela janela), e só o conteúdo
// (nome, itens, cor, opacidade) é trocado. A janela só fecha e reabre quando muda o dispositivo ou o tamanho, ou quando
// a tela some da lista.
// Casa cada tela nova com a antiga que é a MESMA tela (uid). O que sobra dos dois lados casa pela ordem: é o caso de abrir
// outra composição ou um arquivo antigo, em que as telas são outras mas a saída do projetor deve continuar no ar.
function casarTelas(list, old) {
  const usadas = new Set(), par = new Map();
  for (const n of list) { const o = old.find(x => x.uid === n.uid && !usadas.has(x)); if (o) { usadas.add(o); par.set(n, o); } }
  const livres = old.filter(o => !usadas.has(o) && !list.some(n => n.uid === o.uid));
  for (const n of list) { if (par.has(n)) continue; const o = livres.shift(); if (!o) break; usadas.add(o); par.set(n, o); }
  return { par, sobras: old.filter(o => !usadas.has(o)) };
}
const fecharSaida = (o) => { if (o.win && !o.win.closed) o.win.close(); o.win = null; delete window.__projStreams[o.id]; delete window.__projCanvas[o.id]; };
// abrir: uids de telas que tinham a saída aberta quando foram apagadas na Saída avançada; se voltarem (desfazer, cancelar), a saída reabre
function setScreens(list, abrir) {
  const old = state.screens, out = [], reabrir = [], { par, sobras } = casarTelas(list, old);
  for (const n of list) {
    const o = par.get(n), aberta = !!(o && o.win && !o.win.closed);
    if (o && o.device === n.device && o.w === n.w && o.h === n.h) {
      o.uid = n.uid; o.name = n.name; o.enabled = n.enabled; o.opacity = n.opacity; o.color = n.color; o.items = n.items; o.guideIn = n.guideIn || null; o.guideOut = n.guideOut || null; o.rev = (o.rev || 0) + 1;
      if (!n.enabled && aberta) fecharSaida(o);
      out.push(o);
    } else {
      if (aberta) { fecharSaida(o); if (n.enabled) reabrir.push(n); }
      else if (!o && n.enabled && abrir && abrir.has(n.uid)) reabrir.push(n);
      out.push(n);
    }
  }
  for (const o of sobras) fecharSaida(o);
  state.screens = out; renderScreens();
  if (reabrir.length) setTimeout(() => openOutputs(reabrir), 150);
}
// trocar o monitor (ou janela) de uma tela: ajusta o tamanho e, se a saída estiver aberta, reabre nela
function setScreenDevice(sc, v) {
  sc.device = v; const d = displays.find(x => x.id === v); if (d) M.resizeScreen(sc, d.w, d.h);
  if (sc.win && !sc.win.closed) { sc.win.close(); sc.win = null; delete window.__projStreams[sc.id]; delete window.__projCanvas[sc.id]; setTimeout(openOutputs, 150); }
  renderScreens(); if (ao.open) ao.layout();
}
// Tela desligada não projeta: se a saída dela está aberta, fecha; se foi fechada por isso e a tela volta a ser ligada, reabre
// (achado 38: a tela desligada continuava no projetor enquanto os slices vizinhos já tinham perdido a emenda com ela).
function syncOutputs() {
  let reabrir = null;
  for (const sc of state.screens) {
    const aberta = !!(sc.win && !sc.win.closed);
    if (!sc.enabled && aberta) { sc.win.close(); sc.win = null; delete window.__projStreams[sc.id]; delete window.__projCanvas[sc.id]; sc.voltaSaida = true; }
    else if (sc.enabled && sc.voltaSaida && !aberta) { sc.voltaSaida = false; (reabrir || (reabrir = [])).push(sc); }
  }
  if (reabrir) setTimeout(() => openOutputs(reabrir), 150);
}
function openOutputs(quais) {
  try { localStorage.setItem('projSaidaAberta', '1'); } catch { }   // lido na reabertura depois de uma queda
  let n = 0, jaAbertas = 0;
  for (const sc of (Array.isArray(quais) ? quais : state.screens)) {
    if (!sc.enabled || !state.screens.includes(sc)) continue;
    if (sc.win && !sc.win.closed) { sc.win.focus(); n++; jaAbertas++; continue; }
    const cv = screenCanvas(sc);
    window.__projCanvas[sc.id] = cv;   // a saída desenha este canvas; o captureStream fica só de reserva
    if (!window.__projStreams[sc.id]) { try { window.__projStreams[sc.id] = cv.captureStream(0); } catch { } }
    sc.win = window.open('output.html?screen=' + sc.id + '&display=' + encodeURIComponent(sc.device), 'proj_out_' + sc.id, 'width=960,height=540');
    n++;
  }
  if (!n && !Array.isArray(quais)) toast('Nenhuma tela ligada. Abra a Saída avançada para ligar uma.');
  if (jaAbertas && D && D.showOutputs) D.showOutputs().catch(() => { });   // "Mostrar saídas": traz as janelas para a frente (o focus() da página não consegue)
  renderScreens();
}
// fecha todas as janelas de saída (o botão da barra e o item "Desligada" do menu OUTPUT)
function closeOutputs() {
  try { localStorage.setItem('projSaidaAberta', '0'); } catch { }
  for (const sc of state.screens) { sc.voltaSaida = false; if (sc.win && !sc.win.closed) { sc.win.close(); sc.win = null; delete window.__projStreams[sc.id]; delete window.__projCanvas[sc.id]; } }
  renderScreens();
}
// um botão só liga e desliga a saída: desligada, abre; no ar, fecha (e fica aceso enquanto estiver no ar)
$('btnOut').onclick = () => { if (state.screens.some(sc => sc.win && !sc.win.closed)) closeOutputs(); else openOutputs(); };
function renderScreens(relogio) {
  syncOverlay();
  // chamada do relógio com um seletor da lista aberto ou com foco: não refazer, senão o seletor fecha antes da escolha (achado 43)
  if (relogio === true) { const f = document.activeElement; if (f && f.tagName === 'SELECT' && f.closest('#scrList')) return; }
  syncOutputs();
  const list = $('scrList'); list.textContent = '';
  let on = 0;
  for (const sc of state.screens) {
    const row = el('div', 's'); const open = !!(sc.win && !sc.win.closed); if (open) on++;
    const dev = sc.device === 'auto' ? 'automático' : sc.device === 'window' ? 'janela' : ((displays.find(d => d.id === sc.device) || {}).label || 'monitor');
    const st = el('i', open ? 'on' : '', open ? 'no ar' : sc.enabled ? dev : 'desligada');
    // onde esta tela sai: o monitor (projetor), uma janela ou automático; muda na hora
    const sel = el('select', 'dev'); sel.title = 'Para qual monitor ou janela esta tela vai';
    for (const [v, tx] of [['auto', 'Automático'], ['window', 'Janela'], ...displays.map(d => [d.id, d.label + (d.primary ? ' (principal)' : '')])]) { const o = el('option', '', tx); o.value = v; sel.appendChild(o); }
    sel.value = sc.device; sel.onchange = () => setScreenDevice(sc, sel.value); sel.onclick = (e) => e.stopPropagation();
    row.append(el('b', '', sc.name + ' · ' + sc.w + '×' + sc.h), sel, st); list.appendChild(row);
  }
  $('scrCount').textContent = state.screens.length + (state.screens.length === 1 ? ' tela' : ' telas');
  $('outState').textContent = on ? (on === 1 ? 'saída no ar' : on + ' saídas no ar') : 'saída fechada'; $('outState').classList.toggle('on', on > 0);
  $('btnOut').textContent = on ? 'Fechar saída' : 'Abrir saída'; $('btnOut').classList.toggle('on', on > 0); $('btnOut').title = on ? 'Fecha as janelas de saída. A saída continua montada: é só abrir de novo.' : 'Abre uma janela de saída por tela. Com um projetor ligado, ela já abre nele em tela cheia.';
  $('compName').textContent = state.name || 'sem nome';
  renderProjView();
}
setInterval(() => renderScreens(true), 1000);

// ---- montagem dos projetores (12-25, maquete previa-projetores-mockup.html): os quadros Composição e Prévia mostram cada
// tela no lugar da área da composição de onde ela pega (como se monta no assistente Projetores), somando a luz onde se
// sobrepõem. Sem nenhuma tela ligada com slice, os quadros mostram a imagem inteira.
// var (não const): o renderScreens roda antes desta linha na montagem; a vista só começa com projPronto, no fim do arquivo
var projSugFechada = '', projPronto = false, monts = {}, montSujou = false;
const MONT_CORES = ['#ffdf00', '#00c2d1', '#ff7a1a', '#ff2d95', '#bf5af2', '#ff9500'];
// onde a tela fica na montagem, em pixels da composição: a caixa das entradas dela, com a forma do projetor; rot desfaz o giro
// da saída (projetor em pé que o Windows vê deitado)
function montGeo(sc) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, rot = null;
  for (const it of sc.items) {
    if (!it.enabled || (it.type !== 'slice' && it.type !== 'poly')) continue;
    const pts = it.type === 'poly' ? it.inPts : [[it.in.x, it.in.y], [it.in.x + it.in.w, it.in.y + it.in.h]];
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    if (rot === null) rot = it.type === 'slice' ? (it.warp.rot || 0) : 0;
  }
  if (!(x1 > x0 && y1 > y0)) return null;
  const giro = [90, 180, 270].includes(((rot % 360) + 360) % 360) ? ((rot % 360) + 360) % 360 : 0, deit = giro % 180 === 90;
  const sw = deit ? sc.h : sc.w, sh = deit ? sc.w : sc.h, k = Math.min((x1 - x0) / sw, (y1 - y0) / sh), w = sw * k, h = sh * k;
  return { x: (x0 + x1 - w) / 2, y: (y0 + y1 - h) / 2, w, h, rot: giro };
}
const saidaAberta = (sc) => !!(sc.win && !sc.win.closed);
// cria (ou acha) a montagem de um quadro e põe as molduras com o nome de cada tela; null = quadro sem montagem
function montQuadro(id, ligada, noAr) {
  const scr = $(id), S = state.settings;
  const pecas = ligada && projPronto ? state.screens.filter(sc => sc.enabled).map(sc => ({ sc, g: montGeo(sc) })).filter(p => p.g) : [];
  let m = monts[id];
  if (!m) { const d = el('div', 'mont'), c = el('canvas'); d.appendChild(c); m = monts[id] = { d, c, ctx: c.getContext('2d'), key: '' }; }
  if (m.d.parentNode !== scr) scr.appendChild(m.d);   // a Prévia esvazia o quadro quando troca de clipe
  m.d.hidden = !pecas.length; scr.classList.toggle('montado', !!pecas.length);
  if (!pecas.length) return null;
  const nome = (sc) => sc.name + ' · ' + (id === 'prevScr' && !noAr ? 'prévia' : saidaAberta(sc) ? 'no ar' : 'fechada');
  const key = S.w + 'x' + S.h + '|' + pecas.map(p => [p.sc.uid, nome(p.sc), p.g.x, p.g.y, p.g.w, p.g.h].join(':')).join('|');
  if (key !== m.key) {
    m.key = key; while (m.d.children.length > 1) m.d.lastChild.remove();
    pecas.forEach(({ sc, g }, i) => {
      const d = el('div', 'mtela q' + (i % 4)); d.dataset.uid = sc.uid; d.style.setProperty('--cor', MONT_CORES[i % MONT_CORES.length]);
      Object.assign(d.style, { left: g.x / S.w * 100 + '%', top: g.y / S.h * 100 + '%', width: g.w / S.w * 100 + '%', height: g.h / S.h * 100 + '%' });
      const b = el('button', '', nome(sc)); b.type = 'button'; b.title = sc.name + ' · ' + sc.w + '×' + sc.h + '. Clique para abrir a Saída avançada nesta tela.';
      b.onclick = () => { ao.show(); ao.select(sc, null); ao.setTab('out'); ao.layout(); ao.refresh(); };
      d.appendChild(b); m.d.appendChild(d);
    });
  }
  return { ...m, pecas };
}
// pinta uma montagem: desenhar(sc) devolve [imagem, sx, sy, sw, sh] com o que sai naquela tela
function montPinta(m, desenhar) {
  const r = m.c.getBoundingClientRect(), W = Math.round(r.width * devicePixelRatio), H = Math.round(r.height * devicePixelRatio);
  if (!W || !H) return;
  if (m.c.width !== W || m.c.height !== H) { m.c.width = W; m.c.height = H; }
  const ctx = m.ctx, kx = W / state.settings.w, ky = H / state.settings.h;
  ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter';
  for (const { sc, g } of m.pecas) {
    const q = desenhar(sc); if (!q) continue;
    const deit = g.rot % 180 === 90, w = g.w * kx, h = g.h * ky, dw = deit ? h : w, dh = deit ? w : h;
    ctx.save(); ctx.translate(g.x * kx + w / 2, g.y * ky + h / 2); ctx.rotate(-g.rot * Math.PI / 180);
    ctx.drawImage(q[0], q[1], q[2], q[3], q[4], -dw / 2, -dh / 2, dw, dh); ctx.restore();
  }
}
// Prévia vazia (12-33): o que está no ar, no canvas de cada tela; a que não está sendo desenhada pelo laço (saída fechada) é desenhada aqui
function montNoAr(m) {
  montPinta(m, (sc) => {
    const vista = saidaAberta(sc) || (ao.open && ao.curScreen() === sc) || recorder.tela === sc || live.tela === sc;
    if (!vista) { montSujou = true; screenCanvas(sc); engine.renderScreen(sc, state.layers, state.screens); engine.blit(sc.ctx, sc.w, sc.h); }
    return sc.cv && sc.cv.width ? [sc.cv, 0, 0, sc.cv.width, sc.cv.height] : null;
  });
}
// Prévia: o clipe escolhido passa pelos mesmos slices, emendas e máscaras, sem tocar no canvas que vai para o projetor
function montPrevia(m, temClipe) {
  montPinta(m, (sc) => {
    if (!temClipe || !engine.prevFbo) return null;
    engine.srcOverride = engine.prevFbo.t; montSujou = true;
    try { engine.renderScreen(sc, state.layers, state.screens); } finally { engine.srcOverride = null; }
    return [engine.canvas, 0, engine.canvas.height - sc.h, sc.w, sc.h];
  });
}
// a Prévia só é montada nos projetores para clipe do motor: arquivo avulso, laser e a marcação do Seguir rosto aparecem como são
const previaMontavel = (pc) => !previewPath && !(pc && (pc.clip.kind === 'laser' || marcaNaPrevia(pc.clip)));
function renderProjView() {
  if (!projPronto) return;
  // 12-33: a Composição fica reta (a imagem como fica na parede); a montagem deformada dos projetores fica só na Prévia
  montQuadro('outScr', false); const vazia = !previewCell() && !previewPath; if (!ALGODAO) montQuadro('prevScr', vazia || previaMontavel(previewCell()), vazia);
  projAviso();
}
function projAviso() {
  // aviso: todas as telas ligadas em pé e a composição deitada (a imagem sai esticada, como no Resolume); só avisa
  const lig = state.screens.filter(sc => sc.enabled), S = state.settings, sug = $('projSug');
  const chave = S.w + 'x' + S.h + ':' + lig.map(sc => sc.uid).join(), mostra = lig.length > 0 && lig.every(sc => sc.h > sc.w) && S.w > S.h && projSugFechada !== chave;
  if (mostra && sug.hidden) {
    sug.textContent = ''; sug.append(el('span', '', lig.length === 1 ? 'O projetor está em pé e a composição deitada: a imagem sai esticada.' : 'Os projetores estão em pé e a composição deitada: a imagem sai esticada.'));
    const b = el('button', '', 'Deixar em pé'); b.title = 'Troca a composição para ' + S.h + '×' + S.w + ' (Composição › Configurações). Dá para desfazer com Ctrl+Z.';
    b.onclick = () => { markUndo(); applySettings({ ...state.settings, w: state.settings.h, h: state.settings.w }); render(); };
    const x = el('button', 'x', '✕'); x.title = 'Esconder este aviso nesta composição'; x.onclick = () => { projSugFechada = chave; sug.hidden = true; };
    sug.append(b, x);
  }
  sug.hidden = !mostra;
}
const ao = new AdvancedOutput({
  get compW() { return state.settings.w; }, get compH() { return state.settings.h; }, compCanvas: monCanvas,
  screens: () => state.screens, setScreens, layers: () => state.layers, screenCanvas,
  onChange: renderScreens, helpers, toast, setDevice: setScreenDevice,
  menu: (items, x, y) => menubar.context(items, x, y), menuOpen: () => menubar.open === 99,
  displays: () => displays, displayLabel: (id) => (displays.find(d => d.id === id) || {}).label,
  presets: D ? D.presets : null,
});
$('btnAO').onclick = () => ao.show();
const automape = new Automape({ get compW() { return state.settings.w; }, get compH() { return state.settings.h; }, toast, setGrid: setAutomapeGrid, gridOn: automapeGridOn, create: automapeCreate, desktop: D });
if (ALGODAO) { automape.open = () => fora('Automape'); automape.setGrid = () => fora('Automape'); }
ao.c.automape = () => automape.open();

const laser = new LaserModule({
  onChange: () => { renderScreens(); },
  toast, laser: window.projLaser || null, compCanvas: monCanvas,
  dragStart: (f) => { drag = { laser: f }; }, dragEnd: () => { drag = null; },
});
if (window.projLaser) window.projLaser.onError((m) => toast('Laser: ' + m));
if (ALGODAO) laser.show = () => fora('Laser');
// Laser e Automape ainda em desenvolvimento (Felipe, 2026-12-03): selo no botão e no menu para quem usa saber que podem falhar
for (const b of [$('btnLaser'), $('aoAutomape')]) if (b) { b.appendChild(el('span', 'devTag', 'em desenvolvimento')); b.title = (b.title ? b.title + ' ' : '') + '(Em desenvolvimento: pode falhar.)'; }
$('btnLaser').onclick = () => laser.show();

// ---------- composições ----------
const comps = {
  current: () => state.name,
  async save(name) {
    if (!D) { toast('Salvar composição precisa do programa instalado'); return; }
    name = String(name || '').trim().replace(/^_+/, '');   // nome começando com _ é reservado (a lista esconde): sai o _ da frente
    if (!name) { toast('Dê um nome à composição'); return false; }
    const antes = state.name;
    try { state.name = name; await D.comps.save(name, serializeComposition(state, laser, COLS)); marcaLimpo(); toast('Composição "' + name + '" salva'); renderScreens(); browser.render(); return true; }
    catch (e) { state.name = antes; toast('Não consegui salvar: ' + e.message); return false; }
  },
  // perguntar: vem da interface (menu, Ctrl+N, botão, duplo clique). Com mudança não salva, pergunta antes de trocar a composição.
  async open(name, perguntar) {
    if (!D) return;
    if (perguntar && sujo() && !(await confirmBox('Abrir composição', 'A composição atual tem mudanças que não foram salvas. Abrir "' + name + '" mesmo assim?'))) return;
    try { await loadComposition(await D.comps.load(name), name); zeraHist(); marcaLimpo(); toast('Composição "' + name + '" aberta'); algodaoConfere(); } catch (e) { toast('Não consegui abrir: ' + e.message); }
    browser.render();
  },
  async newComp(perguntar) {
    if (perguntar && sujo() && !(await confirmBox('Composição nova', 'A composição atual tem mudanças que não foram salvas. Começar uma nova mesmo assim?'))) return;
    resetComposition(); zeraHist(); marcaLimpo(); toast('Composição nova'); browser.render();
    // pedida pela pessoa (menu, Ctrl+N, botão Nova): os diálogos de uma composição nova, começando pelos projetores (pedido de 2026-11-16).
    // Com um monitor só não há o que arrumar: vai direto ao diálogo da composição.
    if (perguntar) { const comp = () => settingsDialog(true); if (displays.length > 1) projectorWizard(false, comp); else comp(); }
  },
};
// Algodão-doce (18-02): ao abrir uma composição, marca as camadas além das 4 (as de cima não aparecem) e lista o que fica
// desligado. Nada sai do arquivo: as marcas são só da sessão (_algoFora) e o motor pula essas camadas e os efeitos pesados.
function algodaoConfere() {
  if (!ALGODAO) return;
  const n = state.layers.length, itens = [];
  state.layers.forEach((L, i) => { L._algoFora = i < n - ALGO_CAMADAS; });
  const ocultas = state.layers.filter(L => L._algoFora).map(L => '“' + L.name + '”');
  if (ocultas.length) itens.push((ocultas.length > 1 ? 'Camadas ' : 'Camada ') + ocultas.join(', ') + ': não aparece' + (ocultas.length > 1 ? 'm' : '') + ' (limite de ' + ALGO_CAMADAS + ' camadas)');
  const fx = new Map(), olha = (lista, onde) => { for (const f of lista || []) if (PESADOS.has(f.id)) { const nm = (effectById(f.id) || {}).name || f.id; fx.set(nm, [...(fx.get(nm) || []), onde]); } };
  olha(engine.compFx, 'na composição'); for (const g of state.groups) olha(g.fx, 'no grupo “' + g.name + '”');
  let rosto = 0, laserC = 0;
  for (const L of state.layers) { olha(L.fx, 'na camada “' + L.name + '”'); for (const c of L.clips) if (c) { olha(c.fx, 'no clipe “' + c.name + '”'); if (c.kind === 'camera' && c.face && c.face.on) rosto++; if (c.kind === 'laser' || c.lasermirror) laserC++; } }
  for (const [nm, onde] of fx) itens.push(nm + ' ' + onde.slice(0, 2).join(', ') + (onde.length > 2 ? ' e mais ' + (onde.length - 2) : '') + ': desligado');
  if (rosto) itens.push('Seguir rosto ' + (rosto > 1 ? 'em ' + rosto + ' câmeras' : 'na câmera') + ': desligado (a câmera aparece inteira)');
  if (laserC) itens.push('Laser: desligado');
  render();
  if (!itens.length) return;
  openDialog({ title: 'Algodão-doce', width: 500, cls: 'algoDlg',
    build: (body) => { body.appendChild(el('p', 'dtext', 'Esta composição usa coisas que o Algodão-doce não carrega. Elas ficam guardadas e voltam quando você reabrir no modo normal. Enquanto isso:')); const ul = el('ul', 'algoLista'); for (const t of itens) ul.appendChild(el('li', '', t)); body.appendChild(ul); },
    buttons: [{ label: 'Reabrir no modo normal', fn: () => { reabrirModo(false); } }, { label: 'Abrir assim', primary: true }] });
}
// Reabrir no outro modo (menu OpenLuz): salva (pergunta se mudou), fecha e abre de novo com a mesma composição
function reabrirModo(algo) {
  if (!D || !D.reabrir) return;
  const para = algo ? 'no Algodão-doce' : 'no modo normal';
  const vai = () => { try { if (state.name) localStorage.setItem('projReabrir', state.name); else localStorage.removeItem('projReabrir'); } catch { } D.reabrir(algo); };
  if (!sujo()) { vai(); return; }
  openDialog({ title: 'Reabrir ' + para, width: 460,
    build: (body) => body.appendChild(el('p', 'dtext', (state.name ? 'Salvar as mudanças na composição "' + state.name + '"' : 'A composição ainda não tem nome. Salvar') + ' antes de reabrir ' + para + '?')),
    buttons: [{ label: 'Cancelar' }, { label: 'Reabrir sem salvar', fn: vai },
      { label: 'Salvar e reabrir', primary: true, fn: () => { (async () => { let n = state.name; if (!n) { n = await askText('Salvar composição', 'Nome', ''); if (!n) return; } if (await comps.save(n)) vai(); })(); } }] });
}
// O desfazer não atravessa a troca de composição: senão o Ctrl+Z trazia a composição anterior com o nome da nova, e salvar gravava uma por cima da outra.
function zeraHist() { try { hist.undo.length = 0; hist.redo.length = 0; } catch { } try { laser.hist.length = 0; laser.redoHist.length = 0; if (laser.open) laser.refresh(); } catch { } }
// "sujo": a composição mudou desde o último salvar, abrir ou nova
function marcaLimpo() { try { marcaLimpo.s = snapComp(); } catch { marcaLimpo.s = null; } }
function sujo() { try { return marcaLimpo.s != null && snapComp() !== marcaLimpo.s; } catch { return false; } }
// fechar o programa (X da janela): pergunta como o Resolume — salvar e fechar, fechar sem salvar ou cancelar
function askClose() {
  const pergunta = () => [...document.querySelectorAll('.dlgOver')].some(d => d.textContent.includes('Fechar o OpenLuz'));
  if (pergunta()) return;   // a própria pergunta já está na tela
  if (document.querySelector('.dlgOver')) { toast('Feche o diálogo aberto antes de sair do OpenLuz.'); return; }   // outro diálogo: avisa, em vez de o X não fazer nada
  const nome = state.name;
  openDialog({
    title: 'Fechar o OpenLuz', width: 460,
    build: (body) => body.appendChild(el('p', 'dtext', nome ? 'Salvar as mudanças na composição "' + nome + '" antes de fechar?' : 'A composição ainda não tem nome. Salvar antes de fechar?')),
    buttons: [
      { label: 'Cancelar' },
      { label: 'Fechar sem salvar', fn: () => { D && D.quit(); } },
      { label: 'Salvar e fechar', primary: true, fn: () => { (async () => { let n = nome; if (!n) { n = await askText('Salvar composição', 'Nome', ''); if (!n) return; } if (await comps.save(n)) D && D.quit(); })(); } },
    ],
  });
}
if (D && D.onCloseRequested) D.onCloseRequested(askClose);
function dropAll() { for (const L of state.layers) { if (L.ghost) C.stopClip(L.ghost); for (const row of rowsOf(L)) for (const c of row) if (c) { C.stopClip(c); dropClip(c); } } }
function resetComposition() {
  dropAll();
  state.groups.length = 0; state.decks = [mkDeck('Deck 1')]; state.deck = 0; state.xfade = XFADE(); engine.xfade = state.xfade; state.selGroup = null; if (panels.tab === 'group') panels.tab = 'comp';
  Object.assign(state.bpm, BPM(), { taps: [], audio: audio.levels }); state.colSnap = {}; pending.length = 0; syncBpm(); Object.assign(audio.settings, { source: 'comp', gain: 1, fallback: 4 });
  state.layers = camadasIniciais(); state.name = ''; state.sel = null; state.selLayer = 0; state.master = state.opacity = state.speed = 1; engine.master = 1; state.compBypass = engine.compBypass = false;
  engine.compFx = []; engine.compTransform = IDENT_TR(); state.compAutopilot = AUTOPILOT(); state.colNames = {}; state.keymap = null; keymap.refresh(); setCols(8); applySettings(SETTINGS()); render(); renderScreens();
}
// slice com Fonte = camada guarda a posição da camada (sourceLayer): aqui vira o id que a camada tem nesta abertura
function religaFontes(telas, camadas) { (function anda(o) { if (!o || typeof o !== 'object') return; if (typeof o.sourceLayer === 'number') { o.source = o.sourceLayer >= 0 && camadas[o.sourceLayer] ? camadas[o.sourceLayer].id : 'comp'; delete o.sourceLayer; } for (const k in o) anda(o[k]); })(telas); }
async function loadComposition(json, name, opts = {}) {
  const d = await deserializeComposition(json, { mkLayer, toast, setCols, laserClip: (f) => C.laserClip(f, laser.thumbSvg(f)) });
  dropAll();
  state.layers = d.layers.length ? d.layers : [mkLayer(1)]; state.name = name || d.name || ''; state.sel = null; state.selLayer = 0;
  state.groups.length = 0; state.groups.push(...d.groups); for (const g of d.groups) gseq = Math.max(gseq, g.id + 1); state.selGroup = null; if (panels.tab === 'group') panels.tab = 'comp'; pruneGroups();
  state.xfade = d.xfade; engine.xfade = state.xfade;
  if (d.bpm) Object.assign(state.bpm, { bpm: d.bpm.bpm || 120, snap: d.bpm.snap || 0, metronome: !!d.bpm.metronome, nudgePct: d.bpm.nudgePct || 5 }); state.colSnap = d.colSnap || {}; pending.length = 0; syncBpm(); Object.assign(audio.settings, d.audio); if (audio.settings.source === 'mic') audio.setSource('mic');
  state.decks = d.decks.length ? d.decks.map(k => { const dk = mkDeck(k.name); dk.color = k.color; dk.closed = k.closed; if (k.rows) k.rows.forEach((row, i) => { if (state.layers[i]) dk.cells[state.layers[i].id] = row; }); return dk; }) : [mkDeck('Deck 1')];
  state.deck = Math.min(d.deck || 0, state.decks.length - 1); for (const L of state.layers) state.decks[state.deck].cells[L.id] = L.clips;
  state.keymap = d.keymap; keymap.refresh(); state.master = d.master; state.opacity = 1; state.speed = d.speed; engine.master = state.master; state.compBypass = engine.compBypass = !!d.compBypass; engine.compFx = d.compFx; engine.compTransform = d.compTransform; state.compAutopilot = d.compAutopilot; state.colNames = d.colNames; applySettings(d.settings);
  if (opts.noAr) for (const L of state.layers) L.on = L.savedOn ?? -1;   // reabertura depois de uma queda: volta ao ar o que estava no ar
  for (const L of state.layers) if (L.on >= 0 && L.clips[L.on]) C.startClip(L.clips[L.on], layerSpeed(L)); else L.on = -1;
  if (d.screens && d.screens.length) { religaFontes(d.screens, state.layers); setScreens(d.screens); }
  if (d.laser) { laser.frames = d.laser.frames; laser.settings = d.laser.settings; laser.active = d.laser.active; laser.sel = laser.frames[0] || null; if (laser.open) laser.refresh(); }
  if (d.missing) toast(d.missing + (d.missing === 1 ? ' clipe não abriu' : ' clipes não abriram') + ' (arquivo faltando)');
  render(); renderScreens();
  if (state.settings.firstCol) triggerColumn(0);
  else for (const g of state.groups) if (g.firstCol) triggerColumn(0, g.id);
}
// ---------- desfazer / refazer (Ctrl+Z, Ctrl+Y) ----------
// No começo de cada gesto (clique, tecla, soltar arquivo) tira um retrato da composição e guarda, se mudou desde o último.
// Desfazer volta ao retrato anterior reaproveitando os clipes abertos (os arquivos não reabrem) e sem mexer no que está
// no ar: qual casa toca em cada camada não entra no retrato. Saída avançada, Laser e Automape têm o desfazer deles enquanto abertos.
const hist = { undo: [], redo: [], busy: false, max: ALGODAO ? 4 : 40 };   // Algodão-doce: 3 passos (o Ctrl+Z guarda antes o retrato de agora, que ocupa uma vaga)
state.compTransformRef = () => engine.compTransform;   // para o salvar devolver a base do Transform animado da composição
const snapComp = () => serializeComposition(state, laser, COLS).replace(/"on":-?\d+/g, '"on":-1').replace(/"active":-?\d+/g, '"active":-1');
const undoBlocked = () => hist.busy || ao.open || laser.open || !!document.querySelector('.dlgOver');
function markUndo() {
  if (undoBlocked()) return;
  let cur; try { cur = snapComp(); } catch { return; }
  if (hist.undo[hist.undo.length - 1] === cur) return;
  hist.undo.push(cur); hist.redo.length = 0; if (hist.undo.length > hist.max) hist.undo.shift();
}
addEventListener('pointerdown', markUndo, true);
addEventListener('keydown', (e) => { if (!e.repeat && !['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) markUndo(); }, true);
addEventListener('drop', markUndo, true);
const canUndo = () => { const cur = snapComp(); return hist.undo.some(s => s !== cur); };
// depois de voltar, o retrato guardado é o da composição como ficou (abrir um retrato completa valores padrão e pode mudar o texto);
// um retrato que não muda nada visível é pulado
async function undoComp() {
  if (undoBlocked()) return;
  let cur = snapComp(); while (hist.undo.length && hist.undo[hist.undo.length - 1] === cur) hist.undo.pop();
  if (!hist.undo.length) { toast('Nada para desfazer'); return; }
  const redoTo = cur;
  while (hist.undo.length) {
    await restoreComp(hist.undo.pop()); const now = snapComp();
    if (now !== cur) { hist.redo.push(redoTo); hist.undo.push(now); const telas = (j) => { try { return JSON.stringify(JSON.parse(j).screens); } catch { return ''; } };
      toast(telas(now) !== telas(redoTo) ? 'Desfeito, incluindo o que foi feito na Saída avançada (Ctrl+Y refaz)' : 'Desfeito'); return; }
    cur = now;
  }
  toast('Nada para desfazer');
}
async function redoComp() {
  if (undoBlocked()) return;
  const cur = snapComp(), next = hist.redo.pop(); if (!next) { toast('Nada para refazer'); return; }
  if (hist.undo[hist.undo.length - 1] !== cur) hist.undo.push(cur);
  await restoreComp(next); hist.undo.push(snapComp()); toast('Refeito');
}
const clipKey = (c) => c.kind + ':' + (c.kind === 'video' || c.kind === 'image' ? c.path : c.kind === 'source' ? c.source : c.kind === 'laser' ? c.laserId : c.kind === 'camera' ? (c.deviceId || '') : c.kind === 'capture' ? (c.cap.url || c.cap.srcName) : '');
// volta a composição a um retrato: clipes do mesmo arquivo/fonte são reaproveitados; o que estava no ar continua, se o clipe ficou na mesma casa
async function restoreComp(json) {
  hist.busy = true;
  try {
    const T = JSON.parse(json), N = JSON.parse(snapComp());
    const laserSame = JSON.stringify(T.laser) === JSON.stringify(N.laser), screensSame = JSON.stringify(T.screens) === JSON.stringify(N.screens);
    const pool = new Map(), all = [];
    for (const L of state.layers) for (const row of rowsOf(L)) for (const c of row) if (c) { all.push(c); const k = clipKey(c); if (!pool.has(k)) pool.set(k, []); pool.get(k).push(c); }
    const reuse = (o) => { if (o.kind === 'laser' && !laserSame) return null; const l = pool.get(clipKey(o)), c = l && l.shift(); return c ? C.applyClipProps(c, o) : null; };
    const d = await deserializeComposition(T, { mkLayer, toast, setCols: (n) => { COLS = Math.max(1, Math.min(64, n | 0)); }, laserClip: (f) => C.laserClip(f, laser.thumbSvg(f)), reuse });
    const used = new Set(); for (const L of d.layers) for (const c of L.clips) if (c) used.add(c); for (const k of d.decks) if (k.rows) for (const row of k.rows) for (const c of row) if (c) used.add(c);
    const old = state.layers;
    for (const L of d.layers) { L.on = -1; for (const O of old) if (O.on >= 0 && O.clips[O.on] && L.clips[O.on] === O.clips[O.on]) L.on = O.on; }
    for (const O of old) { const c = O.on >= 0 ? O.clips[O.on] : null; if (c && !d.layers.some(L => L.on === O.on && L.clips[O.on] === c)) C.stopClip(c); if (O.ghost) C.stopClip(O.ghost); if (O.prev) C.stopClip(O.prev.clip); }
    for (const c of all) if (!used.has(c)) dropClip(c);
    state.layers = d.layers.length ? d.layers : [mkLayer(1)];
    state.groups.length = 0; state.groups.push(...d.groups); for (const g of d.groups) gseq = Math.max(gseq, g.id + 1); pruneGroups();
    state.xfade = d.xfade; engine.xfade = state.xfade;
    if (d.bpm) Object.assign(state.bpm, { bpm: d.bpm.bpm || 120, snap: d.bpm.snap || 0, metronome: !!d.bpm.metronome, nudgePct: d.bpm.nudgePct || 5 }); state.colSnap = d.colSnap || {}; syncBpm(); Object.assign(audio.settings, d.audio);
    state.decks = d.decks.length ? d.decks.map(k => { const dk = mkDeck(k.name); dk.color = k.color; dk.closed = k.closed; if (k.rows) k.rows.forEach((row, i) => { if (state.layers[i]) dk.cells[state.layers[i].id] = row; }); return dk; }) : [mkDeck('Deck 1')];
    state.deck = Math.min(d.deck || 0, state.decks.length - 1); for (const L of state.layers) state.decks[state.deck].cells[L.id] = L.clips;
    state.master = d.master; state.speed = d.speed; engine.master = state.master; state.compBypass = engine.compBypass = !!d.compBypass; engine.compFx = d.compFx; engine.compTransform = d.compTransform; state.compAutopilot = d.compAutopilot; state.colNames = d.colNames; applySettings(d.settings);
    state.selLayer = Math.max(0, Math.min(state.selLayer, state.layers.length - 1)); if (state.sel && (state.sel.l >= state.layers.length || state.sel.c >= COLS)) state.sel = null;
    if (!screensSame && d.screens && d.screens.length) { religaFontes(d.screens, state.layers); swapScreens(d.screens); }
    else (function anda(o) { if (!o || typeof o !== 'object' || o === window || (o.document && o.close)) return; if (typeof o.source === 'number') { const i = old.findIndex(O => O.id === o.source); if (i >= 0 && state.layers[i]) o.source = state.layers[i].id; } for (const k of ['items', 'slices', 'children']) if (o[k]) for (const x of o[k]) anda(x); })({ items: state.screens });
    if (!laserSame && d.laser) { laser.frames = d.laser.frames; laser.settings = d.laser.settings; laser.active = null; laser.sel = laser.frames[0] || null; if (laser.open) laser.refresh(); }
    render(); renderScreens(); panels.render(); browser.render();
  } finally { hist.busy = false; }
}
// troca as telas sem fechar as janelas de saída: a janela e o canvas passam para a tela de mesma posição
function swapScreens(list) {
  const old = state.screens, { par, sobras } = casarTelas(list, old);
  for (const sc of list) { const o = par.get(sc); if (!o) continue; sc.id = o.id; sc.win = o.win; sc.cv = o.cv; sc.ctx = o.ctx; }
  for (const o of sobras) fecharSaida(o);
  state.screens = list; renderScreens(); if (ao.open) ao.layout();
}
// ---------- Configurações da composição ----------
const SIZES = [[1920, 1080, 'Full HD 1920×1080'], [1280, 720, 'HD 1280×720'], [3840, 2160, '4K UHD 3840×2160'], [1080, 1920, 'Em pé 1080×1920'], [1920, 1200, '1920×1200'], [2560, 1440, '2560×1440'], [1024, 768, '1024×768'], [3840, 1080, 'Dois Full HD lado a lado 3840×1080']];
// ---------- qps medido e slider dos quadros/s na barra da Composição (12-30) ----------
const QPS_PARADAS = [15, 20, 24, 25, 30, 50, 60];
let monitorHz = 60;
{ // taxa do monitor: mediana dos intervalos do requestAnimationFrame no começo
  const t = []; let a = 0; const f = (n) => { if (a) t.push(n - a); a = n; if (t.length < 40) requestAnimationFrame(f); else { t.sort((x, y) => x - y); const hz = 1000 / t[20]; monitorHz = [60, 75, 90, 100, 120, 144, 165, 240].reduce((b, v) => Math.abs(v - hz) < Math.abs(b - hz) ? v : b, 60); qpsSync(); } };
  requestAnimationFrame(f);
}
function qpsSync() {
  const S = $('qpsSlider'); if (!S || !state.settings) return; const fps = state.settings.fps;
  const max = QPS_PARADAS.filter(v => v <= monitorHz).length - 1; S.max = Math.max(0, max);
  if (document.activeElement !== S || !S.dataset.arrasta) S.value = QPS_PARADAS.reduce((b, v, i) => Math.abs(v - fps) < Math.abs(QPS_PARADAS[b] - fps) ? i : b, 0);
  $('qpsPedido').textContent = fps + ' qps'; qpsMedido();
}
function qpsMedido() { const q = loop.qps || 0, b = $('qpsAgora'); if (!b) return; b.textContent = q ? q + ' qps' : '—'; b.classList.toggle('aviso', !!q && q < state.settings.fps - 2); b.title = q ? 'O motor fez ' + q + ' quadros no último segundo' + (q < state.settings.fps - 2 ? ': este PC não está alcançando os ' + state.settings.fps + ' pedidos.' : '.') : ''; }
$('qpsSlider').addEventListener('input', (e) => { e.target.dataset.arrasta = '1'; $('qpsPedido').textContent = QPS_PARADAS[+e.target.value] + ' qps'; });
$('qpsSlider').addEventListener('change', (e) => { delete e.target.dataset.arrasta; const fps = QPS_PARADAS[+e.target.value]; if (fps !== state.settings.fps) { markUndo(); applySettings({ ...state.settings, fps }); } qpsSync(); });
function applySettings(s) {
  const old = { w: engine.W, h: engine.H };
  state.settings = s = Object.assign(SETTINGS(), s);
  s.w = Math.max(64, Math.min(8192, s.w | 0)); s.h = Math.max(64, Math.min(8192, s.h | 0));
  if (s.w !== old.w || s.h !== old.h) {
    engine.setSize(s.w, s.h); monCanvas.width = prevCanvas.width = s.w; monCanvas.height = prevCanvas.height = s.h;
    // slices que recortavam a composição inteira continuam recortando a inteira
    for (const sc of state.screens) for (const it of sc.items) if (it.in && it.in.x === 0 && it.in.y === 0 && it.in.w === old.w && it.in.h === old.h) { it.in.w = s.w; it.in.h = s.h; M.touch(it); }
    if (ao.open) ao.layout();
  }
  $('compInfo').textContent = s.w + '×' + s.h; qpsSync();
  document.documentElement.style.setProperty('--comp-ar', s.w + ' / ' + s.h); document.documentElement.style.setProperty('--comp-n', (s.w / s.h).toFixed(5));   // quadros Composição e Prévia na forma da composição (12-21)
  const c = parseInt(s.bg.slice(1), 16); engine.bg = [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
  renderScreens();
}
// ---------- Formato das saídas (12-29, maquete camera-mockup.html): projetores (a composição), webcam virtual, gravação; a
// transmissão fica reservada para a Fase 15. Webcam e gravação ficam nas preferências; projetores, na composição.
const SAIDAS = () => ({ cam: { w: 1920, h: 1080, fps: 30 }, rec: { res: 'fonte', fps: 30, fmt: 'webm' } });
let saidas = SAIDAS();
function aplicaSaidas(s, avisa) {
  saidas = { cam: { ...SAIDAS().cam, ...(s && s.cam) }, rec: { ...SAIDAS().rec, ...(s && s.rec) } };
  Object.assign(recorder.opts, saidas.rec);
  return webcam.formato(saidas.cam.w, saidas.cam.h, saidas.cam.fps).then(r => { if (avisa && r && r.ok === false) toast('Webcam virtual: ' + (r.erro || 'não religou')); });
}
function saidasDialog() {
  const s = JSON.parse(JSON.stringify(saidas)), c = { w: state.settings.w, h: state.settings.h, fps: state.settings.fps };
  openDialog({
    title: 'Formato das saídas', width: 560,
    build: (body, K) => {
      body.appendChild(K.phead('Projetores', 'Projetores|A composição: tamanho e quadros/s. Cada projetor recebe a parte dele na resolução do próprio monitor. É o mesmo de Composição › Configurações.'));
      const cur = SIZES.find(z => z[0] === c.w && z[1] === c.h);
      body.appendChild(K.pselect('Composição', 'Composição|O tamanho da imagem que as telas recortam.', [...SIZES.map(z => [z[0] + 'x' + z[1], z[2]]), ...(cur ? [] : [[c.w + 'x' + c.h, 'Personalizado ' + c.w + '×' + c.h]])], c.w + 'x' + c.h, v => { const [w, h] = v.split('x').map(Number); c.w = w; c.h = h; }));
      body.appendChild(K.pselect('Quadros/s', 'Quadros/s|Quantas vezes por segundo a composição é desenhada e mandada às saídas.', [['24', '24'], ['25', '25'], ['30', '30'], ['50', '50'], ['60', '60']], String(c.fps), v => { c.fps = +v; }));
      const q = loop.qps || 0, pouco = q && q < c.fps - 2;
      body.appendChild(K.prow('Medido agora', 'Medido agora|Quantos quadros o motor está fazendo por segundo. Em amarelo quando o PC não alcança o pedido.', el('span', 'pinfo' + (pouco ? ' aviso' : ''), q ? q + ' qps' + (pouco ? ': este PC não alcança ' + c.fps : '') : '—')));
      body.appendChild(K.phead('Webcam virtual (Meet, OBS…)', 'Webcam virtual|O que o OpenLuz manda como câmera para outros programas.'));
      body.appendChild(K.pselect('Resolução', 'Resolução da webcam virtual|Ligada, ela religa com o tamanho novo.', [['1920x1080', '1920×1080'], ['1280x720', '1280×720'], ['1080x1920', '1080×1920 (em pé)'], ['comp', 'Igual à composição (' + c.w + '×' + c.h + ')']], s.cam.comp ? 'comp' : s.cam.w + 'x' + s.cam.h, v => { if (v === 'comp') { s.cam.comp = true; } else { s.cam.comp = false; const [w, h] = v.split('x').map(Number); s.cam.w = w; s.cam.h = h; } }));
      body.appendChild(K.pselect('Quadros/s', 'Quadros/s da webcam virtual|', [['30', '30'], ['60', '60']], String(s.cam.fps), v => { s.cam.fps = +v; }));
      body.appendChild(K.phead('Gravação (REC)', 'Gravação|Como sai o arquivo do botão REC.'));
      body.appendChild(K.pselect('Resolução', 'Resolução da gravação|Igual à fonte grava no tamanho da composição (ou da tela escolhida).', [['fonte', 'Igual à fonte'], ['1920x1080', '1920×1080'], ['1280x720', '1280×720'], ['3840x2160', '3840×2160'], ['1080x1920', '1080×1920 (em pé)']], s.rec.res, v => { s.rec.res = v; }));
      body.appendChild(K.pselect('Quadros/s', 'Quadros/s da gravação|Acima dos quadros/s da composição, repete quadros.', [['30', '30'], ['60', '60']], String(s.rec.fps), v => { s.rec.fps = +v; }));
      body.appendChild(K.pseg('Qualidade', 'Qualidade da gravação|Mais qualidade, arquivo maior.', [['low', 'Baixa'], ['normal', 'Normal'], ['high', 'Alta']], recorder.opts.preset, v => { recorder.opts.preset = v; }));
      body.appendChild(K.pselect('Formato', 'Formato|WebM sai na hora. MP4 (H.264) toca em qualquer lugar e é convertido ao parar, pela placa de vídeo quando der.', [['webm', 'WebM (leve, sai na hora)'], ['mp4', 'MP4 H.264 (converte ao parar)']], s.rec.fmt, v => { s.rec.fmt = v; }));
      body.appendChild(K.phead('Transmissão ao vivo', 'Transmissão ao vivo|YouTube, Instagram, Twitch… Tudo da live fica em OUTPUT › Transmitir.'));
      { const [lw, lh] = live.tamanho(), b = el('button', '', 'Abrir Transmitir…'); b.type = 'button'; b.onclick = () => liveDialog(live);
        body.appendChild(K.prow('Live', 'Live|Serviço, chave, imagem, banda e som da live ficam na janela Transmitir.', el('span', 'pinfo', live.noAr ? 'AO VIVO agora' : (live.temChave[live.o.servico] ? live.o.servico : 'sem chave') + ' · ' + lw + '×' + lh + ' · ' + String(live.o.banda).replace('.', ',') + ' Mbps'), b)); }
    },
    buttons: [{ label: 'Cancelar' }, { label: 'OK', primary: true, fn: () => {
      if (c.w !== state.settings.w || c.h !== state.settings.h || c.fps !== state.settings.fps) { markUndo(); applySettings({ ...state.settings, w: c.w, h: c.h, fps: c.fps }); render(); }
      if (s.cam.comp) { s.cam.w = state.settings.w; s.cam.h = state.settings.h; }
      aplicaSaidas(s, true);
      if (D) D.prefs.get().then(p => D.prefs.set({ ...p, saidas })).catch(() => { });
    } }],
  });
}
// ---------- Conectar IA (Fase 16, 16-01): liga o servidor MCP para o Claude e outras IAs, no PC e pela internet ----------
function conectorDialog() {
  if (ALGODAO) return fora('Conectar IA');
  if (!D || !D.mcp) return;
  let est = null, aberto = true;
  // copia pelo Windows (D.mcp.copiar); o clipboard do navegador falhava sem avisar
  const copia = (txt) => (D.mcp.copiar ? D.mcp.copiar(txt) : navigator.clipboard.writeText(txt)).then(() => toast('Copiado'), () => toast('Não consegui copiar'));
  // clicar no campo seleciona tudo (o select() no foco era desfeito pelo clique) e Ctrl+C copia o endereço inteiro
  const caixa = (txt) => { const box = el('div', 'pv mcpUrl'); const i = el('input'); i.readOnly = true; i.value = txt; i.onmouseup = (e) => { e.preventDefault(); i.select(); }; i.onfocus = () => i.select();
    i.onkeydown = (e) => { e.stopPropagation(); if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'C')) { e.preventDefault(); i.select(); copia(txt); } };
    const b = el('button', '', 'Copiar'); b.type = 'button'; b.onclick = () => copia(txt); box.append(i, b); return box; };
  const quando = (t) => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? s + ' s' : Math.round(s / 60) + ' min'; };
  openDialog({
    title: 'Conectar IA', width: 640, onClose: () => { aberto = false; },
    build: (body, K, redo) => {
      if (!est) { D.mcp.get().then(s => { est = s; if (aberto) redo(); }); body.appendChild(el('p', 'dtext', 'Lendo…')); return; }
      const muda = (c) => D.mcp.set(c).then(s => { est = s; if (aberto) redo(); });
      body.appendChild(el('p', 'dtext', 'Deixa o Claude (e outras IAs que falam MCP) ver e controlar o OpenLuz: o que está no ar, pôr clipes, mexer em camadas, misturas e efeitos. Tudo o que a IA mexer volta com Ctrl+Z.'));
      body.appendChild(K.pseg('Permissão', 'Permissão|Só ver: a IA olha o estado e a Composição. Pode mexer: ela também põe clipes no ar e muda camadas e efeitos.', [['ver', 'Só ver'], ['mexer', 'Pode mexer']], est.nivel, v => muda({ nivel: v })));
      body.appendChild(K.phead('Neste computador', 'Neste computador|Para o Claude Code e programas que rodam aqui. Só aceita ligações do próprio PC.'));
      body.appendChild(K.pcheck('Ligado', 'Neste computador|Liga o servidor em 127.0.0.1.', est.local, v => muda({ local: v }), est.local ? 'ligado' : 'desligado'));
      if (est.urlLocal) {
        body.appendChild(K.prow('Endereço', '', caixa(est.urlLocal)));
        body.appendChild(K.prow('Claude Code', 'Claude Code|Cole no terminal uma vez; depois é só pedir ao Claude.', caixa('claude mcp add --transport http openluz ' + est.urlLocal)));
      }
      body.appendChild(K.phead('Pela internet', 'Pela internet|Para controlar de outro computador ou do celular pelo claude.ai (ou ChatGPT). Um túnel do Cloudflare leva um endereço https até este PC.'));
      body.appendChild(K.pcheck('Ligado', 'Pela internet|Na primeira vez baixa o cloudflared (gratuito). O endereço muda a cada vez que liga.', est.internet, v => muda({ internet: v, local: v || est.local }), est.internet ? 'ligado' : 'desligado'));
      if (est.internet) {
        if (est.urlPublica) {
          body.appendChild(K.prow('Endereço', 'Endereço público|Quem tiver este endereço controla o OpenLuz: não mande para ninguém. "Nova chave" invalida o antigo.', caixa(est.urlPublica)));
          body.appendChild(el('p', 'dtext', 'No claude.ai: Configurações › Conectores › Adicionar conector personalizado, e cole o endereço.'));
        } else body.appendChild(K.prow('Endereço', '', el('span', 'pinfo' + (est.erroTunel ? ' aviso' : ''), est.erroTunel ? 'erro: ' + est.erroTunel : 'abrindo o túnel… (na primeira vez baixa o cloudflared)')));
      }
      body.appendChild(K.pbutton('Nova chave', 'Nova chave|Troca a chave secreta: os endereços antigos param de funcionar e será preciso colar o novo.', () => muda({ novaChave: true })));
      if (est.registro && est.registro.length) {
        body.appendChild(K.phead('O que a IA fez', ''));
        for (const r of est.registro.slice(0, 8)) body.appendChild(el('p', 'dtext mcpReg', quando(r.t) + ' · ' + r.txt));
      }
    },
    buttons: [{ label: 'Fechar' }],
  });
  D.mcp.onEstado && D.mcp.onEstado((s) => { est = s; });
}
function settingsDialog(nova) {
  const s = { ...state.settings, name: state.name };
  openDialog({
    title: nova === true ? 'Nova composição' : 'Configurações da composição', width: 520,
    build: (body, K) => {
      body.appendChild(K.phead('Geral'));
      body.appendChild(K.ptext('Nome', 'Nome|Aparece na barra de cima e no arquivo salvo.', s.name, v => { s.name = v; }));
      body.appendChild(K.ptext('Descrição', '', s.desc, v => { s.desc = v; }));
      body.appendChild(K.phead('Tamanho', 'Tamanho|A imagem da composição em pixels. As telas da Saída avançada recortam dela.'));
      const cur = SIZES.find(z => z[0] === s.w && z[1] === s.h);
      body.appendChild(K.pselect('Preset', '', [...SIZES.map(z => [z[0] + 'x' + z[1], z[2]]), ['custom', 'Personalizado']], cur ? cur[0] + 'x' + cur[1] : 'custom', v => { if (v !== 'custom') { const [w, h] = v.split('x').map(Number); s.w = w; s.h = h; } }));
      body.appendChild(K.pnum('Largura', '', s.w, { min: 64, max: 8192, step: 8, unit: ' px' }, v => { s.w = v; }));
      body.appendChild(K.pnum('Altura', '', s.h, { min: 64, max: 8192, step: 8, unit: ' px' }, v => { s.h = v; }));
      body.appendChild(K.phead('Vídeo'));
      body.appendChild(K.pselect('Taxa de quadros', 'Taxa de quadros|Quantas vezes por segundo a composição é desenhada e mandada às saídas.', [['24', '24 fps'], ['25', '25 fps'], ['30', '30 fps'], ['50', '50 fps'], ['60', '60 fps']], String(s.fps), v => { s.fps = +v; }));
      body.appendChild(K.pcolor('Cor de fundo', 'Cor de fundo|O que aparece onde nenhuma camada pinta.', s.bg, v => { s.bg = v; }));
      body.appendChild(K.phead('Clipes'));
      body.appendChild(K.pselect('Disparo padrão', 'Disparo padrão|Como as casas novas disparam: Normal (clique toca), Piano (toca enquanto segura) ou Alternar (clique toca, outro clique para).', [['normal', 'Normal'], ['piano', 'Piano'], ['toggle', 'Alternar']], s.trig, v => { s.trig = v; }));
      body.appendChild(K.pcheck('Ao abrir', 'Disparar primeira coluna ao abrir|Quando a composição é aberta, a coluna 1 já entra no ar.', s.firstCol, v => { s.firstCol = v; }, s.firstCol ? 'dispara a coluna 1' : 'abre parada'));
    },
    buttons: [{ label: 'Cancelar' }, { label: 'OK', primary: true, fn: () => { state.name = s.name; applySettings(s); render(); } }],
  });
}
// Configuração › IA (Texto com IA): serviço, chave de cada um (guardada pelo Windows no processo principal) e Testar
const IA_SERVICOS = [
  ['gemini', 'Google Gemini', 'grátis', 'Cota grátis com conta Google. Chave em aistudio.google.com.'],
  ['groq', 'Groq', 'grátis', 'Modelos abertos, rápidos, com cota grátis. Chave em console.groq.com.'],
  ['ollama', 'Ollama (no próprio PC)', 'local', 'Sem internet e sem chave. Precisa do Ollama instalado e de um modelo baixado; mais lento.'],
  ['claude', 'Claude (Anthropic)', 'pago', 'A melhor diagramação. Chave paga da API em console.anthropic.com.'],
];
async function iaDialog(depois) {
  if (ALGODAO) return fora('✦ IA');
  if (!D || !D.ia) { toast('A IA só funciona no programa instalado no Windows'); return; }
  let cfg = await D.ia.config(); const st = { servico: cfg.servico || 'gemini', chave: '', msg: '', modelos: null };
  openDialog({
    title: 'Configuração › IA', width: 560,
    build: (body, K, redo) => {
      body.appendChild(el('p', 'dtext', 'O botão ✦ Montar com IA do Text Block e do Text Animator usa o serviço escolhido aqui. Cada serviço com a sua própria chave.'));
      body.appendChild(K.phead('Serviço'));
      for (const [id, nome, preco, desc] of IA_SERVICOS) {
        const r = el('label', 'iasrv' + (st.servico === id ? ' on' : '')); r.dataset.srv = id;
        const link = el('a', 'ialink', id === 'ollama' ? 'Baixar o Ollama ↗' : 'Pegar a chave ↗'); link.href = '#'; link.dataset.site = id;
        link.title = 'Abre no navegador a página do ' + nome + (id === 'ollama' ? ' para baixar o programa' : ' onde se cria a chave');
        link.onclick = (e) => { e.preventDefault(); e.stopPropagation(); D.ia.site(id); };
        r.append(el('b', '', nome), el('span', 'iapreco ' + preco, preco), link, el('span', 'iadesc', desc + (cfg.temChave[id] ? ' · chave guardada' : '') + (cfg.modelos[id] ? ' · modelo ' + cfg.modelos[id] : '')));
        r.onclick = () => { st.servico = id; st.chave = ''; st.msg = ''; st.modelos = null; redo(); };
        body.appendChild(r);
      }
      if (st.servico !== 'ollama') {
        const row = K.ptext('Chave', 'Chave|Fica só neste PC, guardada pelo Windows; não vai junto quando a composição é salva ou compartilhada.', st.chave, v => { st.chave = v; });
        const inp = row.querySelector('input'); inp.type = 'password'; inp.placeholder = cfg.temChave[st.servico] ? '•••••• guardada (cole outra para trocar)' : 'cole a chave aqui';
        body.appendChild(row);
      }
      const bt = K.pbutton('Testar', 'Testar|Guarda a chave e pergunta ao serviço quais modelos ele tem.', async () => {
        st.msg = 'testando…'; redo();
        if (st.chave) cfg = await D.ia.salvar({ para: st.servico, chave: st.chave });
        const r = await D.ia.testar(st.servico); st.chave = '';
        cfg = await D.ia.config();
        st.msg = r.ok ? 'Respondeu. Modelo: ' + r.modelo : 'Não deu: ' + r.erro; st.modelos = r.ok ? r.modelos : null; redo();
      });
      bt.dataset.k = 'testar'; body.appendChild(bt);
      if (st.msg) { const m = el('p', 'dtext iamsg', st.msg); m.dataset.k = 'msg'; body.appendChild(m); }
      if (st.modelos && st.modelos.length > 1) body.appendChild(K.pselect('Modelo', 'Modelo|O modelo do serviço que monta o texto.', st.modelos.map(x => [x, x]), cfg.modelos[st.servico], async v => { cfg = await D.ia.salvar({ para: st.servico, modelo: v }); }));
    },
    buttons: [{ label: 'Cancelar' }, { label: 'OK', primary: true, fn: async () => { if (st.chave) await D.ia.salvar({ para: st.servico, chave: st.chave }); await D.ia.salvar({ servico: st.servico }); if (depois) depois(); } }],
  });
}
// Configuração › IA (imagens): serviço da ✦ IA generativa e a chave de cada um (as mesmas do Texto com IA no caso do Gemini)
const IMG_SERVICOS = [
  ['pollinations', 'Pollinations', 'sem chave', 'Grátis e sem conta. Mais lento, às vezes cai, imagem um pouco menor e com a marca deles no canto.'],
  ['gemini', 'Google Gemini (imagem)', 'pago', 'A mesma chave do Texto com IA, mas a imagem é paga: em 2026-11-08 a chave grátis respondeu "cota 0". Precisa ativar o faturamento no Google AI Studio.'],
  ['comfyui', 'No próprio PC (ComfyUI)', 'local', 'Sem internet e sem custo, sem marca. Precisa do ComfyUI aberto, com um modelo baixado, e de placa de vídeo boa.'],
  ['openai', 'OpenAI (gpt-image)', 'pago', 'Qualidade alta. Chave paga da OpenAI.'],
  ['higgsfield', 'Higgsfield (SOUL 2)', 'pago', 'Fotos de pessoas, moda e editorial. Paga por imagem, com saldo comprado no console deles (mínimo US$ 5). A chave é ID:segredo.'],
];
const IMG_PAGOS = ['gemini', 'openai', 'higgsfield'];
async function iaImgDialog(depois) {
  if (!D || !D.iaImg) { toast('A IA generativa só funciona no programa instalado no Windows'); return; }
  let cfg = await D.iaImg.config(); const st = { servico: cfg.servico, chave: '' };
  openDialog({
    title: 'Configuração › IA (imagens)', width: 560,
    build: (body, K, redo) => {
      body.appendChild(el('p', 'dtext', 'A ✦ IA generativa usa o serviço escolhido aqui. A chave fica só neste PC, guardada pelo Windows.'));
      body.appendChild(K.phead('Serviço'));
      for (const [id, nome, preco, desc] of IMG_SERVICOS) {
        const r = el('label', 'iasrv' + (st.servico === id ? ' on' : '')); r.dataset.srv = id;
        const link = el('a', 'ialink', id === 'comfyui' ? 'Baixar ↗' : id === 'pollinations' ? 'Site ↗' : 'Pegar a chave ↗'); link.href = '#';
        link.onclick = (e) => { e.preventDefault(); e.stopPropagation(); D.iaImg.site(id); };
        r.append(el('b', '', nome), el('span', 'iapreco ' + (preco === 'pago' ? 'pago' : preco === 'chave' ? '' : 'grátis'), preco), link, el('span', 'iadesc', desc + (IMG_PAGOS.includes(id) && cfg.temChave[id] ? ' · chave guardada' : '')));
        r.onclick = () => { st.servico = id; st.chave = ''; redo(); };
        body.appendChild(r);
      }
      if (IMG_PAGOS.includes(st.servico)) {
        const row = K.ptext('Chave', 'Chave|Fica só neste PC, guardada pelo Windows.', st.chave, v => { st.chave = v; });
        const inp = row.querySelector('input'); inp.type = 'password'; inp.placeholder = cfg.temChave[st.servico] ? '•••••• guardada (cole outra para trocar)' : st.servico === 'higgsfield' ? 'ID:segredo (do console.higgsfield.ai)' : 'cole a chave aqui';
        body.appendChild(row);
      }
    },
    buttons: [{ label: 'Cancelar' }, { label: 'OK', primary: true, fn: async () => { if (st.chave) await D.ia.salvar({ para: st.servico, chave: st.chave }); await D.iaImg.servico(st.servico); if (depois) depois(); } }],
  });
}
function preferencesDialog() {
  const p = { recDir: recorder.c.dir || '', showFps: !$('fpsBox').hidden, nudgePct: state.bpm.nudgePct, hwDecode: !window.__projSoftDecode };   // hwDecode aqui é só o nome do campo na janela; grava em decodProcessador
  openDialog({
    title: 'Preferências', width: 520,
    build: (body, K) => {
      body.appendChild(K.phead('Gravações e instantâneos'));
      body.appendChild(K.ptext('Pasta', 'Pasta|Onde ficam as gravações e os instantâneos. Vazio = Vídeos\\OpenLuz.', p.recDir, v => { p.recDir = v; }));
      body.appendChild(K.phead('BPM'));
      body.appendChild(K.pnum('Nudge', 'Nudge do BPM|Quantos por cento o BPM sobe ou desce enquanto você segura ◁| ou |▷.', p.nudgePct, { min: 1, max: 50, step: 1, unit: ' %', bar: true, reset: 5 }, v => { p.nudgePct = v; }));
      body.appendChild(K.phead('Vídeos preparados'));
      body.appendChild(K.pcheck('Placa de vídeo', 'Decodificar na placa de vídeo|Ligado (padrão), os vídeos preparados (Lízu) são decodificados pela placa de vídeo: 4K, de trás para frente e velocidade ficam lisos. Desligado, pelo processador: mais lento em 4K. Se a placa falhar num vídeo, ele passa sozinho para o processador. Vale para clipes carregados depois de mudar.', p.hwDecode, v => { p.hwDecode = v; }, p.hwDecode ? 'na placa' : 'no processador'));
      body.appendChild(K.phead('Janela'));
      body.appendChild(K.pcheck('FPS', 'FPS e estatísticas|Mostra na barra de cima quantos quadros por segundo o programa está desenhando.', p.showFps, v => { p.showFps = v; }, p.showFps ? 'mostra' : 'esconde'));
      const b = K.pbutton('Voltar as divisórias ao tamanho padrão', '', () => { for (const sp of document.querySelectorAll('.split')) sp.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); }); body.appendChild(b);
    },
    buttons: [{ label: 'Cancelar' }, { label: 'OK', primary: true, fn: () => { recorder.c.dir = p.recDir; $('fpsBox').hidden = !p.showFps; state.bpm.nudgePct = p.nudgePct; window.__projSoftDecode = !p.hwDecode; if (D) D.prefs.get().then(q => D.prefs.set({ ...q, recDir: p.recDir, showFps: p.showFps, decodProcessador: !p.hwDecode })).catch(() => { }); } }],
  });
}
async function aboutDialog() {
  const ua = /Chrome\/([\d.]+)/.exec(navigator.userAgent), ev = /Electron\/([\d.]+)/.exec(navigator.userAgent);
  const info = D && D.info ? await D.info().catch(() => null) : null;
  const versao = info ? 'Versão ' + info.version + (info.packaged ? ' (instalado)' : ' (desenvolvimento)') : 'Versão web';
  openDialog({ title: 'Sobre o OpenLuz', width: 420, build: (body) => { body.appendChild(el('p', 'dtext big', versao)); body.appendChild(el('p', 'dtext', 'OpenLuz — projeção e laser ao vivo, no jeito de trabalhar do Resolume. Software livre (GPL-3.0) de Felipe Spencer, 2026. github.com/felipespencer/openluz')); body.appendChild(el('p', 'dtext', 'Electron ' + (ev ? ev[1] : '?') + ' · Chromium ' + (ua ? ua[1] : '?') + ' · WebGL2 · WebCodecs')); }, buttons: [{ label: 'Fechar', primary: true }] });
}

// ---------- painéis e navegador ----------
const panels = new Panels({ autopilotComeca: (li) => autopilotComeca(li), nSel: () => selecionados().length,
  state, engine, laser, toast, pegarCor, renderGrid: render, selectedClip, drag: () => drag, trigger, removeLayer, applySpeed,
  clipMenu: (x, y) => menubar.context(clipMenuItems(), x, y), menu: (items, x, y) => menubar.context(items, x, y), clearSelected: () => { const s = selectedCell(); if (s) clearCell(state.layers.indexOf(s.L), s.idx); },
  prepare: (fmt) => { const s = selectedCell(); if (s) prepareClip(state.layers.indexOf(s.L), s.idx, fmt); }, preparing: (c) => preparingNow.has(c.path) ? preparingNow.get(c.path) : null,
  openLaser: (f) => { laser.sel = f; laser.show(); },
  selectedGroup, setLayerGroup, newGroup, removeGroup, addLayerToGroup, fadeTo, renderDecks, audio,
  iaDialog: (depois) => iaDialog(depois), editarTexto: (c) => textEditor.abrir(c), iaTrocarImagem, iaImgDialog: (depois) => iaImgDialog(depois), selectedCell, putClip, markUndo, bpm: () => state.bpm.bpm, cols: () => COLS,
});
// vários clipes selecionados (12-31): antes de cada desenho do painel e depois de cada mexida nele, o que mudou no principal
// vai para os outros; a foto do principal é tirada antes da mexida (apertar, foco, tecla)
{ const r0 = panels.render.bind(panels); panels.render = (...a) => { try { espalhaSel(); } catch (e) { logW('selecao', e.message); } return r0(...a); }; }
for (const ev of ['pointerdown', 'focusin', 'keydown']) $('clipPan').addEventListener(ev, () => { try { espalhaSel(); } catch { } }, true);
for (const ev of ['input', 'change', 'pointerup', 'click', 'keyup']) $('clipPan').addEventListener(ev, () => setTimeout(() => { try { espalhaSel(); } catch { } }, 0));
// Depois de gravar: a gravação vira um clipe na primeira casa vazia da camada selecionada, como no Resolume
async function recordingToClip(path, name, file) {
  const li = Math.min(Math.max(state.selLayer || 0, 0), state.layers.length - 1), L = state.layers[li];
  let col = L.clips.findIndex(c => !c); if (col < 0) { insertColumn(COLS); col = COLS - 1; }
  const ok = file ? await putFiles(li, col, [file]) : await putPath(li, col, path, name);
  if (ok) toast('A gravação virou o clipe "' + name.replace(/\.webm$/, '') + '" na camada ' + (li + 1) + ', coluna ' + (col + 1));
  return ok;
}
function renderRecBtn() {
  const b = $('btnRec'); if (!b) return; const st = recorder.state;
  b.className = st === 'recording' ? 'on' : st === 'armed' ? 'armed' : '';
  b.textContent = st === 'recording' ? '■ ' + recorder.elapsed() : st === 'armed' ? '● ARMADO' : '● REC';
}
const recorder = new Recorder({ compCanvas: monCanvas, screens: () => state.screens, screenCanvas, desktop: D, toast, onChange: () => { if (browser.tab === 'rec') browser.render(); renderRecBtn(); }, dir: window.__recDir || '', toClip: recordingToClip });
$('btnRec').onclick = () => { if (recorder.state === 'idle') recorder.start(); else recorder.stop(); };
// Transmitir ao vivo (15-02): a live usa o mesmo desenho da Composição (ou de um projetor) que o REC; AO VIVO na barra enquanto está no ar
function renderLiveTag() {
  const t = $('liveTag'); if (!t) return; t.hidden = !live.noAr;
  t.classList.toggle('voltando', live.fase !== 'no-ar'); $('liveT').textContent = live.fase === 'no-ar' ? live.tempo() : live.fase === 'voltando' ? 'voltando…' : 'conectando…';
  t.title = live.saude() + ' · clique para abrir a janela Transmitir';
}
const live = new Live({ compCanvas: monCanvas, screens: () => state.screens, screenCanvas, audio, desktop: D, toast, onChange: renderLiveTag,
  saidasAbertas: () => state.screens.some(s => s.win && !s.win.closed), fechaSaidas: () => closeOutputs(), abreSaidas: () => openOutputs() });
window.__live = live; window.__serializa = () => serializeComposition(state, laser, COLS);   // baterias (tools/live-check.mjs): a chave não pode ir na composição
setInterval(() => { if (live.noAr) renderLiveTag(); }, 1000);
$('liveTag').onclick = () => liveDialog(live);
const browser = new Browser({ iaDialog: (depois) => iaDialog(depois),
  desktop: D, toast, setDrag: (d) => { drag = d; }, preview: previewFile, recorder, comps, prepareFile, preparingFile: (p) => preparingNow.has(p) ? preparingNow.get(p) : null,
  putInSelection: (d) => { const s = state.sel || { l: state.selLayer, c: 0 }; const col = state.sel ? s.c : state.layers[s.l].clips.findIndex(c => !c); dropInto(s.l, col < 0 ? 0 : col, d, null, false); },
  addEffectToSelection: (id) => { if (pesado(id)) { fora(effectById(id).name); return; } const c = selectedClip(); if (!c) { toast('Selecione um clipe primeiro'); return; } c.fx.push(mkFx(id)); render(); },
  addAudioFxToSelection: (id) => { const c = selectedClip(); if (!c || c.kind !== 'video') { toast('Selecione um clipe de vídeo primeiro'); return; } c.afx.push(mkAudioFx(id)); C.rebuildAudioFx(c); render(); },
});

// ---------- APC40 mkII ----------
const apc = new APC40({
  state, cols: () => COLS, render, trigger, eject, triggerColumn, stepClip, stepColumn, stopAll, playAll,
  selectLayer: (li) => { state.selLayer = li; panels.tab = 'layer'; render(); },
  selectComp: () => { panels.tab = 'comp'; render(); },
  layerTab: () => panels.tab !== 'comp',
  setOpacity: (li, f) => { state.layers[li].opacity = f; if (li === state.selLayer) panels.render(); render(); },
  setMaster: (f) => { state.master = f; engine.master = state.master * state.opacity; if (panels.tab === 'comp') panels.render(); },
  setXfade: (f) => { state.xfade.pos = f; state.xfade.target = null; renderDecks(); },
  setBpm: (v) => { setBpm(state.bpm, v); syncBpm(); },
  seekSelected: (f) => { const s = selectedCell(); if (s && s.clip.kind === 'video' && s.clip.dur) { const t = s.clip.tr; C.seekClip(s.clip, t.in + f * ((t.out || s.clip.dur) - t.in)); } },
  clipKnob: (i, f) => { const s = selectedCell(); if (s) knobSet(knobTargets(s.clip)[i], f); },
  layerKnob: (li, f) => { const L = state.layers[li]; knobSet(knobTargets({ kind: 'layer', fx: L.fx })[0], f); },
  stepDeck: (dir) => { const open = state.decks.map((d, i) => d.closed ? -1 : i).filter(i => i >= 0); if (open.length < 2) return; const k = open.indexOf(state.deck); switchDeck(open[((k + dir) % open.length + open.length) % open.length]); },
  tap: () => { tap(state.bpm, performance.now() / 1000); syncBpm(); }, resync: () => { resync(state.bpm); lastBeatIdx = -1; },
  nudge: (dir) => { state.bpm.nudge = dir * state.bpm.nudgePct; }, metronome: () => { state.bpm.metronome = !state.bpm.metronome; syncBpm(); },
  record: () => { if (recorder.state === 'recording' || recorder.state === 'armed') recorder.stop(); else recorder.start(); },
  recording: () => recorder.state === 'recording',
  waiting: (li, col) => pending.some(q => q.col === col && (q.li === li || q.li == null)),
  onStatus: (name) => { $('midiState').textContent = name ? 'APC40 ligada' : ''; $('midiState').classList.toggle('on', !!name); toast(name ? 'APC40 mkII ligada: ' + name : 'APC40 mkII desligada'); },
});
if (!ALGODAO) apc.init();
function midiDialog() {
  if (ALGODAO) return fora('APC40');
  openDialog({
    title: 'MIDI: Akai APC40 mkII', width: 560,
    build: (body, K) => {
      body.appendChild(K.phead('Controladora'));
      body.appendChild(K.prow('Estado', '', el('span', 'pinfo', apc.name ? 'ligada: ' + apc.name : apc.err ? 'sem acesso ao MIDI: ' + apc.err : 'nenhuma APC40 encontrada (ligue o cabo USB; o programa acha sozinho)')));
      body.appendChild(K.pcheck('Usar', 'Usar a APC40|Desligado, o programa ignora a controladora e apaga os LEDs.', apc.enabled, v => apc.setEnabled(v), apc.enabled ? 'a APC40 controla o Projecionista' : 'ignorada'));
      body.appendChild(K.prow('Entradas MIDI', '', el('span', 'pinfo', apc.inputs.join(', ') || 'nenhuma')));
      body.appendChild(K.prow('Saídas MIDI', '', el('span', 'pinfo', apc.outputs.join(', ') || 'nenhuma')));
      body.appendChild(K.phead('O que cada controle faz (o mesmo mapa do Resolume, estendido)'));
      for (const [a, b] of [['Pads, 4 linhas de baixo', 'as casas das camadas 1 a 4 (de baixo para cima), colunas 1 a 8; a cor mostra vazia, guardada, no ar, no ar e selecionada'], ['Pads, linha de cima', 'dispara a coluna'], ['Botões de pista (por coluna = camada de baixo)', 'desligar (B), solo (S), clipe anterior, limpar (X), próximo clipe'], ['Faders', 'opacidade das camadas 1 a 8; o da direita é o master'], ['Crossfader', 'o crossfader (bus A e B)'], ['Knobs da direita', 'os 8 primeiros parâmetros do clipe selecionado (fonte e efeitos)'], ['Knobs de pista', 'o primeiro parâmetro do primeiro efeito da camada'], ['Cue Level', 'posição do clipe selecionado'], ['Scene Launch 1–5', 'seleciona a camada 5…1; Master seleciona a composição; Stop All Clips tira tudo do ar'], ['◀ ▶', 'coluna anterior e próxima; com Shift, muda a janela de 8 colunas'], ['▲ ▼', 'muda a janela de 4 camadas'], ['Tap Tempo, Nudge −/+', 'BPM'], ['Metronome', 'RESYNC; com Shift, liga o metrônomo'], ['Play / Record', 'toca todos / grava'], ['Device ◀ ▶', 'deck anterior e próximo']])
        body.appendChild(K.prow(a, '', el('span', 'pinfo', b)));
    },
    buttons: [{ label: 'Fechar', primary: true }],
  });
}
// ---------- barra de menus (no formato do Resolume) ----------
const selL = () => state.layers[state.selLayer] ? state.selLayer : 0;
const selC = () => state.selCol ?? (state.sel ? state.sel.c : 0);   // menu Coluna: a coluna selecionada pelo nome (Resolume); sem ela, a da casa selecionada
const withClip = (fn) => () => { const s = selectedCell(); if (!s) { toast('Selecione um clipe'); return; } fn(s.clip, state.layers.indexOf(s.L), s.idx); };
// ---------- Autopilot "Começar do: Primeiro clipe" e vários clipes selecionados (12-31) ----------
// ligar o Autopilot com "Primeiro clipe": a camada (ou todas, na composição) vai para a primeira casa cheia da fileira
function limparSel(l, col) { const outros = selecionados().length > 1 && state.layers[l].clips[col] === selecionados()[0] ? state.selMais.map(posDe).filter(Boolean) : []; state.selMais = []; for (const q of outros) clearCell(q.l, q.c); clearCell(l, col); }
function autopilotComeca(li) {
  for (const i of li == null ? state.layers.map((_, j) => j) : [li]) { const L = state.layers[i]; if (!L) continue; const c = L.clips.findIndex(Boolean); if (c >= 0) trigger(i, c, false, true); }
  render();
}
// state.sel é o clipe principal (o que o painel mostra); state.selMais, os outros marcados com Ctrl/Shift+clique. Guardam o
// próprio clipe (não a casa), então inserir/mover camadas e colunas não desalinha a seleção.
state.selMais = [];
const posDe = (k) => { for (let l = 0; l < state.layers.length; l++) { const c = state.layers[l].clips.indexOf(k); if (c >= 0) return { l, c }; } return null; };
function selecionados() { const s = state.sel && state.layers[state.sel.l] && state.layers[state.sel.l].clips[state.sel.c]; state.selMais = state.selMais.filter(k => k !== s && posDe(k)); return s ? [s, ...state.selMais] : []; }
function selClique(li, c, faixa) {
  const k = state.layers[li].clips[c]; if (!k) return; const [p] = selecionados();
  if (faixa && state.sel && state.sel.l === li) { for (let i = Math.min(state.sel.c, c); i <= Math.max(state.sel.c, c); i++) { const x = state.layers[li].clips[i]; if (x && x !== k && !state.selMais.includes(x)) state.selMais.push(x); } }
  else if (k === p) { const prox = state.selMais.shift(); if (prox) state.sel = posDe(prox); render(); return; }
  else if (state.selMais.includes(k)) { state.selMais = state.selMais.filter(x => x !== k); render(); return; }
  else if (p) state.selMais.push(p);
  state.selLayer = li; state.sel = { l: li, c }; render();
}
// o que muda no clipe principal pelo painel ou pelo botão direito é copiado para os outros selecionados: só o campo (ou o
// pedaço do Autopilot/transição) que mudou, para não apagar o que cada um tem de diferente
const CAMPOS_SEL = ['ap', 'speed', 'opacity', 'blend', 'fit', 'trig', 'ignoreColumn', 'trans', 'tr.mode', 'tr.dir'];
const pegaC = (k, f) => f.startsWith('tr.') ? k.tr[f.slice(3)] : k[f];
const poeC = (k, f, v) => { if (f.startsWith('tr.')) k.tr[f.slice(3)] = v; else k[f] = v; };
let fotoSel = null;
function fotoDoPrincipal() { const [p] = selecionados(); fotoSel = p ? { k: p, v: Object.fromEntries(CAMPOS_SEL.map(f => [f, JSON.stringify(pegaC(p, f) ?? null)])) } : null; }
function espalhaSel() {
  const lista = selecionados(), p = lista[0];
  if (!p || !fotoSel || fotoSel.k !== p) { fotoDoPrincipal(); return; }
  if (lista.length > 1) for (const f of CAMPOS_SEL) {
    if (JSON.stringify(pegaC(p, f) ?? null) === fotoSel.v[f]) continue;
    const antes = JSON.parse(fotoSel.v[f]), novo = pegaC(p, f);
    for (const k of lista.slice(1)) {
      if (novo && typeof novo === 'object' && !Array.isArray(novo)) { const alvo = { ...(pegaC(k, f) || {}) }; for (const sk of new Set([...Object.keys(novo), ...Object.keys(antes || {})])) if (JSON.stringify(novo[sk]) !== JSON.stringify(antes && antes[sk])) { if (novo[sk] === undefined) delete alvo[sk]; else alvo[sk] = JSON.parse(JSON.stringify(novo[sk])); } poeC(k, f, alvo); }
      else poeC(k, f, novo);
    }
    if (f === 'speed') applySpeed();
  }
  fotoDoPrincipal();
}
// itens do menu Clipe da barra; o botão direito numa casa abre os mesmos itens para aquele clipe
const clipMenuItems = () => { const s = selectedCell(), k = s ? s.clip : null, isV = k && k.kind === 'video'; return [
    { label: 'Transporte', disabled: !isV, sub: () => PLAY_MODES.map(([v, t]) => ({ label: t, check: k.tr.mode === v, fn: () => { k.tr.mode = v; panels.render(); } })) },
    // Destino do Autopilot do clipe (12-32): mesmo nome, mesmas opções e mesma ordem do painel do clipe
    { label: 'Destino (autopilot)', disabled: !k, sub: () => [['layer', 'Seguir a camada'], ['next', 'Próximo'], ['prev', 'Anterior'], ['random', 'Ao acaso'], ['cell', 'Casa específica…'], ['stop', 'Parar']].map(([v, t]) => ({ label: t, check: (k.ap ? k.ap.mode || 'layer' : 'layer') === v,
      fn: () => { k.ap = { l: 0, c: 0, dur: 'clip', secs: 5, ...(k.ap || {}), mode: v }; if (v === 'cell') { panels.tab = 'clip'; render(); } panels.render(); } })) },
    { label: 'Duração (autopilot)', disabled: !k, sub: () => [
      { label: 'Do clipe', check: !(k.ap && k.ap.dur === 'fixed'), fn: () => { k.ap = { ...(k.ap || {}), dur: 'clip' }; panels.render(); } },
      ...[1, 2, 3, 5, 8, 10, 15, 20, 30, 60].map(n => ({ label: n + ' s', check: !!(k.ap && k.ap.dur === 'fixed' && k.ap.secs === n), fn: () => { k.ap = { ...(k.ap || {}), dur: 'fixed', secs: n }; panels.render(); } })),
      { label: 'Outro…', fn: () => { k.ap = { ...(k.ap || {}), dur: 'fixed' }; panels.tab = 'clip'; render(); panels.render(); const v = document.querySelector('[data-ap-secs] .val'); if (v) v.click(); } }] },
    { label: 'Loops', disabled: !k || k.kind !== 'video' || !!(k.ap && k.ap.dur === 'fixed'), sub: () => [1, 2, 3, 4, 8, 16].map(n => ({ label: n === 1 ? '1 (toca uma vez)' : n + ' vezes', check: ((k.ap && k.ap.loops) || 1) === n, fn: () => { k.ap = { ...(k.ap || {}), loops: n }; panels.render(); } })) },
    { label: 'Estilo de disparo', disabled: !k, sub: () => [['normal', 'Normal'], ['piano', 'Piano'], ['toggle', 'Alternar']].map(([v, t]) => ({ label: t, check: k.trig === v, fn: () => { k.trig = v; panels.render(); } })) },
    { label: 'Ignorar disparo de coluna', disabled: !k, check: !!(k && k.ignoreColumn), fn: () => { k.ignoreColumn = !k.ignoreColumn; panels.render(); } },
    { label: 'Ajuste', disabled: !k, sub: () => [['contain', 'Encaixar'], ['cover', 'Preencher'], ['stretch', 'Esticar']].map(([v, t]) => ({ label: t, check: k.fit === v, fn: () => { k.fit = v; panels.render(); } })) },
    { label: 'Miniatura do quadro atual', disabled: !k || k.kind !== 'video', fn: withClip((c) => { const cv = document.createElement('canvas'); const kk = Math.min(240 / c.w, 240 / c.h); cv.width = Math.round(c.w * kk); cv.height = Math.round(c.h * kk); try { cv.getContext('2d').drawImage(c.player ? c.player.frame : c.el, 0, 0, cv.width, cv.height); c.thumb = cv.toDataURL('image/jpeg', 0.75); render(); } catch { toast('Não consegui tirar a miniatura'); } }) }, '-',
    { label: (k && k.kind === 'capture' && k.cap && k.cap.url && k.cap.shown) ? 'Esconder a página' : 'Mostrar a página (entrar na conta, mexer)', disabled: !(k && k.kind === 'capture' && k.cap && k.cap.url && !k.cap.youtube), fn: withClip(async (c) => { const on = !c.cap.shown; await C.captureShow(c, on); toast(on ? 'Página na tela: entre na conta ou mexa nela; Esc ou este menu esconde de novo' : 'Página escondida; a captura continua'); }) },
    { label: 'Recortar', key: 'Ctrl+X', disabled: !k, fn: () => copyClip(true) },
    { label: 'Copiar', key: 'Ctrl+C', disabled: !k, fn: () => copyClip(false) },
    { label: 'Colar', key: 'Ctrl+V', disabled: !clipboard, fn: pasteClip },
    { label: 'Copiar efeitos', disabled: !k, fn: withClip((c) => { fxClipboard = fxCopy(c.fx); toast(fxClipboard.length + ' efeito(s) copiado(s)'); }) },
    { label: 'Colar efeitos', disabled: !k || !fxClipboard, fn: withClip((c) => { c.fx.push(...fxCopy(fxClipboard)); panels.render(); }) }, '-',
    { label: 'Renomear…', disabled: !k, fn: withClip(async (c) => { const n = await askText('Renomear clipe', 'Nome', c.name); if (n) { c.name = n; render(); } }) },
    { label: 'Limpar', key: 'Delete', disabled: !k, fn: withClip((c, l, col) => limparSel(l, col)) },
    { label: 'Mostrar no Explorer', disabled: !k || !k.path || !D, fn: withClip((c) => D.rec.show(c.path)) },
    { label: 'Preparar (H.264 todo intra)', disabled: !isV || !k.path || k.prepared || !D, fn: withClip((c, l, col) => prepareClip(l, col, 'h264')) },
    { label: 'Instantâneo do clipe (PNG)', disabled: !k, fn: () => snapshot('clip') }]; };
// Atalhos de teclado mapeáveis (modo Edit Keyboard do Resolume): ver keymap.js
function selectLayer(li) { state.selLayer = li; state.selGroup = state.layers[li].group; panels.tab = 'layer'; render(); }
const keymap = new KeyMap({ state, trigger, eject, triggerColumn, selectedClip, selectLayer, C, render, toast, browser, textBox: (t, l, v) => askText(t, l, v), editorOpen: () => ao.open || laser.open || textEditor.open });
addEventListener('blur', () => keymap.releaseAll());   // tecla de clipe piano presa quando a janela perde o foco
// Algodão-doce (18-04): o que não funciona no modo leve some dos menus (itens foraAlgo), sem separador sobrando
const semForaAlgo = (items) => { const v = items.filter(it => !(it && it.foraAlgo)), o = []; for (const it of v) { if (it === '-' && (!o.length || o[o.length - 1] === '-')) continue; o.push(it); } while (o[o.length - 1] === '-') o.pop(); return o; };
const menuDefs = () => ALGODAO ? menuDefsTodos().map(m => ({ ...m, items: () => semForaAlgo(m.items()) })) : menuDefsTodos();
const menuDefsTodos = () => [
  { label: 'OpenLuz', items: () => [
    { label: 'Preferências…', key: 'Ctrl+,', fn: preferencesDialog },
    { label: 'Conectar IA…', foraAlgo: true, disabled: !(D && D.mcp), fn: () => conectorDialog() },
    { label: 'IA (Texto com IA)…', foraAlgo: true, fn: () => iaDialog() }, '-',
    { label: 'Abrir o registro de travamentos', disabled: !D, fn: () => D.log.show() }, '-',
    { label: 'Procurar atualização…', disabled: !(D && D.update), fn: atualizacaoDialog },
    { label: 'Atualizar sozinho', check: updSozinho, disabled: !(D && D.update), fn: trocaAtualizarSozinho }, '-',
    { label: ALGODAO ? 'Reabrir no modo normal' : 'Reabrir no Algodão-doce (leve)', disabled: !(D && D.reabrir), fn: () => reabrirModo(!ALGODAO) },
    { label: 'Sobre', fn: aboutDialog }, '-',
    { label: 'Sair', key: 'Ctrl+Q', fn: () => window.close() }] },
  { label: 'Composição', items: () => [
    { label: 'Desfazer', key: 'Ctrl+Z', disabled: !canUndo(), fn: undoComp },
    { label: 'Refazer', key: 'Ctrl+Y', disabled: !hist.redo.length, fn: redoComp }, '-',
    { label: 'Nova', key: 'Ctrl+N', fn: () => comps.newComp(true) },
    { label: 'Abrir…', key: 'Ctrl+O', fn: () => { browser.setTab('comps'); toast('Duplo clique numa composição da lista para abrir'); } },
    { label: 'Abrir recente', sub: () => (browser.compList || []).length ? browser.compList.map(n => ({ label: n, fn: () => comps.open(n, true) })) : [{ label: 'nenhuma salva', disabled: true }] },
    { label: 'Salvar', key: 'Ctrl+S', fn: () => state.name ? comps.save(state.name) : browser.saveAs() },
    { label: 'Salvar como…', key: 'Ctrl+Shift+S', fn: () => { browser.setTab('comps'); browser.saveAs(); } }, '-',
    { label: 'Copiar efeitos', fn: () => { fxClipboard = fxCopy(engine.compFx); toast(fxClipboard.length + ' efeito(s) copiado(s)'); } },
    { label: 'Colar efeitos', disabled: !fxClipboard, fn: () => { engine.compFx.push(...fxCopy(fxClipboard)); panels.render(); } }, '-',
    { label: 'Transporte global', sub: () => [{ label: 'Tocar', fn: () => playAll(1) }, { label: 'Pausar', fn: () => playAll(0) }, { label: 'Tocar para trás', fn: () => playAll(-1) }, { label: 'Parar (tirar tudo do ar)', fn: stopAll }] },
    { label: 'Disparo de clipe', sub: () => [['normal', 'Normal'], ['piano', 'Piano'], ['toggle', 'Alternar']].map(([v, t]) => ({ label: t, check: state.settings.trig === v, fn: () => { state.settings.trig = v; for (const L of state.layers) for (const c of L.clips) if (c) c.trig = v; panels.render(); } })) },
    { label: 'Disparar primeira coluna ao abrir', check: state.settings.firstCol, fn: () => { state.settings.firstCol = !state.settings.firstCol; } },
    { label: 'Beat Snap', sub: () => SNAPS.map(([v, tx]) => ({ label: tx, check: state.bpm.snap === v, fn: () => { state.bpm.snap = v; syncBpm(); } })) }, '-',
    { label: 'Configurações…', key: 'Ctrl+Shift+C', fn: settingsDialog }] },
  { label: 'Deck', items: () => { const di = state.deck, d = state.decks[di]; return [
    { label: 'Novo (no fim)', fn: () => addDeck(state.decks.length) },
    { label: 'Inserir antes', fn: () => addDeck(di) },
    { label: 'Inserir depois', fn: () => addDeck(di + 1) },
    { label: 'Duplicar', fn: () => duplicateDeck(di) },
    { label: 'Renomear…', fn: async () => { const n = await askText('Renomear deck', 'Nome', d.name); if (n) { d.name = n; render(); } } },
    { label: 'Cor', sub: () => COLORS.map(([v, tx]) => ({ label: tx, check: (d.color || '') === v, fn: () => { d.color = v; render(); } })) }, '-',
    { label: 'Fechar (esconder a aba)', disabled: state.decks.filter(x => !x.closed).length <= 1, fn: () => { d.closed = true; switchDeck(state.decks.findIndex(x => !x.closed)); render(); } },
    { label: 'Abrir deck fechado', sub: () => state.decks.some(x => x.closed) ? state.decks.map((x, i) => x.closed ? { label: x.name, fn: () => { x.closed = false; switchDeck(i); render(); } } : null).filter(Boolean) : [{ label: 'nenhum fechado', disabled: true }] }, '-',
    { label: 'Limpar clipes', fn: () => clearDeck(di) },
    { label: 'Remover', disabled: state.decks.length <= 1, fn: () => removeDeck(di) }]; } },
  { label: 'Grupo', items: () => { const li = selL(), L = state.layers[li], g = selectedGroup(), gi = g ? groupLayers(g) : []; return [
    { label: 'Novo (com a camada selecionada)', disabled: L.group != null, fn: () => newGroup(li) },
    { label: 'Inserir acima', fn: () => { const at = g ? gi[0] : li; insertLayer(at); newGroup(at); } },
    { label: 'Inserir abaixo', fn: () => { const at = g ? gi[gi.length - 1] + 1 : li + 1; insertLayer(at); newGroup(at); } },
    { label: 'Duplicar', disabled: !g, fn: () => duplicateGroup(g) },
    { label: 'Renomear…', disabled: !g, fn: async () => { const n = await askText('Renomear grupo', 'Nome', g.name); if (n) { g.name = n; render(); } } },
    { label: 'Cor', disabled: !g, sub: () => COLORS.map(([v, tx]) => ({ label: tx, check: (g.color || '') === v, fn: () => { g.color = v; render(); } })) }, '-',
    { label: 'Copiar efeitos', disabled: !g, fn: () => { fxClipboard = fxCopy(g.fx); toast(fxClipboard.length + ' efeito(s) copiado(s)'); } },
    { label: 'Colar efeitos', disabled: !g || !fxClipboard, fn: () => { g.fx.push(...fxCopy(fxClipboard)); panels.render(); } }, '-',
    { label: 'Recolher', disabled: !g, check: !!(g && g.folded), fn: () => { g.folded = !g.folded; render(); } },
    { label: 'Adicionar camada', disabled: !g, fn: () => addLayerToGroup(g) },
    { label: 'Ignorar disparo de coluna', disabled: !g, check: !!(g && g.ignoreColumn), fn: () => { g.ignoreColumn = !g.ignoreColumn; } },
    { label: 'Disparar primeira coluna ao abrir', disabled: !g, check: !!(g && g.firstCol), fn: () => { g.firstCol = !g.firstCol; } },
    { label: 'Travar conteúdo', disabled: !g, check: !!(g && g.lock), fn: () => { g.lock = !g.lock; } }, '-',
    { label: 'Limpar clipes', disabled: !g, fn: () => clearGroupClips(g) },
    { label: 'Remover grupo, manter camadas', disabled: !g, fn: () => removeGroup(g, false) },
    { label: 'Remover grupo e camadas', disabled: !g, fn: () => removeGroup(g, true) }]; } },
  { label: 'Camada', items: () => { const li = selL(), L = state.layers[li]; return [
    { label: 'Nova (por cima)', fn: () => insertLayer(0) },
    { label: 'Inserir acima', fn: () => insertLayer(li) },
    { label: 'Inserir abaixo', fn: () => insertLayer(li + 1) },
    { label: 'Duplicar', fn: () => duplicateLayer(li) },
    { label: 'Renomear…', fn: async () => { const n = await askText('Renomear camada', 'Nome', L.name); if (n) { L.name = n; render(); } } }, '-',
    { label: 'Copiar efeitos', fn: () => { fxClipboard = fxCopy(L.fx); toast(fxClipboard.length + ' efeito(s) copiado(s)'); } },
    { label: 'Colar efeitos', disabled: !fxClipboard, fn: () => { L.fx.push(...fxCopy(fxClipboard)); panels.render(); } }, '-',
    { label: 'Ignorar disparo de coluna', check: !!L.ignoreColumn, fn: () => { L.ignoreColumn = !L.ignoreColumn; } },
    { label: 'Solo', check: !!L.solo, fn: () => { L.solo = !L.solo; render(); } },
    { label: 'Grupo', sub: () => [{ label: 'Nenhum', check: L.group == null, fn: () => setLayerGroup(li, null) }, ...state.groups.map(g => ({ label: g.name, check: L.group === g.id, fn: () => setLayerGroup(li, g.id) })), '-', { label: 'Novo grupo com esta camada', disabled: L.group != null, fn: () => newGroup(li) }] },
    { label: 'Bus do crossfader', sub: () => [[null, 'Nenhum'], ['A', 'A'], ['B', 'B']].map(([v, tx]) => ({ label: tx, check: (L.bus || null) === v, fn: () => { L.bus = v; render(); } })) }, '-',
    { label: 'Limpar clipes', fn: () => clearLayer(li) },
    { label: 'Remover', disabled: state.layers.length <= 1, fn: () => removeLayer(li) }]; } },
  { label: 'Coluna', items: () => { const c = selC(); return [
    { label: 'Nova (no fim)', fn: () => insertColumn(COLS) },
    { label: 'Inserir antes', fn: () => insertColumn(c) },
    { label: 'Inserir depois', fn: () => insertColumn(c + 1) },
    { label: 'Duplicar', fn: () => duplicateColumn(c) },
    { label: 'Renomear…', fn: async () => { const n = await askText('Renomear coluna', 'Nome', state.colNames[c] || 'Coluna ' + (c + 1)); if (n) { state.colNames[c] = n; render(); } } },
    { label: 'Beat Snap', sub: () => [{ label: 'Como a composição', check: state.colSnap[c] == null, fn: () => { delete state.colSnap[c]; } }, ...SNAPS.map(([v, tx]) => ({ label: tx, check: state.colSnap[c] === v, fn: () => { state.colSnap[c] = v; } }))] }, '-',
    { label: 'Limpar clipes', fn: () => clearColumn(c) },
    { label: 'Remover', disabled: COLS <= 1, fn: () => removeColumn(c) },
    { label: 'Remover todas antes', disabled: c === 0, fn: () => { for (let i = 0; i < c; i++) removeColumn(0); } },
    { label: 'Remover todas depois', disabled: c >= COLS - 1, fn: () => { while (COLS > c + 1) removeColumn(COLS - 1); } }]; } },
  { label: 'Clipe', items: clipMenuItems },
  { label: 'OUTPUT', items: () => { const sc = state.screens[0], open = state.screens.some(s => s.win && !s.win.closed); return [
    { label: 'Desligada', check: !open, fn: closeOutputs },
    { label: 'Tela cheia', sub: () => displays.length ? displays.map(d => ({ label: d.label, check: open && sc.device === d.id, fn: () => { sc.device = d.id; sc.enabled = true; if (sc.win && !sc.win.closed) sc.win.close(); openOutputs(); } })) : [{ label: 'nenhum monitor listado', disabled: true }] },
    { label: 'Janela', check: open && sc.device === 'window', fn: () => { sc.device = 'window'; sc.enabled = true; if (sc.win && !sc.win.closed) sc.win.close(); openOutputs(); } },
    { label: 'Automático (projetor ligado)', check: open && sc.device === 'auto', fn: () => { sc.enabled = true; sc.voltaSaida = false; if (sc.win && !sc.win.closed) setScreenDevice(sc, 'auto'); else { sc.device = 'auto'; openOutputs(); } } }, '-',
    { label: 'Mostrar saídas (trazer para a frente)', disabled: !open, fn: () => openOutputs() },
    { label: 'Projetores…', fn: () => projectorWizard(false) },
    { label: 'Formato das saídas…', fn: () => saidasDialog() },
    { label: live.noAr ? 'Transmitir… (AO VIVO)' : 'Transmitir…', foraAlgo: false, disabled: !live.disponivel, fn: () => liveDialog(live) },
    { label: 'Avançada…', fn: () => ao.show() },
    { label: 'Automape… · em desenvolvimento', foraAlgo: true, fn: () => automape.open() }, '-',
    { label: 'Identificar telas', fn: () => { ao.identify(); if (!open) toast('Abra a saída para ver o nome em cada tela'); } },
    { label: 'Mostrar Test Card', check: !!state.testCard, fn: toggleTestCard },
    { label: 'Mostrar malha do Automape (área total de projeção)', foraAlgo: true, check: !!state.mesh, fn: () => ALGODAO ? fora('Automape') : setAutomapeGrid(!state.mesh) },
    { label: 'Webcam virtual (aparece como câmera no Meet e afins)', foraAlgo: true, check: !!(webcam && webcam.on), disabled: !(webcam && webcam.disponivel), fn: () => alternarWebcam() },
    { label: 'Instantâneo da composição (PNG)', fn: () => snapshot('comp') }]; } },
  { label: 'Atalhos', items: () => [{ label: 'Editar teclado', key: 'Ctrl+Shift+K', check: keymap.on, fn: () => keymap.toggle() }, { label: 'Atalhos fixos…', fn: () => shortcutsDialog(SHORTCUTS) }, { label: 'MIDI: APC40 mkII…', foraAlgo: true, fn: midiDialog }, { label: 'Usar a APC40', foraAlgo: true, check: apc.enabled, fn: () => apc.setEnabled(!apc.enabled) }] },
  { label: 'Ver', items: () => [
    { label: 'Laser · em desenvolvimento', foraAlgo: true, fn: () => laser.show() },
    { label: 'Saída avançada', fn: () => ao.show() }, '-',
    { label: 'FPS e estatísticas', check: !$('fpsBox').hidden, fn: () => { $('fpsBox').hidden = !$('fpsBox').hidden; } }, '-',
    { label: 'BPM', check: !$('bpmBar').hidden, fn: () => { $('bpmBar').hidden = !$('bpmBar').hidden; } },
    { label: 'Crossfader', check: !$('xfade').hidden, fn: () => { $('xfade').hidden = !$('xfade').hidden; } },
    { label: 'Decks', check: !$('decks').hidden, fn: () => { $('decks').hidden = !$('decks').hidden; } }, '-',
    { label: 'Painel Composição', fn: () => { panels.tab = 'comp'; panels.render(); } },
    { label: 'Painel Camada', fn: () => { panels.tab = 'layer'; panels.render(); } },
    { label: 'Painel Grupo', disabled: !state.groups.length, fn: () => { panels.tab = 'group'; panels.render(); } }, '-',
    ...[['files', 'Arquivos'], ['banco', 'Democracia'], ['comps', 'Composições'], ['fx', 'Efeitos'], ['src', 'Fontes'], ['rec', 'Gravar']].map(([t, n]) => ({ label: n, check: browser.tab === t, fn: () => browser.setTab(t) }))] },
];
const menubar = new Menubar($('menubar'), menuDefs);
if (ALGODAO) { document.body.classList.add('algodao'); const abaClaude = document.querySelector('#browserTabs [data-tab="claude"]'); if (abaClaude) abaClaude.hidden = true; const selo = el('span', 'algoSelo', 'Algodão-doce'); selo.dataset.help = 'Algodão-doce|O OpenLuz leve, para PC fraco com os 2 projetores: até 4 camadas, só efeitos leves, sem Prévia, sem IA, laser, Automape, conector, webcam virtual e APC40. Para voltar: OpenLuz › Reabrir no modo normal.'; $('menubar').after(selo); }
// ✎ Editar texto (plano 09-01): Aplicar troca o texto do clipe de uma vez (um Ctrl+Z volta tudo)
const textEditor = new EditorTexto({ clock: () => state.bpm, aplicar: (c, t) => { markUndo(); c.text = t; C.renderText(c); render(); } });
// T Texto e ◉ Câmera na barra (18-03, maquete do 18-01): clique põe na 1ª casa vazia da camada selecionada, já no ar;
// arrastar o botão até uma casa põe nela. O Texto abre o ✎ Editar texto; a Câmera pergunta qual (câmeras do PC e o celular).
function casaVazia(li) { const L = state.layers[li]; if (!L || L._algoFora) return -1; for (let c = 0; c < COLS; c++) if (!L.clips[c]) return c; return -1; }
async function botaoTexto(li, col) {
  markUndo(); const c = putText(li, col, null, 'cartaz'); trigger(li, col); render();
  try { await textEditor.abrir(c); } catch (e) { toast('Editor de texto: ' + e.message); }
}
async function botaoCamera(li, col) {
  let cams = []; try { cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); } catch { }
  const poe = async (cam) => { try { markUndo(); if (cam) await putCamera(li, col, cam); else await putPhone(li, col); if (state.layers[li].clips[col]) { trigger(li, col); state.sel = { l: li, c: col }; panels.tab = 'clip'; render(); } } catch (e) { toast('Câmera: ' + (e.message || e)); } };
  let dlg = null; const fechar = () => dlg && dlg.close();
  dlg = openDialog({ title: '◉ Câmera', width: 420, cls: 'camDlg',
    build: (body) => { body.appendChild(el('p', 'dtext', 'Qual câmera vai para a ' + state.layers[li].name + ', casa ' + (col + 1) + '?'));
      const lista = el('div', 'camEscolha');
      cams.forEach((d, i) => { const b = el('button', '', d.label || ('Câmera ' + (i + 1))); b.type = 'button'; b.onclick = () => { fechar(); poe({ id: d.deviceId, label: d.label || ('Câmera ' + (i + 1)) }); }; lista.appendChild(b); });
      if (D && D.phone) { const b = el('button', '', 'Celular (câmera)…'); b.type = 'button'; b.onclick = () => { fechar(); poe(null); }; lista.appendChild(b); }
      if (!lista.children.length) lista.appendChild(el('p', 'dtext', 'Nenhuma câmera encontrada.'));
      body.appendChild(lista); },
    buttons: [{ label: 'Cancelar' }] });
}
function botaoQuePoe(bt, rotulo, poe, nome) {
  let arr = null; const fant = el('div', 'poeFantasma', rotulo); fant.hidden = true; document.body.appendChild(fant);
  const alvo = (e) => { const a = document.elementFromPoint(e.clientX, e.clientY); return a && a.closest ? a.closest('#grid .cell') : null; };
  const limpa = () => { for (const x of document.querySelectorAll('#grid .cell.poeAlvo')) x.classList.remove('poeAlvo'); };
  bt.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; arr = { x: e.clientX, y: e.clientY, mexeu: false }; bt.setPointerCapture(e.pointerId); });
  bt.addEventListener('pointermove', (e) => { if (!arr) return; if (!arr.mexeu && Math.hypot(e.clientX - arr.x, e.clientY - arr.y) > 5) arr.mexeu = true;
    if (arr.mexeu) { fant.hidden = false; fant.style.left = e.clientX + 10 + 'px'; fant.style.top = e.clientY + 10 + 'px'; limpa(); const a = alvo(e); if (a) a.classList.add('poeAlvo'); } });
  const fim = (e, vale) => { if (!arr) return; const m = arr.mexeu; arr = null; fant.hidden = true; limpa(); if (!vale) return;
    if (m) { const a = alvo(e); if (!a) return; const li = +a.dataset.layer, col = +a.dataset.col; if (state.layers[li] && state.layers[li]._algoFora) { toast('Esta camada não aparece no Algodão-doce (limite de ' + ALGO_CAMADAS + ' camadas).', 4000); return; } poe(li, col); return; }
    const li = Math.max(0, Math.min(state.selLayer || 0, state.layers.length - 1)), col = casaVazia(li);
    if (col < 0) { toast('A ' + state.layers[li].name + ' não tem casa vazia: arraste ' + nome + ' para cima de uma casa, ou escolha outra camada clicando no nome dela.', 4500); return; }
    poe(li, col); };
  bt.addEventListener('pointerup', (e) => fim(e, true)); bt.addEventListener('pointercancel', (e) => fim(e, false));
}
botaoQuePoe($('btnTexto'), 'T texto', botaoTexto, 'o Texto'); botaoQuePoe($('btnCam'), '◉ câmera', botaoCamera, 'a Câmera');
const SHORTCUTS = [
  { combo: 'Ctrl+Z', keys: 'Ctrl+Z', what: 'Desfazer (a composição toda; Saída avançada, Laser e Automape desfazem o deles)', when: () => !ao.open && !laser.open, fn: undoComp },
  { combo: 'Ctrl+Y', keys: 'Ctrl+Y', what: 'Refazer', when: () => !ao.open && !laser.open, fn: redoComp },
  { combo: 'Ctrl+Shift+Z', keys: 'Ctrl+Shift+Z', what: 'Refazer', when: () => !ao.open && !laser.open, fn: redoComp },
  { combo: 'Ctrl+N', keys: 'Ctrl+N', what: 'Composição nova', fn: () => comps.newComp(true) },
  { combo: 'Ctrl+O', keys: 'Ctrl+O', what: 'Abrir composição (aba Composições)', fn: () => browser.setTab('comps') },
  { combo: 'Ctrl+S', keys: 'Ctrl+S', what: 'Salvar composição', sempre: true, fn: () => state.name ? comps.save(state.name) : (browser.setTab('comps'), browser.saveAs()) },
  { combo: 'Ctrl+Shift+S', keys: 'Ctrl+Shift+S', what: 'Salvar como…', fn: () => { browser.setTab('comps'); browser.saveAs(); } },
  { combo: 'Ctrl+Shift+C', keys: 'Ctrl+Shift+C', what: 'Configurações da composição', fn: settingsDialog },
  { combo: 'Ctrl+,', keys: 'Ctrl+,', what: 'Preferências', fn: preferencesDialog },
  { combo: 'Ctrl+X', keys: 'Ctrl+X', what: 'Recortar o clipe selecionado', fn: () => copyClip(true) },
  { combo: 'Ctrl+C', keys: 'Ctrl+C', what: 'Copiar o clipe selecionado', fn: () => copyClip(false) },
  { combo: 'Ctrl+V', keys: 'Ctrl+V', what: 'Colar na casa selecionada', fn: pasteClip },
  { combo: 'Delete', keys: 'Delete', what: 'Limpar a casa selecionada (ou as selecionadas)', fn: () => { const s = selectedCell(); if (s) limparSel(state.layers.indexOf(s.L), s.idx); } },
  { combo: 'Enter', keys: 'Enter', what: 'Disparar a casa selecionada', fn: () => { if (state.sel) trigger(state.sel.l, state.sel.c); } },
  { combo: 'Escape', keys: 'Esc', what: 'Tirar do ar a camada selecionada', when: () => !ao.open && !laser.open, fn: () => eject(selL()) },
  { combo: 'Ctrl+Q', keys: 'Ctrl+Q', what: 'Sair', sempre: true, fn: () => window.close() },
];
// com a Saída avançada, o Laser ou o editor de texto abertos, Delete, Enter, Ctrl+N, Ctrl+X/C/V e os outros atalhos da grade ficam de fora
// (antes, Delete na Saída avançada apagava o slice E o clipe selecionado na grade)
installShortcuts(SHORTCUTS, () => ao.open || laser.open || !!(textEditor && textEditor.open));

// ---------- divisórias ----------
(async () => {
  let prefs = {}; if (D) { try { prefs = await D.prefs.get(); } catch { } }
  if (prefs.recDir && !window.__recDir) recorder.c.dir = prefs.recDir; $('fpsBox').hidden = !prefs.showFps;
  let ja = !!prefs.airedOnce; try { ja = ja || localStorage.getItem('projJaPosNoAr') === '1'; } catch { }
  airedOnce = ja; firstHints();   // ajuda de primeira vez: só agora sei se a pessoa já pôs um clipe no ar neste computador
  initSplitters(prefs).onSave((sizes) => { if (D) D.prefs.get().then(p => D.prefs.set({ ...p, sizes })).catch(() => { }); });
})();

// ---------- laço de desenho ----------
// Um erro em qualquer etapa do quadro não pode parar o programa: vai para o registro (uma vez por mensagem a cada 10 s),
// avisa na tela (uma vez por minuto) e o próximo quadro é agendado do mesmo jeito.
const loopErros = new Map();
function loopErro(e, onde) {
  const msg = (onde ? onde + ': ' : '') + ((e && e.message) || String(e)), t = performance.now();
  if (t - (loopErros.get(msg) ?? -1e9) > 10000) { loopErros.set(msg, t); logW('quadro', msg + (e && e.stack ? ' | ' + e.stack : '')); }
  if (t - (loopErro.aviso ?? -1e9) > 60000) { loopErro.aviso = t; toast('Um erro ao desenhar foi registrado; a imagem pode falhar. Veja OpenLuz → Abrir o registro.'); }
}
// o <video> que guia a fase do desenho: o da camada visível mais de cima que está tocando pelo <video> (clipe comum, ou o
// preparado tocando a 1x para a frente, que usa o <video> escondido)
function videoGuia() {
  for (const L of state.layers) {
    if ((L.opacity ?? 1) <= 0 || L.bypass) continue; const c = liveClip(L); if (!c || c.kind !== 'video') continue;
    const v = c.player ? (c.player.live ? c.player.audio : null) : c.el;
    if (v && !v.paused && v.requestVideoFrameCallback) return v;
  }
  return null;
}
// conta os quadros que o <video> apresenta e mede o ritmo deles (quadros por segundo, janela de 1 s)
function vfcLiga(v) {
  if (v._vfc) return; v._vfc = true; v._vfN = 0;
  const cb = (t, m) => { v._vfN++; const f = m.presentedFrames;
    if (v._vfT0 == null || t - v._vfT0 > 1000) { if (v._vfT0 != null && t - v._vfT0 < 3000) v._vfRate = (f - v._vfF0) * 1000 / (t - v._vfT0); v._vfT0 = t; v._vfF0 = f; }
    v.requestVideoFrameCallback(cb); };
  v.requestVideoFrameCallback(cb);
}
function loop() {
  try { frame(); } catch (e) { loopErro(e); }
  requestAnimationFrame(loop);
}
function frame() {
  const now = performance.now() / 1000, dt = Math.min(0.1, now - (loop.last || now)); loop.last = now;
  advance(state.bpm, dt); tickBeat(); audio.tick(dt);
  if (state.bpm.micWanted && !audio.micAnalyser && !audio.micAsked) { audio.micAsked = true; audio.enableMic().then(ok => { if (!ok) toast(audio.err || 'Sem microfone'); }); }   // uma animação ouve o microfone (External FFT): liga uma vez
  segSobDemanda(now); iaTiraDaPlaca(now); if (!ALGODAO) seg.tick(state.layers, liveClip, now); if (seg.err && seg.err !== segErrShown) { segErrShown = seg.err; toast(seg.err); }
  if (now - (loop.apcAt || 0) > 0.2) { loop.apcAt = now; apc.refresh(); }
  for (const L of state.layers) if (L.prev && now - L.prev.t0 >= L.prev.dur) { if (L.clips[L.on] !== L.prev.clip) C.stopClip(L.prev.clip); L.prev = null; }
  // engrenagem do parâmetro: opacidade, velocidade, volume e Transform animados (camadas, clipes no ar e o clipe selecionado)
  { const animClip = (c, L) => { const r = applyAnims(c, state.bpm); applyAnims(c.transform, state.bpm); if (r & 1 && c.kind === 'video' && c.tr.sync !== 'bpm') C.setRate(c, layerSpeed(L)); if (r & 2) C.applyAudio(c); };
    for (const L of state.layers) { applyAnims(L, state.bpm); applyAnims(L.transform, state.bpm); const c = liveClip(L); if (c) animClip(c, L); }
    const s = selectedCell(); if (s && liveClip(s.L) !== s.clip) animClip(s.clip, s.L);
    applyAnims(engine.compTransform, state.bpm); for (const g of state.groups || []) applyAnims(g.transform, state.bpm); }
  // transporte dos vídeos no ar: entrada/saída, modo e direção
  for (const L of state.layers) { const sai = L.prev && L.prev.clip; if (sai && sai.kind === 'video' && sai !== liveClip(L)) C.tickTransport(sai, dt, layerSpeed(L)); }   // o que sai na transição continua andando
  for (const L of state.layers) { const c = liveClip(L); if (c && c.kind === 'video') { if (C.tickTransport(c, dt, layerSpeed(L))) { c.endedAt = now; if (c.tr.mode === 'onceclear') clearAfterOnce.push(L); } } }
  // o clipe só selecionado (prévia, fora do ar) também obedece ao transporte: ◀, entrada/saída e modo; o "limpa" não tira nada do ar
  { const s = selectedCell(); if (s && s.clip.kind === 'video' && liveClip(s.L) !== s.clip) C.tickTransport(s.clip, dt, layerSpeed(s.L)); }
  for (const L of clearAfterOnce.splice(0)) eject(state.layers.indexOf(L));   // Play Once & Clear: acabou, a camada sai do ar
  // A (volume da camada): o ganho de cada clipe que toca na camada segue o fader
  for (const L of state.layers) for (const c of [liveClip(L), L.prev && L.prev.clip]) if (c && c.gainNode && (c._lv !== (L.volume ?? 1) || c._mudo !== !!(c.audio.mute || c.audio.off))) { c._lv = L.volume ?? 1; audio.apply(c); }
  tickXfade(now); tickTransBars(now);
  panels.tick();
  // taxa de quadros da composição: desenha só quando passou 1/fps
  // Trava de fase (12-34): o <video> troca de quadro no ritmo dele e o laço, num monitor de 144 Hz, desenhava a cada 4 ou 5 batidas;
  // os dois padrões batiam e saía quadro repetido seguido de quadro pulado. Com um vídeo no ar num ritmo compatível com o da
  // composição (o mesmo, ou 2, 3, 4 vezes), o desenho sai na batida em que esse vídeo mostra quadro novo
  const per = 1 / state.settings.fps, desde = now - (loop.lastDraw || 0), guia = videoGuia(); globalThis.__motorQps = state.settings.fps;
  let k = 0; if (guia) { vfcLiga(guia); const r = (guia._vfRate || 0) * per, n = Math.round(r); if (n >= 1 && n <= 2 && Math.abs(r / n - 1) < 0.08) k = n; }   // 3× ou mais: o vídeo já troca quase a cada batida do monitor e a trava só derrubava os qps
  if (k) {
    if (loop.vfEl !== guia) { loop.vfEl = guia; loop.vfN = guia._vfN; }
    if (!((guia._vfN - loop.vfN >= k && desde >= per * 0.6) || desde >= per * 1.6)) { tickAutopilot(now); return; }
    loop.vfN = guia._vfN; loop.lastDraw = now;
  } else {
    if (desde < per - 0.0015) { tickAutopilot(now); return; }
    // o relógio dos quadros anda em passos de 1/fps (e não para o instante do desenho): 25 qps num monitor de 60 Hz dava 20 (12-29)
    loop.lastDraw = desde > 2 * per ? now : (loop.lastDraw || 0) + per; loop.vfEl = null;
  }
  loop.frames = (loop.frames || 0) + 1;
  // reprodutor próprio (ré, velocidade, Lízu fora do <video>): o quadro mostrado é o do instante da grade, não o do desenho
  { const jit = Math.max(0, Math.min(per, now - loop.lastDraw));
    for (const L of state.layers) { const c = liveClip(L), p = c && c.player; if (!p || !('ajuste' in p)) continue;
      const anda = (p.live && !p.ponte) || !c.tr.playing ? 0 : c.tr.dir < 0 ? -c.speed * layerSpeed(L) : p.playbackRate;
      const a = jit * anda; if (a !== p.ajuste) { p.ajuste = a; p.show(); } } }
  loop.total = (loop.total || 0) + 1;
  if (now - (loop.fpsAt || 0) >= 1) { if (!$('fpsBox').hidden) $('fpsBox').textContent = loop.frames + ' fps · ' + state.layers.filter(L => L.on >= 0).length + ' no ar · ' + COLS + ' colunas'; loop.qps = loop.frames; loop.frames = 0; loop.fpsAt = now; qpsMedido(); }
  { const s = previewCell(), tn = now; for (const L of state.layers) C.tickText(liveClip(L), tn); if (s && s.clip) C.tickText(s.clip, tn); }
  { const s = previewCell(); for (const L of state.layers) C.tick3d(liveClip(L), now); if (s && s.clip) C.tick3d(s.clip, now); }
  if (!ALGODAO) { const s = previewCell(), vis = new Set(state.layers.map(L => liveClip(L)).filter(Boolean)); if (s && s.clip) vis.add(s.clip); for (const c of vis) tickFace(c, now, engine, state.bpm, engine.W / engine.H); }   // Seguir rosto: pede quadros ao detector e anda o recorte   // modelo 3D: a cena anda e é desenhada uma vez por quadro   // Text Animator: valores animados chegando a cada pedaço com atraso
  if (!ALGODAO) tickAdesivos(engine);   // Adesivos (21-02): pede quadros ao detector e monta os PNGs nos pontos
  // espelho do laser: o desenho do LaserCube vai para a projeção
  { const s = previewCell(); for (const L of state.layers) { const c = liveClip(L); for (const m of [c, s && s.clip]) if (m && m.kind === 'lasermirror' && m.paintedAt !== now) { m.paintedAt = now; paintScan(m.el.getContext('2d'), 1080, 1080, laser.scanNow(now), false); m.rev++; } } }
  engine.selLayerId = (state.layers[state.selLayer] || {}).id ?? null; engine.selGroupId = state.selGroup ?? null;   // fontes de slice "Camada selecionada" e "Grupo selecionado"
  engine.render(state.layers, engine.neededLayers(state.screens), now);
  if (window.__tap) try { window.__tap(engine, now); } catch { }   // só testes (tools/estresse): lê a composição deste quadro
  webcam.tick();
  // monitor e prévia são cópias de 1080p: com saídas abertas (e sem gravar), o monitor vai a cada 2 quadros e a prévia a cada 3
  const nOut = state.screens.filter(sc => sc.win && !sc.win.closed).length, gravando = recorder.state === 'recording' || live.noAr;   // a live (15-02) copia o monitor: ele vai todo quadro
  if (!nOut || gravando || loop.frames % 2 === 0) { if (state.testCard) engine.cardToCanvas(); engine.blit(monCtx); }   // Test Card ligado: o quadro Composição mostra o test card, como as saídas (pedido de 2026-11-16)
  thumbSources();
  const pc = previewCell();
  // a Prévia é desenhada para o quadro dela (a cada 3 quadros com saída aberta) e, todo quadro, quando um slice a usa como fonte
  const pvQuadro = prevCanvas.isConnected && (!nOut || loop.frames % 3 === 0), pvFonte = engine.need && engine.need.preview;
  engine.prevValid = false;
  if (pc && pc.clip.kind !== 'laser' && (pvQuadro || pvFonte)) {
    const marca = pvQuadro && marcaNaPrevia(pc.clip); if (marca) engine.noCropId = pc.clip.id;   // Prévia com marcação: a imagem inteira, com o rosto e o recorte por cima
    try { engine.previewLayer(pc.L, pc.idx); engine.prevValid = true; } finally { engine.noCropId = null; }
    if (pvQuadro) { engine.blit(prevCtx); if (marca) desenharMarca(prevCtx, pc.clip, engine, prevCanvas.width, prevCanvas.height); }
  }
  // telas que outro slice usa como fonte vão primeiro e são desenhadas mesmo fechadas (sem copiar para janela nenhuma)
  const pedidas = engine.need ? engine.need.screens : new Set(), ordem = pedidas.size ? [...state.screens].sort((a, b) => pedidas.has(b.uid) - pedidas.has(a.uid)) : state.screens;
  for (const sc of ordem) {
    const open = sc.win && !sc.win.closed, vista = open || (ao.open && ao.curScreen() === sc) || recorder.tela === sc || live.tela === sc;   // a tela que está sendo gravada é desenhada mesmo com a saída fechada
    if (!vista && !(pedidas.has(sc.uid) && sc.enabled)) continue;
    try { if (vista) screenCanvas(sc); engine.renderScreen(sc, state.layers, state.screens); if (vista) engine.blit(sc.ctx, sc.w, sc.h); }
    catch (e) { loopErro(e, 'tela ' + (sc.name || sc.id)); }   // o erro de uma tela não tira as outras do ar
  }
  try { ao.frame(); } catch (e) { loopErro(e, 'Saída avançada'); }
  // montagem dos projetores (12-25), só na Prévia desde o 12-33 (a Composição fica reta): o clipe da Prévia pelos slices, ou, com ela vazia, o que está no ar
  const pvVazia = !pc && !previewPath;
  if (!ALGODAO && (pvVazia ? (!nOut || loop.frames % 3 === 0) : pvQuadro)) try { const m = montQuadro('prevScr', pvVazia || previaMontavel(pc), pvVazia); if (m) pvVazia ? montNoAr(m) : montPrevia(m, !!pc); } catch (e) { loopErro(e, 'Prévia nos projetores'); }
  // as montagens desenham telas na placa: no fim do quadro o motor volta a mostrar a composição
  if (montSujou) { montSujou = false; engine.copyTo(engine.comp.t, engine.W, engine.H); }
  if (live.noAr || live.previa) try { live.quadro(); } catch (e) { loopErro(e, 'live'); }   // quadro pronto: a live leva este (15-02)
  tickAutopilot(now);
}
const webcam = new WebcamOut(engine, D);
if (D) D.prefs.get().then(p => { if (p && p.saidas) aplicaSaidas(p.saidas); }).catch(() => { });
// um processo nativo morreu: cada peça solta o que esperava e se refaz; a webcam avisa, porque ela para de verdade
if (D && D.onNativoSaiu) D.onNativoSaiu((qual) => {
  if (qual === 'seg') seg.nativoSaiu();
  else if (qual === 'face') rostoSaiu();
  else if (qual === 'webcam' && webcam.nativoSaiu()) toast('A webcam virtual parou. Ligue de novo em OUTPUT › Webcam virtual.');
});
buildBpmBar();
loop();
marcaLimpo();

render();

// Webcam virtual pela câmera do OBS: liga e desliga pelo menu OUTPUT; o que impede de ligar vira um aviso, sem mexer no resto do programa
async function alternarWebcam() {
  if (ALGODAO) return fora('Webcam virtual');
  if (webcam.on) { await webcam.desligar(); toast('Webcam virtual desligada'); return; }
  const r = await webcam.ligar();
  if (r.ok) { toast('Webcam virtual ligada: escolha "OBS Virtual Camera" no programa de vídeo'); return; }
  const aviso = { 'sem-obs': ['A webcam virtual usa a câmera do OBS Studio, que não está instalado neste computador. Instale o OBS (é de graça) e tente de novo; ele não precisa ficar aberto.', true],
    ocupada: ['A câmera virtual já está em uso. Se o OBS estiver aberto com "Iniciar câmera virtual" ligado, desligue lá e tente de novo.', false],
    nativo: ['Não deu para ligar a webcam virtual neste computador. ' + (r.erro || ''), false] }[r.motivo] || ['Não deu para ligar a webcam virtual.', false];
  openDialog({ title: 'Webcam virtual', width: 460, buttons: [...(aviso[1] && D && D.webcamObsSite ? [{ label: 'Baixar o OBS', fn: () => D.webcamObsSite() }] : []), { label: 'Fechar', primary: true }], build: (body) => { body.appendChild(el('p', 'dtext', aviso[0])); } });
}
// usado pelo teste automático (tools/selftest-main.js); não é interface de usuário
// sliders Aqua: o trilho nativo não tem "enchimento", então a variável --p (posição, em %) é mantida aqui para todos os input[type=range]
// (os valores também mudam por código, sem evento: por isso a conferência periódica)
function aquaSliders() { const sync = () => { for (const r of document.querySelectorAll('input[type=range]')) { const mn = +r.min || 0, mx = r.max === '' ? 100 : +r.max, p = mx > mn ? Math.max(0, Math.min(1, (+r.value - mn) / (mx - mn))) * 100 : 0, v = p.toFixed(1) + '%'; if (r.style.getPropertyValue('--p') !== v) r.style.setProperty('--p', v); } }; addEventListener('input', sync, true); setInterval(sync, 120); sync(); }
aquaSliders();
window.projecionista = { renderProjView, putCamera, putTextoRiso, putTextoEstilo, ESTILOS_CARTAZ, conectorDialog, saidasDialog, aplicaSaidas, get saidas() { return saidas; }, loopQps: () => loop.qps, iaDialog, putIaGen, iaTrocarImagem, get textEditor() { return textEditor; }, webcam, alternarWebcam, keymap, putPhone, frames: () => loop.total || 0, undo: undoComp, redo: redoComp, markUndo, hist, recordingToClip, automape, setAutomapeGrid, automapeGridOn, menubar, settingsDialog, applySettings, insertColumn, removeColumn, duplicateColumn, insertLayer, duplicateLayer, removeLayer, copyClip, pasteClip, toggleTestCard, addDeck, switchDeck, removeDeck, duplicateDeck, newGroup, setLayerGroup, removeGroup, duplicateGroup, addLayerToGroup, fadeTo, bpm: state.bpm, tapBpm: (t) => tap(state.bpm, t), pending: () => pending.length, apc, stepClip, EFFECTS, audio, mkAudioFx, seg, applyProjectors, projectorWizard, autosave, cols: () => COLS, state, engine, putFiles, putSource, putText, putPath, prepareClip, trigger, eject, triggerColumn, moveClip, clearCell, render, ao, M, C, laser, putLaserClip, panels, browser, recorder, comps,
  probe: (pts) => engine.probe(state.layers, pts),
  probeScreen: (sc, pts) => engine.probeScreen(sc, state.layers, state.screens, pts),
  serialize: () => serializeComposition(state, laser, COLS), load: loadComposition, reset: resetComposition,
  askClose, clipMenuItems,
  screens: () => state.screens, setScreens, openOutputs, closeOutputs, displays: () => displays, setDisplaysTeste: (d) => { displays = d; renderProjView(); }, /* 12-22: a bateria monta arranjos de monitores */ outWins: () => state.screens.map(sc => sc.win).filter(w => w && !w.closed) };
projPronto = true; renderProjView();
if (!ALGODAO) ligaConector(window.projecionista, D);   // conector para IAs (Fase 16): as ferramentas ficam prontas; o servidor só liga se a pessoa ligar   // vista Projetores: agora ao, recorder e o laço já existem
// depois de "Reabrir no modo …": abre a composição que estava aberta
{ let n = null; try { n = localStorage.getItem('projReabrir'); localStorage.removeItem('projReabrir'); } catch { } if (n && D) setTimeout(() => comps.open(n, false), 600); }
if (ALGODAO) engine.foraFx = PESADOS;
