// Divisórias arrastáveis entre as caixas da janela, como no Resolume. Cada divisória muda uma
// variável CSS da página; os tamanhos são lembrados nas preferências.
const VARS = {
  splitMon: { v: '--monW', axis: 'x', from: 'right', min: 220, max: 900 },     // grade | monitores
  splitBot: { v: '--botH', axis: 'y', from: 'bottom', min: 120, max: 700 },   // meio | rodapé
  splitL: { v: '--leftW', axis: 'x', from: 'left', min: 200, max: 800 },     // Composição/Camada | Clipe
  splitR: { v: '--rightW', axis: 'x', from: 'right', min: 220, max: 900 },   // Clipe | navegador
  // 12-22: dentro da coluna da direita, medidas pela própria caixa e não pela borda da janela
  splitPrev: { v: '--parCima', rel: 'par' },   // Composição / Prévia: fração da altura (0,2 a 0,8), guardada como número
};
// valor guardado → variável CSS
function aplica(root, id, val) {
  if (id === 'splitPrev') { root.style.setProperty('--parCima', (val / (1 - val)).toFixed(4) + 'fr'); return; }
  root.style.setProperty(VARS[id].v, val + 'px');
}
function limpa(root, id) { root.style.removeProperty(VARS[id].v); }
// posição do mouse → valor (px ou fração)
function mede(id, cfg, ev) {
  if (id === 'splitPrev') {
    const r = document.querySelector('#mons .par').getBoundingClientRect();
    return Math.round(Math.max(0.2, Math.min(0.8, (ev.clientY - r.top) / Math.max(1, r.height))) * 1000) / 1000;
  }
  let px;
  if (cfg.axis === 'x') px = cfg.from === 'left' ? ev.clientX : innerWidth - ev.clientX;
  else px = innerHeight - ev.clientY;
  return Math.round(Math.max(cfg.min, Math.min(cfg.max, px)));
}
export function initSplitters(prefs) {
  const root = document.documentElement, sizes = Object.assign({}, prefs && prefs.sizes || {});
  for (const id in VARS) if (sizes[id]) aplica(root, id, sizes[id]);
  let save = null;
  for (const id in VARS) {
    const d = document.getElementById(id), cfg = VARS[id]; if (!d) continue;
    d.addEventListener('pointerdown', (e) => {
      e.preventDefault(); d.setPointerCapture(e.pointerId); d.classList.add('drag');
      const move = (ev) => {
        const val = mede(id, cfg, ev);
        aplica(root, id, val); sizes[id] = val;
        dispatchEvent(new Event('resize'));
      };
      const up = () => { d.removeEventListener('pointermove', move); d.removeEventListener('pointerup', up); d.classList.remove('drag'); if (save) save(sizes); };
      d.addEventListener('pointermove', move); d.addEventListener('pointerup', up);
    });
    d.addEventListener('dblclick', () => { limpa(root, id); delete sizes[id]; dispatchEvent(new Event('resize')); if (save) save(sizes); });
  }
  return { onSave: (fn) => { save = fn; } };
}
