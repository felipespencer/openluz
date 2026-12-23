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
  // 16-05: grade e clipe (controle total, parte 1)
  T('criar_camada', 'Criar camada', 'Cria uma camada nova em cima de todas (ou acima da camada indicada).', { acima_de: num('Cria logo acima desta camada.'), nome: { type: 'string' } }),
  T('renomear_camada', 'Renomear camada', 'Troca o nome da camada.', { camada: CAMADA, nome: { type: 'string' } }, ['camada', 'nome']),
  T('duplicar_camada', 'Duplicar camada', 'Duplica a camada com os clipes, efeitos e ajustes.', { camada: CAMADA }, ['camada']),
  T('apagar_camada', 'Apagar camada', 'Apaga a camada e os clipes dela em todos os decks.', { camada: CAMADA }, ['camada']),
  T('criar_coluna', 'Criar coluna', 'Cria uma coluna vazia depois da coluna indicada (sem ela, no fim).', { depois_de: num('Cria logo depois desta coluna.') }),
  T('duplicar_coluna', 'Duplicar coluna', 'Duplica a coluna com os clipes.', { coluna: COLUNA }, ['coluna']),
  T('apagar_coluna', 'Apagar coluna', 'Apaga a coluna e os clipes dela.', { coluna: COLUNA }, ['coluna']),
  T('criar_deck', 'Criar deck', 'Cria um deck vazio depois do atual e passa para ele.', { nome: { type: 'string' } }),
  T('trocar_deck', 'Trocar deck', 'Passa para outro deck (nome ou número, 1 é o primeiro). O que está no ar continua tocando.', { deck: { type: 'string' } }, ['deck']),
  T('duplicar_deck', 'Duplicar deck', 'Duplica um deck (sem deck, o atual) e passa para a cópia.', { deck: { type: 'string' } }),
  T('renomear_deck', 'Renomear deck', 'Troca o nome de um deck (sem deck, o atual).', { deck: { type: 'string' }, nome: { type: 'string' } }, ['nome']),
  T('apagar_deck', 'Apagar deck', 'Apaga um deck e os clipes dele.', { deck: { type: 'string' } }, ['deck']),
  T('criar_grupo', 'Criar grupo', 'Cria um grupo com as camadas indicadas.', { camadas: { type: 'array', items: { type: 'integer', minimum: 1 }, minItems: 1 }, nome: { type: 'string' } }, ['camadas']),
  T('tirar_do_grupo', 'Tirar do grupo', 'Tira a camada do grupo em que está.', { camada: CAMADA }, ['camada']),
  T('ajustar_clipe', 'Ajustar clipe', 'Muda só o que vier: velocidade (0,06 a 16), loop (loop, vai_e_volta, ao_acaso, uma_vez, uma_vez_e_some), direcao (frente, tras), parado (true pausa), entrada e saida em segundos, x e y (-200 a 200, 100 = meia tela), escala em % (1 a 1000), giro em graus, opacidade (0 a 1), volume (0 a 1), mudo. Um clipe no ar muda na hora.', {
    camada: CAMADA, coluna: COLUNA, velocidade: { type: 'number', minimum: 0.0625, maximum: 16 }, loop: { type: 'string', enum: ['loop', 'vai_e_volta', 'ao_acaso', 'uma_vez', 'uma_vez_e_some'] },
    direcao: { type: 'string', enum: ['frente', 'tras'] }, parado: { type: 'boolean' }, entrada: { type: 'number', minimum: 0 }, saida: { type: 'number', minimum: 0 },
    x: { type: 'number', minimum: -200, maximum: 200 }, y: { type: 'number', minimum: -200, maximum: 200 }, escala: { type: 'number', minimum: 1, maximum: 1000 }, giro: { type: 'number', minimum: -3600, maximum: 3600 },
    opacidade: { type: 'number', minimum: 0, maximum: 1 }, volume: { type: 'number', minimum: 0, maximum: 1 }, mudo: { type: 'boolean' } }, ['camada', 'coluna']),
  T('mover_clipe', 'Mover clipe', 'Move o clipe de uma casa para outra (se a outra tiver clipe, os dois trocam).', { camada: CAMADA, coluna: COLUNA, para_camada: CAMADA, para_coluna: COLUNA }, ['camada', 'coluna', 'para_camada', 'para_coluna']),
  T('copiar_clipe', 'Copiar clipe', 'Copia o clipe de uma casa para outra, com efeitos e ajustes.', { camada: CAMADA, coluna: COLUNA, para_camada: CAMADA, para_coluna: COLUNA }, ['camada', 'coluna', 'para_camada', 'para_coluna']),
  T('limpar_casa', 'Limpar casa', 'Tira o clipe da casa (se estiver no ar, sai do ar).', { camada: CAMADA, coluna: COLUNA }, ['camada', 'coluna']),
  // 16-06: saída, gravação e som (controle total, parte 2)
  T('gravar', 'Gravar (REC)', 'Começa ou para a gravação, como o botão REC (o que acontece depois segue o ajuste do REC: vira clipe, abre a pasta...).', { acao: { type: 'string', enum: ['comecar', 'parar'] } }, ['acao']),
  T('saidas', 'Saídas dos projetores', 'Abre ou fecha as janelas de saída (todas, ou uma tela pelo nome; veja estado.telas).', { acao: { type: 'string', enum: ['abrir', 'fechar'] }, tela: { type: 'string' } }, ['acao']),
  T('test_card', 'Test Card', 'Liga ou desliga o Test Card (grade de alinhamento) na saída.', { ligado: { type: 'boolean' } }, ['ligado']),
  T('webcam_virtual', 'Webcam virtual', 'Liga ou desliga a webcam virtual (a composição como câmera no Meet, pela câmera do OBS).', { ligada: { type: 'boolean' } }, ['ligada']),
  T('transmissao', 'Transmissão ao vivo', 'Começa ou para a live no serviço já configurado em OUTPUT › Transmitir (endereço e chave ficam com a pessoa; o conector não mexe neles).', { acao: { type: 'string', enum: ['comecar', 'parar'] } }, ['acao']),
  T('listar_cameras', 'Listar câmeras', 'Câmeras ligadas no computador.', {}, [], false),
  T('colocar_camera', 'Colocar câmera', 'Põe uma câmera (nome ou número de listar_cameras) numa casa.', { camada: CAMADA, coluna: COLUNA, camera: { type: 'string' }, no_ar: { type: 'boolean' } }, ['camada', 'coluna', 'camera']),
  T('master', 'Master', 'Brilho geral de tudo que sai (0 a 1).', { valor: { type: 'number', minimum: 0, maximum: 1 } }, ['valor']),
  T('velocidade_composicao', 'Velocidade da composição', 'Multiplica a velocidade de todos os vídeos (0,1 a 4).', { valor: { type: 'number', minimum: 0.1, maximum: 4 } }, ['valor']),
  T('volume_camada', 'Volume da camada', 'Volume (0 a 1) e mudo da camada.', { camada: CAMADA, volume: { type: 'number', minimum: 0, maximum: 1 }, mudo: { type: 'boolean' } }, ['camada']),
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
  const faixa = (nome, v, mn, mx) => { if (!(typeof v === 'number' && isFinite(v) && v >= mn && v <= mx)) throw new Error(nome + ' tem de ser um número de ' + String(mn).replace('.', ',') + ' a ' + mx + ' (veio ' + v + ')'); return v; };
  const cameras = async () => { try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput').map((d, i) => ({ numero: i + 1, id: d.deviceId, nome: d.label || ('Câmera ' + (i + 1)) })); } catch { return []; } };
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  const deck = (q) => { const s = String(q ?? '').trim(), n = parseInt(s, 10); if (String(n) === s && n >= 1 && n <= S.decks.length) return n - 1; const k = S.decks.findIndex(d => d.name.toLowerCase() === s.toLowerCase()); const k2 = k >= 0 ? k : S.decks.findIndex(d => d.name.toLowerCase().includes(s.toLowerCase())); if (k2 < 0 || !s) throw new Error('não achei o deck ' + q + '; há: ' + S.decks.map((d, i) => (i + 1) + ' ' + d.name).join(', ')); return k2; };
  const LOOPS = { loop: 'loop', vai_e_volta: 'bounce', ao_acaso: 'random', uma_vez: 'once', uma_vez_e_some: 'onceclear' }, LOOP_NOME = Object.fromEntries(Object.entries(LOOPS).map(([k, v]) => [v, k]));
  const clipInfo = (c) => { const t = c.transform || {}, o = { velocidade: c.speed ?? 1, opacidade: c.opacity ?? 1 };
    if (c.tr && c.dur > 0) Object.assign(o, { loop: LOOP_NOME[c.tr.mode] || c.tr.mode, direcao: c.tr.dir < 0 ? 'tras' : 'frente', parado: !c.tr.playing, entrada: +(+c.tr.in || 0).toFixed(2), saida: +(+c.tr.out || 0).toFixed(2), duracao: +c.dur.toFixed(2) });
    if (t.x || t.y || (t.scale ?? 1) !== 1 || t.rot) Object.assign(o, { x: Math.round((t.x || 0) * 100), y: Math.round((t.y || 0) * 100), escala: Math.round((t.scale ?? 1) * 100), giro: t.rot || 0 });
    if (c.audio && (c.audio.vol !== 1 || c.audio.mute)) Object.assign(o, { volume: c.audio.vol, mudo: !!c.audio.mute }); return o; };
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
          volume: L.volume ?? 1, grupo: L.group != null ? ((S.groups.find(g => g.id === L.group) || {}).name || null) : null,
          clipes: L.clips.map((c, j) => c && { coluna: j + 1, nome: c.name, tipo: c.kind, efeitos: (c.fx || []).map(fxInfo), ...clipInfo(c) }).filter(Boolean) }; }),
      gravacao: P.recorder ? P.recorder.state : null, test_card: !!S.testCard, webcam_virtual: !!(P.webcam && P.webcam.on), master: +(S.master ?? 1).toFixed(3), velocidade: S.speed ?? 1,
      transmissao: window.__live ? { fase: window.__live.fase || 'parado', servico: window.__live.o && window.__live.o.servico, destino: window.__live.o && window.__live.o.destino } : null,
      decks: S.decks.map((d, i) => ({ deck: i + 1, nome: d.name, atual: i === S.deck })), grupos: S.groups.map(g => g.name),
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
    // 16-06: saída, gravação e som
    gravar: async (a) => { const R = P.recorder;
      if (a.acao === 'comecar') { if (R.state !== 'idle') return 'já está ' + (R.state === 'armed' ? 'armado, esperando para gravar' : 'gravando'); R.start(); await espera(300); return R.state === 'recording' || R.state === 'starting' ? 'gravando (' + (R.opts.source === 'comp' ? 'Composição' : R.opts.source) + ')' : R.state === 'armed' ? 'REC armado: começa ' + (R.opts.start === 'after' ? 'em ' + R.opts.startSecs + ' s' : 'no próximo disparo') : 'não começou (' + R.state + ')'; }
      if (R.state === 'idle') return 'não estava gravando'; R.stop(); await espera(600); return 'gravação parada' + (R.opts.after === 'clip' ? '; vira clipe na grade' : ''); },
    saidas: (a) => { const telas = S.screens.filter(sc => !a.tela || sc.name.toLowerCase() === String(a.tela).toLowerCase() || sc.name.toLowerCase().includes(String(a.tela).toLowerCase()));
      if (!telas.length) throw new Error('não achei a tela ' + a.tela + '; há: ' + S.screens.map(sc => sc.name).join(', '));
      if (a.acao === 'abrir') { if (!telas.some(sc => sc.enabled)) throw new Error('a tela está desligada na Saída avançada'); P.openOutputs(a.tela ? telas : undefined); return 'saída aberta: ' + telas.filter(sc => sc.enabled).map(sc => sc.name).join(', '); }
      if (!a.tela) { P.closeOutputs(); return 'saídas fechadas'; }
      for (const sc of telas) if (sc.win && !sc.win.closed) { sc.win.close(); sc.win = null; } P.renderProjView && P.renderProjView(); return 'saída fechada: ' + telas.map(sc => sc.name).join(', '); },
    test_card: (a) => { if (!!S.testCard !== !!a.ligado) P.toggleTestCard(); return 'Test Card ' + (S.testCard ? 'ligado' : 'desligado'); },
    webcam_virtual: async (a) => { const W = P.webcam; if (!W) throw new Error('webcam virtual não existe neste modo');
      if (!a.ligada) { if (W.on) await W.desligar(); return 'webcam virtual desligada'; }
      if (W.on) return 'webcam virtual já está ligada'; const r = await W.ligar();
      if (r && r.ok) return 'webcam virtual ligada: no Meet, escolha "OBS Virtual Camera"';
      throw new Error({ 'sem-obs': 'falta o OBS Studio instalado neste computador (é de graça; não precisa ficar aberto)', ocupada: 'a câmera virtual já está em uso (OBS aberto com a câmera virtual ligada?)' }[r && r.motivo] || ('não deu para ligar: ' + ((r && r.erro) || 'motivo desconhecido'))); },
    transmissao: async (a) => { const L = window.__live; if (!L || !L.disponivel) throw new Error('a transmissão não está disponível neste computador');
      if (a.acao === 'parar') { if (!L.noAr) return 'não estava ao vivo'; L.stop(); return 'transmissão parada'; }
      if (L.noAr) return 'já está ao vivo (' + L.fase + ')'; await L.start(); await espera(500);
      if (!L.noAr) throw new Error('não entrou ao vivo: ' + ((L.info && L.info.msg) || 'confira o destino, o endereço e a chave em OUTPUT › Transmitir (o conector não mexe neles)'));
      return 'entrando ao vivo no ' + (L.o.servico) + ' (' + L.fase + ')'; },
    listar_cameras: async () => texto((await cameras()).map(({ numero, nome }) => ({ numero, nome }))),
    colocar_camera: async (a) => { const i = li(a.camada), j = col(a.coluna), l = await cameras(); if (!l.length) throw new Error('nenhuma câmera ligada no computador');
      const q = String(a.camera).trim(), n = parseInt(q, 10), cam = (String(n) === q && l[n - 1]) || l.find(c => c.nome.toLowerCase() === q.toLowerCase()) || l.find(c => c.nome.toLowerCase().includes(q.toLowerCase()));
      if (!cam) throw new Error('não achei a câmera ' + a.camera + '; há: ' + l.map(c => c.numero + ' ' + c.nome).join(', '));
      await P.putCamera(i, j, { id: cam.id, label: cam.nome }); if (!S.layers[i].clips[j]) throw new Error('não consegui abrir a câmera ' + cam.nome);
      if (a.no_ar) P.trigger(i, j); return cam.nome + ' na camada ' + a.camada + ', coluna ' + a.coluna + (a.no_ar ? ', no ar' : ''); },
    master: (a) => { S.master = faixa('valor', a.valor, 0, 1); P.engine.master = S.master * (S.opacity ?? 1); return 'master ' + Math.round(S.master * 100) + '%'; },
    velocidade_composicao: (a) => { S.speed = faixa('valor', a.valor, 0.1, 4);
      for (const L of S.layers) { const g = S.groups.find(x => x.id === L.group); for (const c of [...L.clips, L.ghost]) if (c && c.kind === 'video' && (c.el || c.player)) { try { P.C.setRate(c, S.speed * ((g && g.speed) ?? 1)); } catch { } } }
      return 'velocidade da composição ' + S.speed + '×'; },
    volume_camada: (a) => { const L = S.layers[li(a.camada)], feito = [];
      if (a.volume != null) { L.volume = faixa('volume', a.volume, 0, 1); feito.push('volume ' + Math.round(L.volume * 100) + '%'); }
      if (a.mudo != null) { for (const c of L.clips) if (c && c.audio) c.audio.mute = !!a.mudo; feito.push(a.mudo ? 'mudo' : 'com som'); }
      return 'camada ' + a.camada + ': ' + (feito.join(', ') || 'nada mudou'); },
    // 16-05: grade e clipe
    criar_camada: (a) => { const at = a.acima_de != null ? li(a.acima_de) : 0; const L = P.insertLayer(at, a.nome); if (!L) throw new Error('não deu para criar (limite de camadas do Algodão-doce)'); return 'camada ' + nomeCam(S.layers.indexOf(L)) + ' criada (' + L.name + ')'; },
    renomear_camada: (a) => { S.layers[li(a.camada)].name = String(a.nome); return 'camada ' + a.camada + ' agora se chama ' + a.nome; },
    duplicar_camada: (a) => { const n = S.layers.length; P.duplicateLayer(li(a.camada)); if (S.layers.length === n) throw new Error('não deu para duplicar (limite de camadas do Algodão-doce)'); return 'camada ' + a.camada + ' duplicada; a cópia é a camada ' + (a.camada + 1); },
    apagar_camada: (a) => { const i = li(a.camada); if (S.layers.length <= 1) throw new Error('é a única camada; não dá para apagar'); P.removeLayer(i); return 'camada ' + a.camada + ' apagada; agora há ' + S.layers.length; },
    criar_coluna: (a) => { const at = a.depois_de != null ? col(a.depois_de) + 1 : P.cols(); P.insertColumn(at); return 'coluna ' + (at + 1) + ' criada'; },
    duplicar_coluna: (a) => { P.duplicateColumn(col(a.coluna)); return 'coluna ' + a.coluna + ' duplicada; a cópia é a coluna ' + (a.coluna + 1); },
    apagar_coluna: (a) => { const j = col(a.coluna); if (P.cols() <= 1) throw new Error('é a única coluna; não dá para apagar'); P.removeColumn(j); return 'coluna ' + a.coluna + ' apagada; agora há ' + P.cols(); },
    criar_deck: (a) => { const d = P.addDeck(S.deck + 1, a.nome); return 'deck ' + d.name + ' criado e aberto'; },
    trocar_deck: (a) => { const i = deck(a.deck); P.switchDeck(i); return 'deck ' + S.decks[i].name + ' aberto'; },
    duplicar_deck: (a) => { P.duplicateDeck(a.deck != null ? deck(a.deck) : S.deck); return 'deck duplicado; aberto ' + S.decks[S.deck].name; },
    renomear_deck: (a) => { const d = S.decks[a.deck != null ? deck(a.deck) : S.deck]; const velho = d.name; d.name = String(a.nome); return 'deck ' + velho + ' agora se chama ' + d.name; },
    apagar_deck: (a) => { const i = deck(a.deck); if (S.decks.length <= 1) throw new Error('é o único deck; não dá para apagar'); const nome = S.decks[i].name; P.removeDeck(i); return 'deck ' + nome + ' apagado'; },
    criar_grupo: (a) => {
      const Ls = [...new Set(a.camadas)].map(n => S.layers[li(n)]); if (Ls.some(L => L.group != null)) throw new Error('uma das camadas já está num grupo; tire antes com tirar_do_grupo');
      const g = P.newGroup(S.layers.indexOf(Ls[0]), a.nome); if (!g) throw new Error('não deu para criar o grupo');
      for (const L of Ls.slice(1)) P.setLayerGroup(S.layers.indexOf(L), g.id);
      return 'grupo ' + g.name + ' criado com as camadas ' + Ls.map(L => nomeCam(S.layers.indexOf(L))).join(', '); },
    tirar_do_grupo: (a) => { const i = li(a.camada); if (S.layers[i].group == null) throw new Error('a camada ' + a.camada + ' não está em grupo'); P.setLayerGroup(i, null); return 'camada ' + a.camada + ' tirada do grupo'; },
    ajustar_clipe: (a) => {
      const i = li(a.camada), L = S.layers[i], c = L.clips[col(a.coluna)]; if (!c) throw new Error('a casa camada ' + a.camada + ', coluna ' + a.coluna + ' está vazia');
      const faixa = { velocidade: [0.0625, 16], x: [-200, 200], y: [-200, 200], escala: [1, 1000], giro: [-3600, 3600], opacidade: [0, 1], volume: [0, 1], entrada: [0, 1e9], saida: [0, 1e9] };
      for (const [k, [mn, mx]] of Object.entries(faixa)) if (a[k] != null && !(typeof a[k] === 'number' && a[k] >= mn && a[k] <= mx)) throw new Error(k + ' tem de ser um número de ' + String(mn).replace('.', ',') + ' a ' + mx + ' (veio ' + a[k] + ')');
      if (a.loop != null && !LOOPS[a.loop]) throw new Error('loop tem de ser: ' + Object.keys(LOOPS).join(', '));
      if (a.direcao != null && !['frente', 'tras'].includes(a.direcao)) throw new Error('direcao tem de ser frente ou tras');
      const feito = [], t = c.transform || (c.transform = { x: 0, y: 0, scale: 1, sx: 1, sy: 1, rot: 0 });
      if (a.velocidade != null) { c.speed = a.velocidade; feito.push('velocidade ' + a.velocidade + '×'); }
      if (a.loop != null) { c.tr.mode = LOOPS[a.loop]; feito.push('loop ' + a.loop.replace(/_/g, ' ')); }
      if (a.direcao != null) { c.tr.dir = a.direcao === 'tras' ? -1 : 1; feito.push('direção ' + (a.direcao === 'tras' ? 'para trás' : 'para frente')); }
      if (a.parado != null) { c.tr.playing = !a.parado; feito.push(a.parado ? 'pausado' : 'tocando'); }
      if (a.entrada != null || a.saida != null) {
        const dur = c.dur || 0, ent = a.entrada ?? c.tr.in, sai = a.saida ?? c.tr.out;
        if (!(dur > 0)) throw new Error('este clipe não tem duração (só vídeo tem entrada e saída)');
        if (ent >= sai || sai > dur + 0.001) throw new Error('entrada tem de ser menor que a saída, e a saída até ' + dur.toFixed(2) + ' s');
        c.tr.in = ent; c.tr.out = sai; feito.push('trecho ' + ent.toFixed(2) + ' a ' + sai.toFixed(2) + ' s'); }
      if (a.x != null) { t.x = a.x / 100; feito.push('x ' + a.x); }
      if (a.y != null) { t.y = a.y / 100; feito.push('y ' + a.y); }
      if (a.escala != null) { t.scale = a.escala / 100; feito.push('escala ' + a.escala + '%'); }
      if (a.giro != null) { t.rot = a.giro; feito.push('giro ' + a.giro + '°'); }
      if (a.opacidade != null) { c.opacity = a.opacidade; feito.push('opacidade ' + a.opacidade); }
      if (a.volume != null || a.mudo != null) { c.audio = c.audio || { vol: 1, pan: 0, mute: false }; if (a.volume != null) { c.audio.vol = a.volume; feito.push('volume ' + a.volume); } if (a.mudo != null) { c.audio.mute = a.mudo; feito.push(a.mudo ? 'mudo' : 'com som'); } }
      if (c.el || c.player) { const g = S.groups.find(x => x.id === L.group); try { P.C.setRate(c, (S.speed ?? 1) * ((g && g.speed) ?? 1)); P.C.applyAudio(c); } catch { } }
      if (P.panels && P.panels.render) P.panels.render();
      return 'clipe ' + c.name + ': ' + (feito.join(', ') || 'nada mudou'); },
    mover_clipe: (a) => { const fl = li(a.camada), fc = col(a.coluna), tl = li(a.para_camada), tc = col(a.para_coluna); if (!S.layers[fl].clips[fc]) throw new Error('a casa de origem está vazia'); P.moveClip(fl, fc, tl, tc, false); return 'clipe movido para camada ' + a.para_camada + ', coluna ' + a.para_coluna; },
    copiar_clipe: (a) => { const fl = li(a.camada), fc = col(a.coluna), tl = li(a.para_camada), tc = col(a.para_coluna); if (!S.layers[fl].clips[fc]) throw new Error('a casa de origem está vazia'); P.moveClip(fl, fc, tl, tc, true); return 'clipe copiado para camada ' + a.para_camada + ', coluna ' + a.para_coluna; },
    limpar_casa: (a) => { const i = li(a.camada), j = col(a.coluna); const c = S.layers[i].clips[j]; if (!c) throw new Error('a casa já está vazia'); P.clearCell(i, j); if (S.layers[i].clips[j]) throw new Error('não limpou (grupo travado?)'); return 'casa camada ' + a.camada + ', coluna ' + a.coluna + ' limpa (' + c.name + ')'; },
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
