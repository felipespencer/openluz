// Efeito Adesivos (plano 21-02; pedido do Felipe em 2026-12-11; maquete adesivos-camera-mockup.html aprovada "como efeito").
// PNGs presos na cara, nos olhos, na boca, no nariz ou nas mãos de quem aparece na imagem que chega ao efeito.
//  - Os pontos vêm do processo do rosto (face-native.js): os 5 do YuNet e as mãos (maos-native.js), pela porta do Seguir rosto
//    (portaPontos). O motor lê a entrada do efeito pela placa sem esperar (engine.adesivosPass, f._adPedir → f._adRd).
//  - Aqui: escolhe o rosto e as mãos, alisa com o filtro 1€ (como o Seguir rosto), e monta f._adItens, que o motor desenha.
//  - f.adesivos: [{ id, nome, arq ('exemplo:oculos.png' ou caminho do disco), preso, tam, dx, dy, giro, opa, gira (1/0),
//    perde (0 some devagar, 1 some na hora, 2 fica parado), visivel }], de cima (na frente) para baixo.
import { portaPontos } from './face.js';
import { mediaUrl } from './clips.js';

export const LUGARES = [['cara', 'Cara'], ['olhoE', 'Olho esq.'], ['olhoD', 'Olho dir.'], ['olhos', 'Os dois olhos'], ['boca', 'Boca'], ['nariz', 'Nariz'], ['maoE', 'Mão esq.'], ['maoD', 'Mão dir.']];
export const NOME_LUGAR = Object.fromEntries(LUGARES);
// os desenhos da maquete, gerados em PNG por tools/adesivos/gera-exemplos.mjs
export const EXEMPLOS = [
  { nome: 'Óculos', arq: 'oculos.png', preso: 'olhos', tam: 1, dy: 0 },
  { nome: 'Bigode', arq: 'bigode.png', preso: 'boca', tam: 1, dy: 0.35 },
  { nome: 'Chapéu', arq: 'chapeu.png', preso: 'cara', tam: 1, dy: 0.85 },
  { nome: 'Coração', arq: 'coracao.png', preso: 'olhoE', tam: 1, dy: 0 },
  { nome: 'Estrela', arq: 'estrela.png', preso: 'maoD', tam: 1, dy: 0.2 },
  { nome: 'Língua', arq: 'lingua.png', preso: 'boca', tam: 0.8, dy: -0.4 },
];
let seq = 0;
export const novoAdesivo = (o) => ({ id: Date.now().toString(36) + '-' + (++seq), nome: o.nome || 'PNG', arq: o.arq, preso: o.preso || 'cara', tam: o.tam ?? 1, dx: 0, dy: o.dy ?? 0, giro: 0, opa: 1, gira: 1, perde: 0, visivel: true });
export const doExemplo = (e) => novoAdesivo({ ...e, arq: 'exemplo:' + e.arq });

