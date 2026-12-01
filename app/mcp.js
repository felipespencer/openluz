// Conector para IAs (Fase 16, plano 16-01): as ferramentas que a IA chama pelo MCP (o servidor está em mcp-main.js).
// Numeração como na tela: camada 1 é a de baixo (state.layers[0] é a de cima), coluna 1 é a da esquerda. Tudo que mexe passa
// pelo desfazer: Ctrl+Z volta o que a IA fez. No nível "só ver", as ferramentas que mexem recusam.
import { SOURCES } from './sources.js';
import { MIXERS } from './mixers.js';
import { VIS_ID, VIS_SISTEMA, visValida } from './visual-ia.js';

const num = (d, extra = {}) => ({ type: 'integer', minimum: 1, description: d, ...extra });
const CAMADA = num('Número da camada como na tela (1 é a de baixo).'), COLUNA = num('Número da coluna (1 é a da esquerda).');
const T = (name, title, description, props = {}, required = [], mexe = true) => ({ name, title, description, inputSchema: { type: 'object', properties: props, required, additionalProperties: false }, annotations: { readOnlyHint: !mexe, destructiveHint: false, idempotentHint: false, openWorldHint: false }, mexe });

export const FERRAMENTAS = [
  T('estado', 'Ver o estado', 'Camadas (de cima para baixo), o clipe no ar de cada uma, opacidade, mistura, transição e efeitos, os clipes de cada coluna, BPM, crossfader, telas e o tamanho da composição.', {}, [], false),
  T('ver_composicao', 'Ver a Composição', 'Imagem do que está saindo agora (a Composição), em JPEG.', { largura: { type: 'integer', minimum: 160, maximum: 1920, description: 'Largura da imagem (padrão 960).' } }, [], false),
  T('listar_efeitos', 'Listar efeitos', 'Efeitos de vídeo disponíveis, com os parâmetros (nome, mínimo, máximo, padrão). Filtre pelo nome.', { filtro: { type: 'string' } }, [], false),
  T('listar_fontes', 'Listar fontes', 'Fontes geradas (cores, padrões, ruídos…) que podem ir para uma casa da grade.', { filtro: { type: 'string' } }, [], false),
  T('listar_misturas', 'Listar misturas', 'Modos de mistura da camada e de transição (Alpha, Add, Multiply…).', {}, [], false),
  T('listar_composicoes', 'Listar composições', 'Composições salvas.', {}, [], false),
  T('por_no_ar', 'Pôr no ar', 'Dispara o clipe de uma casa (camada, coluna).', { camada: CAMADA, coluna: COLUNA }, ['camada', 'coluna']),
  T('tirar_do_ar', 'Tirar do ar', 'Tira do ar o clipe da camada.', { camada: CAMADA }, ['camada']),
  T('disparar_coluna', 'Disparar coluna', 'Põe no ar a coluna inteira.', { coluna: COLUNA }, ['coluna']),
  T('colocar_arquivo', 'Colocar arquivo', 'Põe um arquivo de vídeo, imagem ou modelo 3D do PC numa casa.', { camada: CAMADA, coluna: COLUNA, caminho: { type: 'string', description: 'Caminho completo no PC, ex.: C:\\Users\\...\\video.mp4' }, no_ar: { type: 'boolean' } }, ['camada', 'coluna', 'caminho']),
  T('colocar_url', 'Colocar de um endereço', 'Baixa um vídeo ou imagem de um endereço https (por exemplo o resultado do Higgsfield) para Vídeos\OpenLuz\IA e põe numa casa.', { camada: CAMADA, coluna: COLUNA, url: { type: 'string', description: 'Endereço https do vídeo ou imagem.' }, nome: { type: 'string', description: 'Nome do arquivo (opcional).' }, no_ar: { type: 'boolean' } }, ['camada', 'coluna', 'url']),
  T('colocar_fonte', 'Colocar fonte', 'Põe uma fonte gerada numa casa (veja listar_fontes).', { camada: CAMADA, coluna: COLUNA, fonte: { type: 'string', description: 'Nome ou id da fonte.' }, no_ar: { type: 'boolean' } }, ['camada', 'coluna', 'fonte']),
  T('colocar_texto', 'Colocar texto', 'Põe um cartaz de texto numa casa. Use \\n para quebrar linhas; a palavra forte fica grande. estilo: um id de listar_estilos_texto (ex.: riso = Riso Brasil, o estilo do Felipe: papel amarelo, retícula, Anton). Sem estilo, texto simples.', { camada: CAMADA, coluna: COLUNA, texto: { type: 'string' }, estilo: { type: 'string' }, no_ar: { type: 'boolean' } }, ['camada', 'coluna', 'texto']),
  T('listar_estilos_texto', 'Listar estilos de texto', 'Estilos prontos de cartaz de texto (Riso Brasil, Lambe-lambe, Neon, Protesto…).', {}, [], false),
  T('ver_camada', 'Ver uma camada', 'Imagem só do clipe no ar de uma camada (sem as outras), em JPEG.', { camada: CAMADA, largura: { type: 'integer', minimum: 160, maximum: 1920 } }, ['camada'], false),
  T('criar_visual', 'Criar visual por código', 'Escreve um visual animado (shader GLSL) e põe numa casa como fonte ✦ Visual com IA. Regras do código: ' + VIS_SISTEMA.split('Responda em JSON')[0] + 'O código é compilado antes; se não compilar, a resposta traz o erro para você corrigir.', { camada: CAMADA, coluna: COLUNA, nome: { type: 'string' }, glsl: { type: 'string', description: 'Só a função vec4 src(vec2 uv) e auxiliares.' }, controles: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, nome: { type: 'string' }, padrao: { type: 'number' }, min: { type: 'number' }, max: { type: 'number' } }, required: ['id', 'padrao', 'min', 'max'] } }, no_ar: { type: 'boolean' } }, ['camada', 'coluna', 'glsl']),
  T('ajustar_camada', 'Ajustar camada', 'Opacidade (0 a 1), mistura (veja listar_misturas), duração da transição em segundos e modo da transição.', { camada: CAMADA, opacidade: { type: 'number', minimum: 0, maximum: 1 }, mistura: { type: 'string' }, transicao_segundos: { type: 'number', minimum: 0, maximum: 30 }, transicao_modo: { type: 'string' } }, ['camada']),
  T('crossfader', 'Crossfader', 'Posição do crossfader: 0 é o lado A, 1 o lado B; com segundos, vai até lá aos poucos.', { posicao: { type: 'number', minimum: 0, maximum: 1 }, segundos: { type: 'number', minimum: 0, maximum: 60 } }, ['posicao']),
  T('adicionar_efeito', 'Adicionar efeito', 'Põe um efeito na camada ou, com coluna, no clipe daquela casa.', { camada: CAMADA, coluna: COLUNA, efeito: { type: 'string', description: 'Nome ou id (veja listar_efeitos).' } }, ['camada', 'efeito']),
  T('ajustar_efeito', 'Ajustar efeito', 'Muda um parâmetro de um efeito já posto (posição na lista, começando em 1, ou nome do efeito).', { camada: CAMADA, coluna: COLUNA, efeito: { type: 'string', description: 'Posição (1, 2…) ou nome.' }, parametro: { type: 'string', description: 'Id ou nome do parâmetro.' }, valor: { type: 'number' }, desligado: { type: 'boolean' } }, ['camada', 'efeito']),
  T('remover_efeito', 'Remover efeito', 'Tira um efeito da camada ou do clipe.', { camada: CAMADA, coluna: COLUNA, efeito: { type: 'string' } }, ['camada', 'efeito']),
  T('bpm', 'BPM', 'Muda o BPM do relógio (20 a 500).', { valor: { type: 'number', minimum: 20, maximum: 500 } }, ['valor']),
  T('salvar_composicao', 'Salvar composição', 'Salva a composição com um nome.', { nome: { type: 'string' } }, ['nome']),
  T('abrir_composicao', 'Abrir composição', 'Abre uma composição salva (a atual é substituída; Ctrl+Z não volta isso).', { nome: { type: 'string' } }, ['nome']),
];

