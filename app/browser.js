// O painel de navegação da direita, como no Resolume: Arquivos · Composições · Efeitos ·
// Fontes · Gravar, com a caixa de ajuda embaixo.
import { el, ICON } from './panel.js';
import { confirmBox } from './menus.js';
import { EFFECTS, PESADOS } from './effects.js';
import { AUDIO_FX } from './audio.js';
import { SOURCES } from './sources.js';
import { isVideoName, isImageName, is3dName, mediaUrl } from './clips.js';
import { isPrepared } from './player.js';

const $ = (id) => document.getElementById(id);
const fmtDate = (ms) => { const d = new Date(ms); return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };

export class Browser {
  // ctx: { desktop (ponte ou null), toast, setDrag(d), preview(path|null), putInSelection(d), addEffectToSelection(id), comps:{save(name), saveAs(name), open(name), newComp(), current()}, recorder }
  constructor(ctx) {
    this.c = ctx; this.tab = 'files'; this.dir = ''; this.roots = []; this.favs = []; this.search = ''; this.listing = null; this.favFx = []; this.cameras = []; this.compList = [];
    $('browserTabs').onclick = (e) => { const t = e.target.closest('[data-tab]'); if (t) this.setTab(t.dataset.tab); };
    $('browserPan').addEventListener('mouseover', (e) => { const h = e.target.closest('[data-help]'); if (!h) return; const [t, b] = h.dataset.help.split('|'); $('browserHelp').querySelector('.hh').textContent = t; $('browserHelp').querySelector('.hb').textContent = b || ''; });
    this.init();
  }
  async init() {
    // câmera ligada ou tirada com a aba Fontes aberta: a lista se refaz sozinha
    try { navigator.mediaDevices.addEventListener('devicechange', () => { if (this.tab === 'src') this.render(); }); } catch { }
    const D = this.c.desktop;
    if (D) {
      try { this.roots = await D.fs.roots(); } catch { }
      try { const p = await D.prefs.get(); this.favs = p.favorites || []; this.favFx = p.favFx || []; this.dir = p.lastDir || (this.roots[0] && this.roots[0].path) || ''; } catch { }
    }
    this.render();
  }
  setTab(t) { this.tab = t; this.render(); }
  // grava só o que é desta aba, por cima do que já está guardado (o processo principal grava o objeto inteiro: sem mesclar, as outras preferências sumiam)
  savePrefs() { const P = this.c.desktop && this.c.desktop.prefs; if (!P) return; return P.get().then(p => P.set({ ...(p || {}), favorites: this.favs, favFx: this.favFx, lastDir: this.dir })).catch(() => { }); }
  render() {
    $('browserTabs').querySelectorAll('[data-tab]').forEach(t => t.classList.toggle('on', t.dataset.tab === this.tab));
    const P = $('browserPan'); P.textContent = ''; P.className = 'pbody browser ' + this.tab;
    ({ files: () => this.renderFiles(P), banco: () => this.renderBanco(P), comps: () => this.renderComps(P), fx: () => this.renderFx(P), src: () => this.renderSrc(P), rec: () => this.renderRec(P), claude: () => this.renderClaude(P) })[this.tab]();
  }
  searchBox(P, help) {
    const s = el('input', 'search'); s.type = 'search'; s.placeholder = 'Buscar'; s.value = this.search; s.dataset.help = help || 'Buscar|Filtra a lista pelo nome.';
    s.oninput = () => { this.search = s.value; this.render(); const n = $('browserPan').querySelector('input.search'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } };
    s.onkeydown = (e) => e.stopPropagation(); P.appendChild(s);
  }
  match(name) { return !this.search || name.toLowerCase().includes(this.search.toLowerCase()); }
  // ---------- Arquivos ----------
  async renderFiles(P) {
    const D = this.c.desktop;
    if (!D) { P.appendChild(el('div', 'vazio', 'O navegador de arquivos precisa do programa instalado.')); return; }
    const bar = el('div', 'fbar');
    const up = el('button', 'ib'); up.innerHTML = '⬆'; up.title = 'Pasta de cima'; up.dataset.help = 'Pasta de cima|Sobe um nível.'; up.onclick = () => { const p = this.dir.replace(/[\\/]+$/, '').split(/[\\/]/); p.pop(); const parent = p.join('\\') + (p.length === 1 ? '\\' : ''); if (parent) this.go(parent); };
    const sel = el('select'); sel.dataset.help = 'Pastas|Pastas principais e favoritas.';
    const opts = [...this.roots.map(r => [r.path, r.name]), ...this.favs.map(f => [f, '♥ ' + f])];
    if (this.dir && !opts.some(o => o[0] === this.dir)) opts.unshift([this.dir, this.dir]);
    for (const [v, t] of opts) { const o = el('option', '', t); o.value = v; sel.appendChild(o); } sel.value = this.dir;
    sel.onchange = () => this.go(sel.value);
    const fav = el('button', 'ib' + (this.favs.includes(this.dir) ? ' on' : '')); fav.innerHTML = ICON.heart; fav.title = 'Favorita'; fav.dataset.help = 'Favorita|Guarda esta pasta na lista.';
    fav.onclick = () => { if (this.favs.includes(this.dir)) this.favs = this.favs.filter(f => f !== this.dir); else this.favs.push(this.dir); this.savePrefs(); this.render(); };
    bar.append(up, sel, fav); P.appendChild(bar);
    this.searchBox(P, 'Buscar|Filtra os arquivos desta pasta.');
    const list = el('div', 'flist'); P.appendChild(list);
    let L = this.listing;
    if (!L || L.dir !== this.dir) { try { L = this.listing = await D.fs.list(this.dir); } catch (e) { list.appendChild(el('div', 'vazio', 'Não consegui abrir: ' + e.message)); return; } }
    if (L.dir !== this.dir) return;
    for (const d of L.dirs) { if (!this.match(d.name)) continue; const r = el('div', 'item dir'); r.dataset.help = 'Pasta|Clique para entrar.'; r.innerHTML = '<i>▸</i><b>📁</b>'; r.appendChild(el('span', '', d.name)); r.onclick = () => this.go(d.path); list.appendChild(r); }
    for (const f of L.files) {
      if (!this.match(f.name)) continue;
      const r = el('div', 'item file'); r.draggable = true; r.dataset.help = f.name + '|Arraste para uma casa da grade. Duplo clique mostra na prévia.';
      const ic = el('i', 'th'); if (isImageName(f.name)) ic.style.backgroundImage = 'url("' + mediaUrl(f.path) + '")'; else if (isVideoName(f.name)) ic.textContent = '▶'; else if (is3dName(f.name)) { ic.textContent = '◆'; ic.style.color = '#6fb3ff'; } else ic.textContent = '✎';
      r.append(ic, el('span', '', f.name), el('small', '', f.size > 1e6 ? (f.size / 1e6).toFixed(1) + ' MB' : Math.round(f.size / 1e3) + ' kB'));
      if (isVideoName(f.name) && !isPrepared(f.name) && this.c.prepareFile) {   // H.264 todo intra ao lado do original
        const prog = this.c.preparingFile(f.path);
        const b = el('button', 'ib prep', prog != null ? Math.round(prog * 100) + ' %' : '⚙'); b.title = 'Preparar'; b.dataset.help = 'Preparar|Converte para H.264 com todos os quadros chave (como o DXV do Resolume): ré, pulo e esfregar lisos. Cria ' + f.name.replace(/\.[^.]+$/, '') + '.proj.mp4 nesta pasta.';
        b.onclick = (e) => { e.stopPropagation(); if (prog == null) this.c.prepareFile(f.path); }; b.draggable = false; r.appendChild(b);
      }
      r.ondragstart = (e) => { e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', f.path); this.c.setDrag({ path: f.path, name: f.name }); };
      r.ondragend = () => this.c.setDrag(null);
      r.ondblclick = () => this.c.preview(f.path, f.name);
      r.onclick = () => { list.querySelectorAll('.sel').forEach(x => x.classList.remove('sel')); r.classList.add('sel'); };
      list.appendChild(r);
    }
    if (!list.children.length) list.appendChild(el('div', 'vazio', 'Nenhum vídeo, imagem ou SVG aqui.'));
  }
  go(dir) { this.dir = dir; this.search = ''; this.savePrefs(); this.render(); }
  // ---------- Democracia (19-02): banco de imagens no GitHub que todo mundo recebe ----------
  // A lista vem do processo principal (guardada para abrir sem internet). "Novo" = o que a pessoa nunca tinha visto até
  // esta abertura do programa; baixar o item também tira o selo. O arquivo só baixa quando vai para a grade (app.js dropInto).
  async bancoCarrega(forca) {
    const D = this.c.desktop; if (!D || !D.banco) return;
    if (this.banco && !forca) return;
    if (this.bancoPedindo) return this.bancoPedindo;
    this.bancoPedindo = (async () => {
      let r; try { r = await D.banco.listar(); } catch (e) { r = { itens: [], offline: true }; }
      if (!this.bancoVisto) { let p = {}; try { p = await D.prefs.get(); } catch { } this.bancoVisto = new Set(p.bancoVisto || []); this.bancoNovos = new Set(); }
      for (const i of r.itens) if (!this.bancoVisto.has(i.nome)) this.bancoNovos.add(i.nome);
      const todos = [...new Set([...this.bancoVisto, ...r.itens.map(i => i.nome)])];
      if (r.itens.length && todos.length !== this.bancoVisto.size) { this.bancoVisto = new Set(todos); const P = D.prefs; P.get().then(p => P.set({ ...(p || {}), bancoVisto: todos })).catch(() => { }); }
      const primeira = !this.banco; this.banco = r; this.bancoPedindo = null;
      if (primeira && !this.bancoFiltro) this.bancoFiltro = this.bancoNovos.size ? 'novos' : 'imagem';
      if (this.tab === 'banco') this.render();
    })();
    return this.bancoPedindo;
  }
  bancoBaixou(nome, caminho) {   // chamado pelo app.js quando o arquivo chega ao PC
    if (!this.banco) return; const it = this.banco.itens.find(i => i.nome === nome); if (it) it.local = caminho;
    (this.bancoSemSelo || (this.bancoSemSelo = new Set())).add(nome);   // como na maquete: continua em Novos, só perde o selo
    if (this.tab === 'banco') this.render();
  }
  renderBanco(P) {
    const D = this.c.desktop;
    if (!D || !D.banco) { P.appendChild(el('div', 'vazio', 'O banco precisa do programa instalado.')); return; }
    if (!this.banco) { P.appendChild(el('div', 'vazio', 'Procurando o banco…')); this.bancoCarrega(); return; }
    const B = this.banco, novos = this.bancoNovos || new Set(), semSelo = this.bancoSemSelo || new Set();
    const selo = (n) => novos.has(n) && !semSelo.has(n);
    const cabe = (i, f) => f === 'novos' ? novos.has(i.nome) : i.tipo === f;
    const bar = el('div', 'bfbar');
    for (const [f, n] of [['novos', 'Novos'], ['gif', 'GIFs'], ['video', 'Vídeos'], ['imagem', 'Imagens']]) {
      const q = f === 'novos' ? B.itens.filter(i => selo(i.nome)).length : B.itens.filter(i => cabe(i, f)).length;
      const b = el('button', 'bchip' + (this.bancoFiltro === f ? ' on' : ''), n + (f === 'novos' && q ? ' · ' + q : ''));
      b.type = 'button'; b.dataset.filtro = f;
      b.dataset.help = n + '|' + (f === 'novos' ? 'O que chegou ao banco desde a última vez que você abriu o OpenLuz.' : 'Só os ' + n.toLowerCase() + ' do banco.');
      b.onclick = () => { this.bancoFiltro = f; this.render(); };
      bar.appendChild(b);
    }
    const rec = el('button', 'ib', '↻'); rec.type = 'button'; rec.title = 'Procurar de novo'; rec.dataset.help = 'Atualizar|Procura de novo o que há no banco.';
    rec.onclick = () => { this.bancoCarrega(true); };
    bar.appendChild(rec); P.appendChild(bar);
    this.searchBox(P, 'Buscar|Filtra o banco pelo nome.');
    const est = el('div', 'bestado'); P.classList.toggle('offline', !!B.offline);
    if (B.semBanco) est.innerHTML = '<b class="ruim">o banco ainda não está no ar</b>';
    else if (B.offline) est.innerHTML = '<b class="ruim">sem internet</b> · só o que já está no PC';
    else est.innerHTML = '<b>em dia</b> · ' + B.itens.length + ' arquivo' + (B.itens.length === 1 ? '' : 's');
    P.appendChild(est);
    const lista = el('div', 'blista'); P.appendChild(lista);
    const vis = B.itens.filter(i => cabe(i, this.bancoFiltro) && this.match(i.nome));
    const tam = (b) => b >= 1e6 ? (b / 1e6).toFixed(b >= 1e8 ? 0 : 1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' kB';
    for (const it of vis) {
      const pode = !!it.local || !B.offline;
      const r = el('div', 'bit' + (it.local ? '' : ' nuvem') + (this.bancoSel === it.nome ? ' sel' : '') + (pode ? '' : ' fora'));
      r.dataset.nome = it.nome; r.draggable = pode;
      r.dataset.help = it.nome + '|' + (pode ? 'Arraste para uma casa da grade (ou clique aqui e depois na casa). ' + (it.local ? 'Já está no seu PC.' : 'Baixa na hora e fica guardado no PC.') : 'Sem internet: só dá para usar o que já está no PC.');
      const th = el('div', 'bth');
      const img = 'app://projecionista/banco-mini/' + encodeURIComponent(it.nome);   // pelo processo principal: a página só carrega imagem do app://
      if (it.tipo !== 'video') th.style.backgroundImage = 'url("' + img + '")'; else th.appendChild(el('span', 'bplay', '▶'));
      if (selo(it.nome)) th.appendChild(el('span', 'bnovo', 'novo'));
      r.appendChild(th);
      r.appendChild(el('div', 'bnome', it.nome));
      const info = el('div', 'binfo'); info.append(el('span', '', tam(it.tam)), el('span', it.local ? 'ok' : '', it.local ? '✓ no PC' : '☁ baixar pra usar'));
      r.appendChild(info);
      r.ondragstart = (e) => { if (!pode) { e.preventDefault(); return; } e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', it.nome); this.c.setDrag({ banco: it }); };
      r.ondragend = () => this.c.setDrag(null);
      r.onclick = () => { if (!pode) return; this.bancoSel = this.bancoSel === it.nome ? null : it.nome; this.render(); };
      lista.appendChild(r);
    }
    if (!vis.length) lista.appendChild(el('div', 'vazio', B.semBanco ? 'Quando o banco for criado no GitHub, o que estiver nele aparece aqui.' : this.search ? 'Nada com esse nome.' : 'Nada aqui por enquanto.'));
  }
  bancoItemSel() { return this.bancoSel && this.banco ? this.banco.itens.find(i => i.nome === this.bancoSel) || null : null; }
  // ---------- Composições ----------
  async renderComps(P) {
    const D = this.c.desktop, cur = this.c.comps.current();
    const bar = el('div', 'fbar');
    const bNew = el('button', '', 'Nova'); bNew.dataset.help = 'Nova composição|Limpa a grade. O que não foi salvo se perde.'; bNew.onclick = () => this.c.comps.newComp(true);
    const bSave = el('button', '', 'Salvar'); bSave.dataset.help = 'Salvar|Grava a composição atual com o nome dela.'; bSave.onclick = () => cur ? this.c.comps.save(cur) : this.saveAs();
    const bAs = el('button', '', 'Salvar como…'); bAs.dataset.help = 'Salvar como|Grava com outro nome.'; bAs.onclick = () => this.saveAs();
    bar.append(bNew, bSave, bAs); P.appendChild(bar);
    if (this.askName) { const row = el('div', 'fbar'); const i = el('input'); i.placeholder = 'nome da composição'; i.value = cur || ''; i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' && i.value.trim()) { this.askName = false; this.saveNamed(i.value.trim()); } if (e.key === 'Escape') { this.askName = false; this.render(); } }; const ok = el('button', '', 'OK'); ok.onclick = () => { if (i.value.trim()) { this.askName = false; this.saveNamed(i.value.trim()); } }; row.append(i, ok); P.appendChild(row); setTimeout(() => i.focus(), 0); }
    this.searchBox(P);
    const list = el('div', 'flist'); P.appendChild(list);
    if (!D) { list.appendChild(el('div', 'vazio', 'Composições salvas precisam do programa instalado.')); return; }
    try { this.compList = await D.comps.list(); } catch { this.compList = []; }
    for (const c of this.compList) {
      if (!this.match(c.name)) continue;
      const r = el('div', 'item comp' + (c.name === cur ? ' cur' : '')); r.dataset.help = c.name + '|Duplo clique abre. ✕ apaga (pergunta antes; o arquivo vai para a Lixeira).';
      r.append(el('b', '', c.name), el('small', '', c.layers + (c.layers === 1 ? ' camada · ' : ' camadas · ') + fmtDate(c.mtime)));
      const x = el('button', 'mini', '✕'); x.title = 'Apagar'; x.onclick = async (e) => { e.stopPropagation(); if (!(await confirmBox('Apagar composição', 'Apagar "' + c.name + '"? O arquivo vai para a Lixeira.'))) return; await D.comps.remove(c.name); this.render(); }; r.appendChild(x);
      r.ondblclick = () => this.c.comps.open(c.name, true);
      list.appendChild(r);
    }
    if (!this.compList.length) list.appendChild(el('div', 'vazio', 'Nenhuma composição salva. Monte a grade e clique em Salvar.'));
  }
  saveAs() { this.askName = true; this.render(); }
  // Salvar como: gravar por cima de OUTRA composição que já existe pede confirmação
  async saveNamed(name) {
    name = name.replace(/^_+/, ''); const cur = this.c.comps.current();
    if (name && name !== cur && (this.compList || []).some(c => c.name.toLowerCase() === name.toLowerCase()) && !(await confirmBox('Salvar como', 'Já existe uma composição chamada "' + name + '". Gravar por cima dela?'))) { this.render(); return; }
    this.c.comps.save(name);
  }
  // ---------- Efeitos ----------
  renderFx(P) {
    this.searchBox(P, 'Buscar|Filtra os efeitos pelo nome.');
    const list = el('div', 'flist'); P.appendChild(list);
    list.appendChild(el('div', 'grp', 'EFEITOS DE VÍDEO'));
    const algodao = !!(window.projDesktop && window.projDesktop.algodao);
    const items = [...EFFECTS].filter(e => !(algodao && PESADOS.has(e.id))).sort((a, b) => (this.favFx.includes(b.id) - this.favFx.includes(a.id)) || a.name.localeCompare(b.name));
    for (const e of items) {
      if (!this.match(e.name)) continue;
      const r = el('div', 'item fx'); r.draggable = true; r.dataset.help = e.name + '|' + e.desc + ' Arraste para um clipe, camada ou composição; duplo clique põe no clipe selecionado.';
      const fav = el('i', 'fav' + (this.favFx.includes(e.id) ? ' on' : '')); fav.innerHTML = ICON.heart; fav.title = 'Favorito'; fav.onclick = (ev) => { ev.stopPropagation(); if (this.favFx.includes(e.id)) this.favFx = this.favFx.filter(x => x !== e.id); else this.favFx.push(e.id); this.savePrefs(); this.render(); };
      r.append(el('span', '', e.name), fav);
      r.ondragstart = (ev) => { ev.dataTransfer.effectAllowed = 'copy'; ev.dataTransfer.setData('text/plain', 'fx:' + e.id); this.c.setDrag({ effect: e.id }); };
      r.ondragend = () => this.c.setDrag(null);
      r.ondblclick = () => this.c.addEffectToSelection(e.id);
      list.appendChild(r);
    }
    if (algodao) list.appendChild(el('div', 'vazio', 'No Algodão-doce ficam só os efeitos leves. Os que guardam quadros (Trails, Delay RGB, Bloom, Background Removal e outros) voltam no modo normal.'));
    list.appendChild(el('div', 'grp', 'EFEITOS DE ÁUDIO'));
    for (const e of AUDIO_FX) {
      if (!this.match(e.name)) continue;
      const r = el('div', 'item fx'); r.draggable = true; r.dataset.help = e.name + '|' + e.desc + ' Arraste para um clipe de vídeo; duplo clique põe no clipe selecionado.';
      r.append(el('span', '', e.name));
      r.ondragstart = (ev) => { ev.dataTransfer.effectAllowed = 'copy'; ev.dataTransfer.setData('text/plain', 'afx:' + e.id); this.c.setDrag({ afx: e.id }); };
      r.ondragend = () => this.c.setDrag(null);
      r.ondblclick = () => this.c.addAudioFxToSelection(e.id);
      list.appendChild(r);
    }
  }
  // ---------- Fontes ----------
  async renderSrc(P) {
    this.searchBox(P, 'Buscar|Filtra as fontes pelo nome.');
    const list = el('div', 'flist'); P.appendChild(list);
    list.appendChild(el('div', 'grp', 'FONTES DE VÍDEO'));
    const mk = (name, desc, d) => {
      const r = el('div', 'item src'); r.draggable = true; r.dataset.help = name + '|' + desc + ' Arraste para uma casa; duplo clique põe na casa selecionada.';
      r.appendChild(el('span', '', name));
      r.ondragstart = (ev) => { ev.dataTransfer.effectAllowed = 'copy'; ev.dataTransfer.setData('text/plain', 'src'); this.c.setDrag(d); };
      r.ondragend = () => this.c.setDrag(null);
      r.ondblclick = () => this.c.putInSelection(d);
      list.appendChild(r);
    };
    // Algodão-doce (18-04): sem as fontes de IA e do laser, que ficam desligadas no modo leve
    const algo = !!(window.projDesktop && window.projDesktop.algodao), foraAlgo = (n) => algo && /^(✦ Visual com IA|IA generativa|Texto com IA|Laser)$/.test(n);
    for (const s of [...SOURCES].sort((a, b) => a.name.localeCompare(b.name))) if (this.match(s.name) && !(algo && s.id === 'visualia')) mk(s.name, s.desc, { source: s.id });
    if (this.match('Text Animator')) mk('Text Animator', 'Texto em que cada letra, palavra ou linha recebe os valores animados com um atraso: mude um valor animado (ou ligue um LFO nele) e os pedaços seguem um depois do outro.', { text: 'animator' });
    if (this.match('Text Block')) mk('Text Block', 'Texto escrito com as fontes do Windows: tamanho, largura da linha, espaçamento, contorno e brilho como no Resolume.', { text: 'block' });
    if (this.match('Texto')) mk('Texto', 'Cartaz no jeito do Canva: várias caixas de texto, cor e fonte por pedaço, efeitos (sombra, neon, vazado, contorno, fundo, eco, glitch, degradê, curva) e animação na batida. Dois cliques no clipe abrem o editor.', { text: 'cartaz' });
    if (!foraAlgo('IA generativa') && this.match('IA generativa')) mk('✦ IA generativa', 'Escreva o que quer ver e a IA faz a imagem aqui dentro (Gemini, Pollinations sem chave, ComfyUI no próprio PC, OpenAI ou Higgsfield): 1, 2 ou 4 versões, um clique escolhe, dá para variar e fazer maior. A imagem fica salva em arquivo.', { iagen: true });
    if (this.match('Texto Riso')) mk('Texto Riso', 'Cartaz no estilo riso do Felipe: Anton, papel amarelo, tintas vivas, retícula e chapas desencontradas. Dois cliques abrem o editor; o efeito Riso Brasil fica no clipe.', { text: 'riso' });
    if (!foraAlgo('Texto com IA') && this.match('Texto com IA')) mk('Texto com IA', 'Escreva do jeito que sair e a IA (Gemini, Groq, Ollama ou Claude) monta o cartaz em três versões; anima na batida, escreve a partir de um pedido e separa texto longo em clipes.', { text: 'ia' });
    if (!foraAlgo('Laser') && this.match('Laser')) mk('Laser (espelho)', 'O que o LaserCube está desenhando aparece na projeção, no mesmo lugar.', { lasermirror: true });
    list.appendChild(el('div', 'grp', 'DISPOSITIVOS DE CAPTURA'));
    // lida de novo a cada vez: uma câmera ligada com o programa aberto aparece sem reabrir (antes, a lista ficava a da primeira vez)
    try { this.cameras = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); } catch { }
    if (!this.cameras.length) list.appendChild(el('div', 'vazio', 'Nenhuma câmera encontrada.'));
    this.cameras.forEach((cam, i) => { const name = cam.label || ('Câmera ' + (i + 1)); if (this.match(name)) mk(name, 'Câmera ligada ao computador.', { camera: { id: cam.deviceId, label: name } }); });
    list.appendChild(el('div', 'grp', 'CAPTURA DE TELA, JANELA E PÁGINA WEB'));
    const D = this.c.desktop;
    if (D && D.capture) {
      if (this.match('Página web') || this.match('URL')) mk('URL / Página web…', 'Qualquer endereço: sites, Instagram, Claude, GPT, vídeos, visualizadores. Abre num navegador escondido dentro do OpenLuz e projeta a página. Para entrar numa conta ou mexer na página: botão direito no clipe → Mostrar a página.', { capture: { web: true } });
      if (this.match('Celular')) mk('Celular (câmera)…', 'Abre no celular um endereço da rede local e a câmera dele chega aqui como uma webcam, por WebRTC. Mostra o endereço e espera o celular ligar.', { phone: true });
      if (this.match('YouTube')) mk('YouTube (URL)…', 'Cole o endereço de um vídeo ou live do YouTube: ele toca num navegador escondido e vira um clipe, sem baixar nada.', { capture: { youtube: true } });
      try { this.captures = await D.capture.sources(); } catch { this.captures = []; }
      for (const s of this.captures) { const name = (s.kind === 'screen' ? 'Tela: ' : 'Janela: ') + s.name; if (this.match(name)) mk(name, s.kind === 'screen' ? 'O monitor inteiro, ao vivo.' : 'A janela de um programa, ao vivo. Para uma aba do navegador, arraste a aba para uma janela só dela.', { capture: { srcId: s.id, name: s.name } }); }
    } else list.appendChild(el('div', 'vazio', 'Só na versão de computador.'));
    list.appendChild(el('div', 'grp dim', 'NDI · SPOUT · VIDEO ROUTER'));
    list.appendChild(el('div', 'vazio', 'Fora por enquanto (ver o rumo).'));
  }
  // ---------- Gravar ----------
  // ---------- ✦ Claude (16-04): conversa com o Claude, que mexe no programa pelas ferramentas do conector ----------
  renderClaude(P) {
    const D = window.projDesktop, ch = this.chat || (this.chat = { msgs: [], nivel: 'mexer', modelo: 'claude-opus-5-5', ocupado: false, texto: '' });
    if (!D || !D.claudeChat) { P.appendChild(el('div', 'vazio', 'O Claude só funciona no programa instalado no Windows.')); return; }
    if (!this.chatLigado) { this.chatLigado = true; D.claudeChat.onEvento((ev) => this.claudeEvento(ev)); }
    const topo = el('div', 'ccTopo');
    const nv = el('select'); for (const [v, t] of [['mexer', 'Pode mexer'], ['ver', 'Só ver']]) { const o = el('option', '', t); o.value = v; nv.appendChild(o); } nv.value = ch.nivel; nv.onchange = () => { ch.nivel = nv.value; };
    nv.title = 'Pode mexer: o Claude põe clipes no ar, mexe em camadas e efeitos. Só ver: ele só olha.';
    const md = el('select'); for (const [v, t] of [['claude-opus-5-5', 'Opus 5.5'], ['claude-sonnet-5-5', 'Sonnet 5.5']]) { const o = el('option', '', t); o.value = v; md.appendChild(o); } md.value = ch.modelo; md.onchange = () => { ch.modelo = md.value; };
    md.title = 'Modelo do Claude. Os dois gastam crédito da API (a chave de Configuração › IA).';
    const nova = el('button', '', 'Nova conversa'); nova.type = 'button'; nova.disabled = ch.ocupado; nova.onclick = async () => { if (await D.claudeChat.nova()) { ch.msgs = []; this.render(); } };
    topo.append(nv, md, nova); P.appendChild(topo);
    const lista = el('div', 'ccLista');
    if (!ch.msgs.length) lista.appendChild(el('div', 'ccDica', 'Peça em português: "põe a coluna 2 no ar", "deixa a camada 3 em Multiply", "cria um visual de túnel neon na camada 2", "o que está no ar?". Tudo que ele mexer volta com Ctrl+Z.'));
    for (const m of ch.msgs) {
      if (m.tipo === 'eu') lista.appendChild(el('div', 'ccEu', m.texto));
      else if (m.tipo === 'texto') lista.appendChild(el('div', 'ccIa', m.texto));
      else if (m.tipo === 'ferramenta') lista.appendChild(el('div', 'ccFer' + (m.erro ? ' erro' : ''), (m.erro ? '✕ ' : '✓ ') + (m.nome ? m.nome + (m.texto ? ': ' : '') : '') + (m.texto || '')));
      else if (m.tipo === 'erro') lista.appendChild(el('div', 'ccErro', m.texto));
      else if (m.tipo === 'aviso' || m.tipo === 'uso') lista.appendChild(el('div', 'ccUso', m.texto));
    }
    if (ch.ocupado) lista.appendChild(el('div', 'ccUso', 'o Claude está trabalhando…'));
    P.appendChild(lista); requestAnimationFrame(() => { lista.scrollTop = lista.scrollHeight; });
    const caixa = el('div', 'ccCaixa'), ta = el('textarea'); ta.rows = 2; ta.placeholder = 'Escreva para o Claude (Enter envia, Shift+Enter quebra a linha)'; ta.value = ch.texto;
    ta.oninput = () => { ch.texto = ta.value; };
    const envia = () => this.claudeEnviar(ta.value);
    ta.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); envia(); } };
    const b = el('button', 'ccEnviar', ch.ocupado ? 'Parar' : 'Enviar'); b.type = 'button'; b.onclick = () => ch.ocupado ? D.claudeChat.parar() : envia();
    caixa.append(ta, b); P.appendChild(caixa);
    if (this.focarChat) { this.focarChat = false; ta.focus(); }
  }
  async claudeEnviar(texto) {
    const D = window.projDesktop, ch = this.chat; texto = String(texto || '').trim(); if (!texto || ch.ocupado) return;
    ch.msgs.push({ tipo: 'eu', texto }); ch.texto = ''; ch.ocupado = true; this.focarChat = true; this.render();
    const r = await D.claudeChat.enviar({ texto, nivel: ch.nivel, modelo: ch.modelo });
    ch.ocupado = false;
    if (!r.ok && r.semChave) { ch.msgs.push({ tipo: 'erro', texto: 'Falta a chave do Claude: abra Configuração › IA e cole a chave da API (console.anthropic.com).' }); if (this.c && this.c.iaDialog) this.c.iaDialog(() => this.render()); }
    else if (!r.ok && !ch.msgs.some(m => m.tipo === 'erro' && m.texto === r.erro)) ch.msgs.push({ tipo: 'erro', texto: r.erro });
    if (this.tab === 'claude') this.render();
  }
  claudeEvento(ev) {
    const ch = this.chat; if (!ch) return;
    if (ev.tipo === 'texto') ch.msgs.push({ tipo: 'texto', texto: ev.texto });
    else if (ev.tipo === 'resultado') {   // leitura mostra só o que olhou; ação mostra a frase curta que a ferramenta devolveu
      const LER = { listar_estilos_texto: 'olhou os estilos de texto', ver_camada: 'olhou uma camada', estado: 'olhou o estado', listar_efeitos: 'olhou os efeitos', listar_fontes: 'olhou as fontes', listar_misturas: 'olhou as misturas', listar_composicoes: 'olhou as composições', ver_composicao: 'olhou a Composição' };
      const t = ev.erro ? String(ev.texto || '').split(String.fromCharCode(10))[0].slice(0, 160) : LER[ev.nome] || String(ev.texto || '').split(String.fromCharCode(10))[0].slice(0, 160);
      ch.msgs.push({ tipo: 'ferramenta', nome: LER[ev.nome] && !ev.erro ? '' : ev.nome, erro: ev.erro, texto: t });
    }
    else if (ev.tipo === 'erro') ch.msgs.push({ tipo: 'erro', texto: ev.texto });
    else if (ev.tipo === 'aviso') ch.msgs.push({ tipo: 'aviso', texto: ev.texto });
    else if (ev.tipo === 'fim' && ev.uso) ch.msgs.push({ tipo: 'uso', texto: (ev.uso.entrada + ev.uso.saida + (ev.uso.cache || 0)).toLocaleString('pt-BR') + ' tokens' + (ev.uso.cache ? ' (' + ev.uso.cache.toLocaleString('pt-BR') + ' do cache, mais baratos)' : '') });
    if (this.tab === 'claude') this.render();
  }
  renderRec(P) {
    const R = this.c.recorder, o = R.opts;
    const top = el('div', 'fbar rec');
    const b = el('button', 'recbtn' + (R.state === 'recording' ? ' on' : R.state === 'armed' ? ' armed' : ''), R.state === 'recording' ? '■ PARAR  ' + R.elapsed() : R.state === 'armed' ? '● ARMADO' : '● RECORD'); b.dataset.help = 'Gravar|Grava a composição (ou uma tela) em WebM. Clique de novo para parar.';
    b.onclick = () => { if (R.state === 'idle') R.start(); else R.stop(); this.render(); };
    top.appendChild(b); P.appendChild(top);
    const row = (label, ctl, help) => { const r = el('div', 'rrow'); if (help) r.dataset.help = help; r.append(el('span', '', label), ctl); return r; };
    const sel = (opts, cur, set) => { const s = el('select'); for (const [v, t] of opts) { const op = el('option', '', t); op.value = v; s.appendChild(op); } s.value = cur; s.onchange = () => { set(s.value); this.render(); }; return s; };
    const num = (v, set, min, max) => { const i = el('input'); i.type = 'number'; i.value = v; i.min = min; i.max = max; i.onchange = () => set(+i.value); i.onkeydown = (e) => e.stopPropagation(); return i; };
    P.appendChild(el('div', 'grp', 'AJUSTES'));
    const grid = el('div', 'rgrid');
    grid.appendChild(row('Fonte', sel([['comp', 'Composição'], ...R.screens().map(s => ['screen:' + s.id, s.name])], o.source, v => { o.source = v; }), 'Fonte|O que vai para o arquivo: a composição inteira ou uma tela.'));
    grid.appendChild(row('Depois de gravar', sel([['clip', 'Virar clipe na grade'], ['show', 'Mostrar na pasta'], ['nothing', 'Nada']], o.after, v => { o.after = v; }), 'Depois de gravar|O que fazer quando a gravação termina. "Virar clipe": a gravação entra na primeira casa vazia da camada selecionada, como no Resolume.'));
    grid.appendChild(row('Mídia', sel([['video', 'Só vídeo'], ['video+mic', 'Vídeo e microfone']], o.media, v => { o.media = v; }), 'Mídia|Com ou sem o som do microfone.'));
    grid.appendChild(row('Preset', sel([['high', 'WebM alta qualidade'], ['normal', 'WebM normal'], ['low', 'WebM leve']], o.preset, v => { o.preset = v; }), 'Preset|Taxa de bits do vídeo.'));
    grid.appendChild(row('Início', sel([['now', 'Imediato'], ['trigger', 'No próximo disparo'], ['after', 'Depois de N s']], o.start, v => { o.start = v; }), 'Início|Quando começa a gravar depois de apertar Record.'));
    if (o.start === 'after') grid.appendChild(row('N s', num(o.startSecs, v => { o.startSecs = v; }, 1, 3600)));
    grid.appendChild(row('Parada', sel([['manual', 'Manual'], ['after', 'Depois de N s'], ['ended', 'Quando os clipes acabarem']], o.stop, v => { o.stop = v; }), 'Parada|Quando parar.'));
    if (o.stop === 'after') grid.appendChild(row('N s', num(o.stopSecs, v => { o.stopSecs = v; }, 1, 36000)));
    P.appendChild(grid);
    P.appendChild(el('div', 'grp', 'ARQUIVOS'));
    const list = el('div', 'flist'); P.appendChild(list);
    if (!R.files.length) list.appendChild(el('div', 'vazio', 'Aperte Record!'));
    for (const f of [...R.files].reverse()) { const r = el('div', 'item file'); r.dataset.help = f.name + '|Duplo clique mostra o arquivo na pasta.'; r.append(el('i', 'th', '▶'), el('span', '', f.name), el('small', '', (f.size / 1e6).toFixed(1) + ' MB')); r.ondblclick = () => this.c.desktop && this.c.desktop.rec.show(f.path); list.appendChild(r); }
  }
}