// ---------- imagens (uma por arquivo; o motor sobe cada uma para a placa uma vez) ----------
const imgs = new Map();
export const urlDe = (arq) => arq.startsWith('exemplo:') ? new URL('./adesivos/' + arq.slice(8), import.meta.url).href : mediaUrl(arq);
export function imagemDe(arq) {
  let r = imgs.get(arq);
  if (!r) { const img = new Image(); r = { img, ok: null }; img.onload = () => { r.ok = true; }; img.onerror = () => { r.ok = false; }; img.src = urlDe(arq); imgs.set(arq, r); }
  return r;
}
// ponto verde para "Mostrar os pontos achados"
let pontoImg = null;
function ponto() { if (!pontoImg) { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.fillStyle = '#5fd38a'; g.beginPath(); g.arc(16, 16, 13, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = '#0b3'; g.stroke(); pontoImg = new Image(); pontoImg.src = c.toDataURL(); } return pontoImg; }

// ---------- conversa com o processo nativo ----------
export const stats = { ms: 0, porSeg: 0, n: 0, t0: 0, err: '' };
const espera = new Map(); let nId = 1;
const mem = new WeakMap(); const M = (f) => { let m = mem.get(f); if (!m) { m = { anc: {}, filt: {}, alfa: {} }; mem.set(f, m); } return m; };
function ouvir(m) {
  const f = espera.get(m.id); espera.delete(m.id); if (!f) return; const S = M(f); S.busy = false;
  if (m.type === 'pontos') { S.res = { faces: m.faces || [], maos: m.maos || [], t: performance.now() }; stats.ms += (m.ms - stats.ms) * 0.2; stats.n++; stats.err = ''; }
  else stats.err = m.msg || 'erro';
}
const querMaos = (f) => (f.adesivos || []).some(a => a.visivel !== false && (a.preso === 'maoE' || a.preso === 'maoD'));

// filtro 1€ (o mesmo do Seguir rosto)
class UmEuro { constructor() { this.x = null; this.dx = 0; } passo(v, dt, minCut, beta) { if (this.x == null) { this.x = v; return v; } const a = (c) => { const r = 2 * Math.PI * c * dt; return r / (r + 1); }; const dv = (v - this.x) / dt; this.dx += a(1) * (dv - this.dx); const cut = minCut + beta * Math.abs(this.dx); this.x += a(cut) * (v - this.x); return this.x; } }
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

// os pontos achados agora → âncoras { x, y, w, a } em pixels da entrada do efeito (y para baixo; a em radianos, horário)
function ancoras(res, W, H, lado) {
  const A = {}; if (!res) return A;
  const P = ([x, y]) => [x * W, y * H];
  const f = res.faces.slice().sort((a, b) => b.w * b.h - a.w * a.h)[0];
  if (f && f.kps) {
    const k = f.kps.map(P), [e0, e1, no, m0, m1] = k;   // e0 é o olho que aparece à esquerda na imagem (o direito da pessoa, sem espelho)
    const roll = Math.atan2(e1[1] - e0[1], e1[0] - e0[0]), ed = dist(e0, e1);
    A.cara = { x: (f.x + f.w / 2) * W, y: (f.y + f.h / 2) * H, w: f.w * W, a: roll };
    A.olhos = { x: (e0[0] + e1[0]) / 2, y: (e0[1] + e1[1]) / 2, w: ed * 2.3, a: roll };
    const [oD, oE] = lado ? [e1, e0] : [e0, e1];   // "Como na imagem": esquerdo é o da esquerda da imagem
    A.olhoD = { x: oD[0], y: oD[1], w: ed * 0.7, a: roll }; A.olhoE = { x: oE[0], y: oE[1], w: ed * 0.7, a: roll };
    A.nariz = { x: no[0], y: no[1], w: ed * 0.55, a: roll };
    A.boca = { x: (m0[0] + m1[0]) / 2, y: (m0[1] + m1[1]) / 2, w: Math.max(dist(m0, m1) * 1.35, ed * 0.6), a: roll };
  }
  // mãos: lado > 0,5 é a direita da pessoa (sem espelho, conferido no vídeo de prova); duas com o mesmo lado: a mais certa decide
  const hs = res.maos.slice().sort((a, b) => b.sc - a.sc).slice(0, 2);
  const anc = (h) => { const p = h.pts.map(P), c = [0, 5, 9, 13, 17].reduce((s, i) => [s[0] + p[i][0] / 5, s[1] + p[i][1] / 5], [0, 0]); return { x: c[0], y: c[1], w: dist(p[0], p[9]) * 1.6, a: Math.atan2(p[9][1] - p[0][1], p[9][0] - p[0][0]) + Math.PI / 2, pts: p }; };
  if (hs.length) {
    const dir0 = hs[0].lado > 0.5, nome = (d) => (d !== !!lado) ? 'maoD' : 'maoE';   // lado 1: a direita da pessoa aparece à esquerda da imagem
    A[nome(dir0)] = anc(hs[0]); if (hs[1]) A[nome(!dir0)] = anc(hs[1]);
  }
  return A;
}

// ---------- a cada quadro ----------
export function tickAdesivos(engine) {
  const vistos = engine.adVistos; if (!vistos || !vistos.size) return;
  const t = performance.now();
  if (t - (stats.t0 || 0) > 1000) { stats.porSeg = stats.n / ((t - (stats.t0 || t)) / 1000 || 1); stats.n = 0; stats.t0 = t; }
  for (const [f, quando] of vistos) {
    if (t - quando > 1000) { vistos.delete(f); continue; }
    const S = M(f), porta = portaPontos(ouvir);
    if (f._adRd) {
      const buf = engine.pollReadClipFrame(f._adRd);
      if (buf) { const r = f._adRd; f._adRd = null; if (porta) { const id = 'a' + (nId++); espera.set(id, f); S.busy = true; S.sent = t; porta.postMessage({ type: 'pontos', id, rgba: buf, W: r.w, H: r.h, maos: querMaos(f) }); } }
    } else if (porta && !S.busy && !f._adPedir && t - (S.ask || 0) > 30) { S.ask = t; f._adPedir = true; }
    if (S.busy && t - (S.sent || 0) > 2000) S.busy = false;   // resposta perdida: pede de novo
    monta(f, S, t);
  }
}

function monta(f, S, t) {
  const [W, H] = f._adWH || [1920, 1080], lado = Math.round((f.params && f.params.lado) || 0);
  const novo = S.res && S.res.t !== S.usado ? S.res : null; if (novo) S.usado = novo.t;
  const velho = !S.res || t - S.res.t > 400;
  if (novo || velho) {
    const A = velho ? {} : ancoras(novo, W, H, lado), dt = Math.max(1 / 120, Math.min(0.2, (t - (S.tAnc || t)) / 1000 || 1 / 30)); S.tAnc = t;
    for (const [k] of LUGARES) {
      const a = A[k], ant = S.anc[k];
      if (!a) { if (ant) ant.perdido = ant.perdido || t; continue; }
      const F = S.filt[k] || (S.filt[k] = { x: new UmEuro(), y: new UmEuro(), w: new UmEuro(), a: new UmEuro() });
      if (ant && ant.perdido && t - ant.perdido > 500) { for (const q of Object.values(F)) q.x = null; }   // voltou depois de sumir: não desliza do lugar velho
      let ang = a.a; if (ant) ang += Math.round((ant.a - ang) / (2 * Math.PI)) * 2 * Math.PI;   // giro contínuo, sem pular de -180 para 180
      const b = 1000 / W;
      S.anc[k] = { x: F.x.passo(a.x, dt, 1.5, 0.01 * b), y: F.y.passo(a.y, dt, 1.5, 0.01 * b), w: F.w.passo(a.w, dt, 1.0, 0.005 * b), a: F.a.passo(ang, dt, 1.5, 0.3), perdido: 0, pts: a.pts };
    }
  }
  const itens = [];
  const lista = f.adesivos || [];
  for (let i = lista.length - 1; i >= 0; i--) {   // de baixo para cima: o primeiro da lista é desenhado por último (na frente)
    const ad = lista[i]; if (ad.visivel === false) continue;
    const r = imagemDe(ad.arq); const a = S.anc[ad.preso];
    let al = S.alfa[ad.id] ?? 0;
    const sumiu = !a || (a.perdido && t - a.perdido > 120), perde = ad.perde | 0;
    if (!sumiu) al = Math.min(1, al + 0.2); else if (perde === 1 || !a) al = 0; else if (perde === 0) al = Math.max(0, al - 0.06);
    S.alfa[ad.id] = al;
    if (!a || !(al > 0) || r.ok === false) continue;
    const base = ad.gira === 0 || ad.gira === '0' ? 0 : a.a, ox = (ad.dx || 0) * a.w, oy = -(ad.dy || 0) * a.w;
    const cx = a.x + ox * Math.cos(base) - oy * Math.sin(base), cy = a.y + ox * Math.sin(base) + oy * Math.cos(base);
    itens.push({ img: r.img, x: cx / W, y: cy / H, w: a.w * (ad.tam ?? 1) / W, ang: base + (ad.giro || 0) * Math.PI / 180, a: (ad.opa ?? 1) * al });
  }
  if (f.params && f.params.marca >= 0.5) {   // pontos achados por cima de tudo
    const pi = ponto(), d = 10 / W;
    for (const k of ['olhoE', 'olhoD', 'nariz', 'boca']) { const a = S.anc[k]; if (a && !a.perdido) itens.push({ img: pi, x: a.x / W, y: a.y / H, w: d, ang: 0, a: 1 }); }
    for (const k of ['maoE', 'maoD']) { const a = S.anc[k]; if (a && !a.perdido && a.pts) for (const p of a.pts) itens.push({ img: pi, x: p[0] / W, y: p[1] / H, w: d * 0.7, ang: 0, a: 1 }); }
  }
  f._adItens = itens;
  f._adInfo = { rostos: S.res ? S.res.faces.length : 0, maos: S.res ? S.res.maos.length : 0, lugares: Object.keys(S.anc).filter(k => !S.anc[k].perdido), anc: S.anc };
}