const achaPor = (lista, q) => { const s = String(q || '').trim().toLowerCase(); return lista.find(x => x.id.toLowerCase() === s) || lista.find(x => x.name.toLowerCase() === s) || lista.find(x => x.name.toLowerCase().includes(s)); };
const texto = (o) => ({ content: [{ type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o, null, 1) }] });
const erro = (m) => ({ isError: true, content: [{ type: 'text', text: m }] });

export function ligaConector(P, D) {
  if (!D || !D.mcp) return;
  D.mcp.ferramentas(FERRAMENTAS.map(({ mexe, ...f }) => f));
  const S = P.state;
  const li = (n) => { const L = S.layers.length; if (!(n >= 1 && n <= L)) throw new Error('não existe a camada ' + n + ' (há ' + L + ')'); return L - n; };
  const col = (n) => { const C = P.cols(); if (!(n >= 1 && n <= C)) throw new Error('não existe a coluna ' + n + ' (há ' + C + ')'); return n - 1; };
  const nomeCam = (i) => S.layers.length - i;
  const fxInfo = (f) => { const d = P.EFFECTS.find(e => e.id === f.id); return { efeito: d ? d.name : f.id, desligado: !!f.bypass, parametros: Object.fromEntries((d ? d.params : []).map(p => [p.key, f.params[p.key]])) }; };
  const dono = (a) => { const i = li(a.camada), L = S.layers[i]; if (a.coluna == null) return { holder: L, onde: 'camada ' + a.camada }; const c = L.clips[col(a.coluna)]; if (!c) throw new Error('a casa camada ' + a.camada + ', coluna ' + a.coluna + ' está vazia'); return { holder: c, onde: 'clipe da camada ' + a.camada + ', coluna ' + a.coluna }; };
  const achaFx = (h, q) => { const l = h.fx || []; const n = parseInt(q, 10); if (n >= 1 && n <= l.length && String(n) === String(q).trim()) return l[n - 1]; const d = achaPor(P.EFFECTS, q); return d && l.find(f => f.id === d.id); };

  const roda = {
    estado: () => texto({
      composicao: { nome: S.name || 'sem nome', largura: S.settings.w, altura: S.settings.h, qps: S.settings.fps },
      bpm: S.bpm.bpm, crossfader: S.xfade ? S.xfade.pos : 0.5, colunas: P.cols(),
      camadas: S.layers.map((L, i) => { const no = L.on >= 0 && L.clips[L.on];
        return { camada: nomeCam(i), nome: L.name, no_ar: no ? { coluna: L.on + 1, clipe: no.name } : null, opacidade: +(L.opacity ?? 1).toFixed(3), mistura: L.blend || 'alpha',
          transicao: { segundos: L.transition || 0, modo: L.transMode || 'alpha' }, efeitos: (L.fx || []).map(fxInfo),
          clipes: L.clips.map((c, j) => c && { coluna: j + 1, nome: c.name, tipo: c.kind, efeitos: (c.fx || []).map(fxInfo) }).filter(Boolean) }; }),
      telas: S.screens.map(sc => ({ nome: sc.name, largura: sc.w, altura: sc.h, ligada: sc.enabled, saida_aberta: !!(sc.win && !sc.win.closed) })),
    }),
    ver_composicao: (a) => {
      const src = P.engine.canvas, W = P.engine.W, H = P.engine.H, w = a.largura || 960, h = Math.round(w * H / W);
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      g.drawImage(src, 0, src.height - H, W, H, 0, 0, w, h);
      return { content: [{ type: 'image', data: c.toDataURL('image/jpeg', 0.85).split(',')[1], mimeType: 'image/jpeg' }, { type: 'text', text: `Composição ${W}×${H}, mostrada em ${w}×${h}.` }] };
    },
    listar_efeitos: (a) => texto(P.EFFECTS.filter(e => !a.filtro || (e.name + ' ' + e.id).toLowerCase().includes(String(a.filtro).toLowerCase())).map(e => ({ id: e.id, nome: e.name, descricao: e.desc, parametros: e.params.map(p => ({ id: p.key, nome: p.label, min: p.min, max: p.max, padrao: p.def })) }))),
    listar_fontes: (a) => texto(SOURCES.filter(s => !a.filtro || (s.name + ' ' + s.id).toLowerCase().includes(String(a.filtro).toLowerCase())).map(s => ({ id: s.id, nome: s.name, descricao: s.desc }))),
    listar_misturas: () => texto(MIXERS.map(m => ({ id: m.id, nome: m.name }))),
    listar_composicoes: async () => texto(D.comps && D.comps.list ? (await D.comps.list()).map(c => c.name || c).filter(n => !String(n).startsWith('_')) : []),
    por_no_ar: (a) => { const i = li(a.camada), j = col(a.coluna); if (!S.layers[i].clips[j]) throw new Error('a casa está vazia'); P.trigger(i, j); return 'camada ' + a.camada + ': coluna ' + a.coluna + ' no ar (' + S.layers[i].clips[j].name + ')'; },
    tirar_do_ar: (a) => { P.eject(li(a.camada)); return 'camada ' + a.camada + ' fora do ar'; },
    disparar_coluna: (a) => { P.triggerColumn(col(a.coluna)); return 'coluna ' + a.coluna + ' no ar'; },
    colocar_arquivo: async (a) => { const i = li(a.camada), j = col(a.coluna); if (!(await P.putPath(i, j, String(a.caminho).replace(/\\/g, '/')))) throw new Error('não consegui abrir ' + a.caminho); if (a.no_ar) P.trigger(i, j); return 'arquivo na camada ' + a.camada + ', coluna ' + a.coluna + (a.no_ar ? ', no ar' : ''); },
    colocar_url: async (a) => { const i = li(a.camada), j = col(a.coluna); const f = await D.mcp.baixar(a.url, a.nome);
      if (!(await P.putPath(i, j, f.path.split(String.fromCharCode(92)).join('/'), f.name))) throw new Error('baixei, mas não consegui abrir ' + f.name); if (a.no_ar) P.trigger(i, j);
      return f.name + ' (' + (f.size / 1e6).toFixed(1) + ' MB) na camada ' + a.camada + ', coluna ' + a.coluna + (a.no_ar ? ', no ar' : '') + '; salvo em ' + f.path; },
    colocar_fonte: (a) => { const i = li(a.camada), j = col(a.coluna), s = achaPor(SOURCES, a.fonte); if (!s) throw new Error('não achei a fonte ' + a.fonte); P.putSource(i, j, s.id); if (a.no_ar) P.trigger(i, j); return s.name + ' na camada ' + a.camada + ', coluna ' + a.coluna + (a.no_ar ? ', no ar' : ''); },
    colocar_texto: async (a) => { const i = li(a.camada), j = col(a.coluna), t = String(a.texto).replace(/\\n/g, '\n');
      if (a.estilo) { const e = P.ESTILOS_CARTAZ.find(x => x.id === a.estilo || x.nome.toLowerCase() === String(a.estilo).toLowerCase()); if (!e) throw new Error('não achei o estilo ' + a.estilo + '; veja listar_estilos_texto'); await P.putTextoEstilo(i, j, t, e.id); }
      else P.putText(i, j, t);
      if (a.no_ar) P.trigger(i, j); return 'texto' + (a.estilo ? ' no estilo ' + a.estilo : '') + ' na camada ' + a.camada + ', coluna ' + a.coluna + (a.no_ar ? ', no ar' : ''); },
    listar_estilos_texto: () => texto(P.ESTILOS_CARTAZ.map(e => ({ id: e.id, nome: e.nome, descricao: e.desc || '' }))),
    ver_camada: (a) => { const i = li(a.camada), L = S.layers[i]; if (L.on < 0) throw new Error('a camada ' + a.camada + ' não tem clipe no ar');
      P.engine.previewLayer(L, L.on); const E = P.engine, w = a.largura || 640, h = Math.round(w * E.H / E.W), c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.drawImage(E.canvas, 0, E.canvas.height - E.H, E.W, E.H, 0, 0, w, h);
      return { content: [{ type: 'image', data: c.toDataURL('image/jpeg', 0.85).split(',')[1], mimeType: 'image/jpeg' }, { type: 'text', text: 'Camada ' + a.camada + ': ' + L.clips[L.on].name }] }; },
    criar_visual: (a) => { const i = li(a.camada), j = col(a.coluna);
      const v = visValida({ nome: a.nome || 'Visual', controles: a.controles || [], glsl: a.glsl }), erro = P.engine.testaFonte(v.glsl, v.params);
      if (erro) throw new Error('não compilou: ' + erro.slice(0, 1500));
      const c = P.putSource(i, j, VIS_ID); Object.assign(c.vis, { nome: v.nome, params: v.params, glsl: v.glsl, pedido: a.nome || '', servico: 'conector (IA de fora)', erro: '' });
      c.params = {}; for (const p of v.params) c.params[p.key] = p.def; c.name = '✦ ' + v.nome; c.thumb = '';
      if (a.no_ar) P.trigger(i, j); return 'visual "' + v.nome + '" na camada ' + a.camada + ', coluna ' + a.coluna + (a.no_ar ? ', no ar' : '') + ' com ' + v.params.length + ' controles'; },
    ajustar_camada: (a) => { const L = S.layers[li(a.camada)], feito = [];
      if (a.opacidade != null) { L.opacity = a.opacidade; feito.push('opacidade ' + a.opacidade); }
      if (a.mistura != null) { const m = achaPor(MIXERS, a.mistura); if (!m) throw new Error('não achei a mistura ' + a.mistura); L.blend = m.id; feito.push('mistura ' + m.name); }
      if (a.transicao_segundos != null) { L.transition = a.transicao_segundos; feito.push('transição ' + a.transicao_segundos + ' s'); }
      if (a.transicao_modo != null) { const m = achaPor(MIXERS, a.transicao_modo); if (!m) throw new Error('não achei o modo ' + a.transicao_modo); L.transMode = m.id; feito.push('modo da transição ' + m.name); }
      return 'camada ' + a.camada + ': ' + (feito.join(', ') || 'nada mudou'); },
    crossfader: (a) => { const X = S.xfade; if (a.segundos > 0) { X.from = X.pos; X.target = a.posicao; X.t0 = performance.now() / 1000; X.secs = a.segundos; return 'crossfader indo para ' + a.posicao + ' em ' + a.segundos + ' s'; } X.target = null; X.pos = a.posicao; return 'crossfader em ' + a.posicao; },
    adicionar_efeito: (a) => { const { holder, onde } = dono(a), d = achaPor(P.EFFECTS, a.efeito); if (!d) throw new Error('não achei o efeito ' + a.efeito);
      const params = Object.fromEntries(d.params.map(p => [p.key, p.def])); (holder.fx = holder.fx || []).push({ id: d.id, params, bypass: false, anim: {}, panim: {} });
      return d.name + ' no ' + onde + ' (posição ' + holder.fx.length + ')'; },
    ajustar_efeito: (a) => { const { holder, onde } = dono(a), f = achaFx(holder, a.efeito); if (!f) throw new Error('não achei o efeito ' + a.efeito + ' no ' + onde);
      const d = P.EFFECTS.find(e => e.id === f.id), feito = [];
      if (a.parametro != null) { const p = d.params.find(p => p.key === a.parametro) || d.params.find(p => p.label.toLowerCase() === String(a.parametro).toLowerCase()); if (!p) throw new Error('o ' + d.name + ' não tem o parâmetro ' + a.parametro + '; tem: ' + d.params.map(p => p.key).join(', '));
        if (a.valor == null) throw new Error('falta o valor'); f.params[p.key] = Math.max(p.min ?? -Infinity, Math.min(p.max ?? Infinity, a.valor)); feito.push(p.label + ' = ' + f.params[p.key]); }
      if (a.desligado != null) { f.bypass = !!a.desligado; feito.push(a.desligado ? 'desligado' : 'ligado'); }
      return d.name + ' (' + onde + '): ' + (feito.join(', ') || 'nada mudou'); },
    remover_efeito: (a) => { const { holder, onde } = dono(a), f = achaFx(holder, a.efeito); if (!f) throw new Error('não achei o efeito ' + a.efeito + ' no ' + onde); holder.fx.splice(holder.fx.indexOf(f), 1); return 'efeito tirado do ' + onde; },
    bpm: (a) => { S.bpm.bpm = a.valor; return 'BPM ' + a.valor; },
    salvar_composicao: async (a) => { const ok = await P.comps.save(a.nome); if (ok === false) throw new Error('não salvou'); return 'composição salva como ' + a.nome; },
    abrir_composicao: async (a) => { await P.comps.open(a.nome); return 'composição ' + a.nome + ' aberta'; },
  };

  D.mcp.onChamada(async ({ id, nome, args, nivel }) => {
    const f = FERRAMENTAS.find(x => x.name === nome); let resultado, nota = '';
    try {
      if (!f) throw new Error('ferramenta desconhecida');
      if (f.mexe && nivel !== 'mexer') resultado = erro('O OpenLuz está em "só ver": a IA pode olhar, mas não mexer. Quem está no computador libera escolhendo "Pode mexer" (na aba ✦ Claude ou em OpenLuz › Conectar IA…).');
      else {
        if (f.mexe) P.markUndo();
        const r = await roda[nome](args || {});
        if (f.mexe) { P.render(); nota = nome + ': ' + (typeof r === 'string' ? r : ''); }
        resultado = typeof r === 'string' ? texto(r) : r;
      }
    } catch (e) { resultado = erro(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); }
    D.mcp.responde({ id, resultado, nota });
  });
}
