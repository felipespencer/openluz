// A segunda leva de efeitos de vídeo, com os nomes do Resolume 7.26 (catálogo em
// referencia-resolume/CATALOGO.md). Mesmo formato de effects.js: `vec4 fx(vec2 uv)` em GLSL ES 3.0,
// lendo uTex (premultiplicado), uRes, uTime e os parâmetros como uniforms float. Os que têm
// `feedback: true` recebem também uPrev: a própria saída no quadro anterior (Trails, Freeze,
// Delay RGB, Infinite Zoom, Radar, Stop Motion). As contas são nossas.
const P = (key, label, def, min, max, step = 0.01, unit = '') => ({ key, label, def, min, max, step, unit });
const HUE = (key, label, def) => P(key, label, def, 0, 1);
// mesma forma do LIST de effects.js (não dá para importar de lá: effects.js importa este arquivo)
const LIST = (key, label, opts, ropts, def = 0) => ({ key, label, def, opts, ropts, min: 0, max: opts.length - 1, step: 1, unit: '' });
const COLOR = (key, label, def, alpha = false) => ({ key, label, def, color: true, alpha });
// Grid Cloner: índice da cópia (fileira × colunas + coluna) em cada posição da ordem; a posição 0 fica por cima e sem atraso
const gcOrdem = (C, R, order, wd, ht) => {
  const L = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const dx = C > 1 ? (c - (C - 1) / 2) * wd / (C - 1) : 0, dy = R > 1 ? (r - (R - 1) / 2) * ht / (R - 1) : 0;
    L.push({ i: r * C + c, r, c, d: Math.round(Math.hypot(dx, dy) * 1e4) });
  }
  if (order >= 0.5) L.sort((p, q) => p.r - q.r || q.c - p.c); else L.sort((p, q) => p.d - q.d || p.r - q.r || q.c - p.c);   // empate: como no Top Right (bate com 2×2, 3×2 e 5×3; com 4 fileiras o Resolume às vezes põe a de baixo antes)
  const out = new Float32Array(100); L.forEach((x, k) => { out[k] = x.i; }); return out;
};
// CRT: px por unidade do tubo (igual no shader e no sigma do bloom)
// (medido em 1920×1080 no 02-11: Between Slots, Top/Bottom e Height Scale andam em inteiros, metade para cima; coluna = round(LR + 2·BS + 3), fileira = 2·HS + TB + 1)
const crtR = x => Math.floor(x + 0.5);
const crtEscala = (v, w, h) => { const cu = crtR(v.gapX) + 2 * crtR(v.gapS) + 3, ru = 2 * crtR(v.hs) + crtR(v.gapY) + 1; return v.disp >= 0.5 ? 1 : Math.min(w / (v.cols * cu), h / (v.rows * ru)); };
export const MORE = [
  // Acuarela do Resolume 7.28: a imagem escorre aos poucos por um fluxo de ruído (com memória do quadro anterior) e a imagem nova volta a entrar por Gain.
  // Muda a cada quadro nos dois programas: a comparação é por estatística (tools/compare/sondas/acu.mjs), não por pixel.
  { id: 'acuarela', name: 'Acuarela', desc: 'Aquarela: a imagem escorre e se mistura como tinta molhada, num fluxo que não para.', feedback: true,
    params: [P('gain', 'Ganho', 0.01, 0, 1), P('speed', 'Velocidade', 4, 0, 40, 0.1), P('detail', 'Detalhe', 4, 0, 8, 0.1), P('strength', 'Força', 0.3222, 0, 1), P('density', 'Densidade', 4, 0, 100, 0.1), P('gainx', 'Ganho X', 0.3, 0, 1), P('gainy', 'Ganho Y', 0.3, 0, 1), P('reset', 'Recomeçar', 0, 0, 1, 1)],
    rparams: { Gain: 'gain', Speed: 'speed', Detail: 'detail', Strength: 'strength', Density: 'density', 'Gain X': 'gainx', 'Gain Y': 'gainy', Reset: 'reset' },
    glsl: `
    float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      float h000 = hash(i.xy + i.z * 17.0), h100 = hash(i.xy + vec2(1.0, 0.0) + i.z * 17.0), h010 = hash(i.xy + vec2(0.0, 1.0) + i.z * 17.0), h110 = hash(i.xy + vec2(1.0, 1.0) + i.z * 17.0);
      float h001 = hash(i.xy + (i.z + 1.0) * 17.0), h101 = hash(i.xy + vec2(1.0, 0.0) + (i.z + 1.0) * 17.0), h011 = hash(i.xy + vec2(0.0, 1.0) + (i.z + 1.0) * 17.0), h111 = hash(i.xy + vec2(1.0, 1.0) + (i.z + 1.0) * 17.0);
      return mix(mix(mix(h000, h100, f.x), mix(h010, h110, f.x), f.y), mix(mix(h001, h101, f.x), mix(h011, h111, f.x), f.y), f.z); }
    float fbm(vec2 p, float t){ float a = 0.5, s = 0.0; int n = int(clamp(detail, 0.0, 8.0)) + 1; for (int i = 0; i < n; i++) { s += a * vn(vec3(p, t)); p = p * 2.03 + 11.3; a *= 0.5; } return s; }
    vec4 fx(vec2 uv){
      vec4 src = texture(uTex, uv);
      vec2 p = vec2(uv.x * uRes.x / uRes.y, uv.y) * max(density, 0.01); float t = uTime * speed * ACU_T, e = 0.02;
      vec2 fl = vec2(fbm(p + vec2(0.0, e), t) - fbm(p - vec2(0.0, e), t), -(fbm(p + vec2(e, 0.0), t) - fbm(p - vec2(e, 0.0), t))) / (2.0 * e);
      vec2 q = uv + fl * strength * speed * vec2(gainx, gainy) * ACU_K / uRes.y;
      vec4 pv = texture(uPrev, q);
      if (reset >= 0.5 || texture(uPrev, vec2(0.5)).a <= 0.0) return src;   // primeiro quadro (a memória começa vazia) ou Recomeçar
      pv.rgb *= 1.0 + 0.155 * gain;                                          // Gain é ganho de brilho acumulado: em 1 tudo estoura em branco, como no Resolume
      return clamp(mix(pv, src, ACU_R), 0.0, 1.0); }`.replaceAll('ACU_T', '0.28').replaceAll('ACU_K', '14.0').replaceAll('ACU_R', '0.06') },
  // CRT do Resolume 7.28, medido na bancada (tools/compare/sondas/crt_*.py). Unidade do tubo: coluna = 3 × Left/Right + 2 × Between Slots + 1; fileira = 2 × (Height Scale + Top/Bottom);
  // o tubo inteiro é encaixado na saída. Colunas pares e ímpares se deslocam ±¼ de fileira × Shift. Fósforo: triângulo na largura, entalhe entre fileiras,
  // cor da célula × ganho (1,45 × ((Brightness−1)/49)^0,88), limitada a 1; Spread abre a altura do feixe; Power pela raiz; Tilt só escurece.
  // Bloom: máscara × cor da célula desfocada (gaussiana) por cima de 10% da máscara; ganho linear no Amount (desligado até 25), saturando com Width. Valores inteiros nas medidas da grade (02-11).
  { id: 'crt', name: 'CRT', desc: 'Tubo de TV antiga: máscara de fósforo vermelho, verde e azul, brilho que vaza, curvatura e cantos escuros.',
    params: [P('cols', 'Colunas', 340, 1, 720, 1), P('rows', 'Fileiras', 115, 1, 240, 1), P('shiftc', 'Deslocamento', 100, 0, 100, 1, ' %'), P('vig', 'Vinheta', 0, 0, 100, 1, ' %'), P('fish', 'Olho de peixe', 0, 0, 100, 1, ' %'), P('spread', 'Espalhar', 50, 0, 100, 1, ' %'), P('bright', 'Brilho', 50, 1, 100, 1, ' %'),
      P('bloomA', 'Bloom: quantidade', 100, 0, 100, 1, ' %'), P('bloomW', 'Bloom: largura', 50, 0, 300, 1, ' %'), P('bloomH', 'Bloom: altura', 50, 0, 300, 1, ' %'),
      P('gapS', 'Entre fendas', 1, 0, 2, 0.01, ' px'), P('gapX', 'Esquerda/Direita', 1, 0, 5, 0.01, ' px'), P('gapY', 'Cima/Baixo', 1, 0, 5, 0.01, ' px'),
      LIST('cL', 'Cor esquerda', ['R', 'G', 'B'], ['R', 'G', 'B'], 0), P('pL', 'Força esquerda', 1, 0, 1), P('tL', 'Inclinação esquerda', 0, -1, 1, 0.01, ' x'),
      LIST('cM', 'Cor do meio', ['R', 'G', 'B'], ['R', 'G', 'B'], 1), P('pM', 'Força do meio', 1, 0, 1), P('tM', 'Inclinação do meio', 0, -1, 1, 0.01, ' x'),
      LIST('cR', 'Cor direita', ['R', 'G', 'B'], ['R', 'G', 'B'], 2), P('pR', 'Força direita', 1, 0, 1), P('tR', 'Inclinação direita', 0, -1, 1, 0.01, ' x'),
      P('hs', 'Escala da altura', 4, 1, 10, 0.01, ' x'), LIST('disp', 'Exibição', ['Encaixar na saída', 'Nativo'], ['Fit to Output', 'Native'], 0)],
    rparams: { Columns: 'cols', Rows: 'rows', Shift: 'shiftc', Vignette: 'vig', Fisheye: 'fish', Spread: 'spread', Brightness: 'bright', 'Bloom Amount': 'bloomA', 'Bloom Width': 'bloomW', 'Bloom Height': 'bloomH', 'Between Slots': 'gapS', 'Left/Right': 'gapX', 'Top/Bottom': 'gapY', 'Color Left': 'cL', 'Power Left': 'pL', 'Tilt Left': 'tL', 'Color Middle': 'cM', 'Power Middle': 'pM', 'Tilt Middle': 'tM', 'Color Right': 'cR', 'Power Right': 'pR', 'Tilt Right': 'tR', 'Height Scale': 'hs', 'Display Mode': 'disp' },
    // bloom medido (sondas/crt_bloom_fit6.py): gaussiana de sigma 1,34 × Width/50 unidades na largura e 0,048 × Height − 0,74 na altura
    gauss: (v, w, h) => { const s = crtEscala(v, w, h); return v.bloomA > 25 && v.bloomW > 0 ? [s * 1.34 * v.bloomW / 50, s * Math.max(0.048 * v.bloomH - 0.74, 0.27)] : [0, 0]; },
    // crtF: integral do triângulo de meia largura 1; a fenda é a média dele na largura do pixel quando o tubo encolhe (o Resolume fica liso, sem moiré)
    stage: `float crtF(float x){ return x < -1.0 ? 0.0 : x < 0.0 ? 0.5 * (x + 1.0) * (x + 1.0) : x < 1.0 ? 1.0 - 0.5 * (1.0 - x) * (1.0 - x) : 1.0; }
    vec4 fx(vec2 uv){
      vec2 p = (uv - 0.5) * 2.0; p *= 1.0 + fish * 0.0007 * (dot(p, p) - 1.0); vec2 q = p * 0.5 + 0.5;
      float bs = floor(gapS + 0.5), hr = floor(hs + 0.5), tb = floor(gapY + 0.5), lr = floor(gapX + 0.5);
      float cu = lr + 2.0 * bs + 3.0, ru = 2.0 * hr + tb + 1.0;
      float s = disp >= 0.5 ? 1.0 : min(uRes.x / (cols * cu), uRes.y / (rows * ru)), hp = max(0.5 / s - 0.5, 0.0);
      vec2 org = (uRes - vec2(cols * cu, rows * ru) * s) * 0.5;
      float X = (q.x * uRes.x - org.x) / s, Y = ((1.0 - q.y) * uRes.y - org.y) / s;
      // Brightness: zero de verdade em 1; Spread: sigma do feixe quase linear (1,75 + 0,136 × Spread unidades), liso em 100
      // (medido com Height Scale 4; o feixe cresce com a fileira: × (2·HS + 1)/9)
      float gain = 1.45 * pow(max(bright - 1.0, 0.0) / 49.0, 0.88), sigma = (1.75 + 0.136 * spread) / max(min(1.0, (100.0 - spread) / 25.0), 1e-4) * (2.0 * hr + 1.0) / 9.0;
      float xs = shiftc / 100.0 * ru * 0.5;                       // Shift anda em unidades inteiras: pares sobem floor(x/2), ímpares descem ceil(x/2)
      vec3 out3 = vec3(0.0); float c0 = floor(X / cu);
      for (float dc = -1.0; dc <= 1.0; dc += 1.0) { float col = c0 + dc; if (col < 0.0 || col >= cols) continue;
        float odd = mod(col, 2.0), YY = Y + 0.5 + (odd < 0.5 ? floor(xs * 0.5) : -ceil(xs * 0.5)), r0 = floor(YY / ru);
        for (float dr = -1.0; dr <= 1.0; dr += 1.0) { float row = r0 + dr; if (row < 0.0 || row >= rows) continue;   // fora da grade fica preto
          vec4 t = texture(uTex, vec2((col + 0.5) / cols, 1.0 - (row + 0.5) / rows));
          float dy = YY - (row + 0.5) * ru, nt = clamp(hr + 1.0 - abs(dy), 0.0, 1.0); if (nt <= 0.0) continue;   // platô de 2·HS, rampa de 1 unidade; vizinhas somam
          float A = exp(-dy * dy / (sigma * sigma));
          for (int k = 0; k < 3; k++) {
            float fk = float(k), ch = k == 0 ? cL : k == 1 ? cM : cR, pw = k == 0 ? pL : k == 1 ? pM : pR, tl = k == 0 ? tL : k == 1 ? tM : tR;
            // Power entra pela raiz e Tilt só escurece (1 − 0,158 × Tilt²), sem entortar a fenda: medido na rampa com Brightness 25
            float cx = col * cu + max(lr - 1.0, 0.0) + 0.5 + fk * (1.0 + bs), d = X - cx;
            float tent = hp > 1e-3 ? (crtF(d + hp) - crtF(d - hp)) / (2.0 * hp) : 1.0 - abs(d); if (tent <= 0.0) continue;
            int ci = int(ch + 0.5); out3[ci] += tent * nt * sqrt(max(pw, 0.0)) * (1.0 - 0.158 * tl * tl) * min(1.0, t[ci] * gain * A) * (uPass > 0.5 ? t[ci] : 1.0);
          }
        }
      }
      return vec4(out3, 1.0); }`,
    glsl: `vec4 fx(vec2 uv){
      // bloom: desligado até Amount 25 (e com Width 0); ligado, a máscara fica com 10% e o brilho desfocado toma conta, ganho linear no Amount e saturando com Width
      bool bon = bloomA > 25.0 && bloomW > 0.0;
      // dividido pela densidade da máscara (fendas mais juntas não acendem mais o bloom), 1 nas medidas padrão; medido:
      // só Between Slots e Top/Bottom contam (Left/Right e Height Scale pioram a medida se entram)
      float dens = (6.0 / (2.0 * floor(gapS + 0.5) + 4.0)) * (10.0 / (9.0 + floor(gapY + 0.5)));
      float bg = bon ? 1.0 / dens * (1.03 + 0.042 * bloomA) * 1.293 * (1.0 - exp(-bloomW / 33.7)) * pow(bright / 50.0, 0.6) : 0.0;
      vec3 c = (bon ? 0.1 + 0.18 * clamp((75.0 - bloomA) / 25.0, 0.0, 1.0) : 1.0) * texture(uMid, uv).rgb + (bon ? bg * texture(uPrev, uv).rgb : vec3(0.0));
      float f = 16.0 * uv.x * uv.y * (1.0 - uv.x) * (1.0 - uv.y);
      // Vignette (medida em 25/50/75/100): o valor muda a forma, não a força; limite((f − e0)/(e1 − e0))^p, tabela interpolada
      float V = clamp(vig / 25.0, 0.0, 4.0);
      vec3 q = V < 1.0 ? mix(vec3(0.0, 0.0, 0.36), vec3(0.027, 0.246, 0.359), V) : V < 2.0 ? mix(vec3(0.027, 0.246, 0.359), vec3(0.054, 0.448, 0.541), V - 1.0)
             : V < 3.0 ? mix(vec3(0.054, 0.448, 0.541), vec3(0.088, 0.55, 0.597), V - 2.0) : mix(vec3(0.088, 0.55, 0.597), vec3(0.098, 0.582, 0.617), V - 3.0);
      if (vig > 0.0) c *= pow(clamp((f - q.x) / max(q.y - q.x, 1e-4), 0.0, 1.0), q.z);
      return vec4(clamp(c, 0.0, 1.0), 1.0); }` },
  // Tilt Shift do Resolume 7.28, medido na bancada (tools/compare/sondas/tilt*.py; 1920×1080). r = distância vertical até Position.
  // A linha mistura a imagem nítida com a desfocada: m = limite(4 × Falloff² × r + 4 × Focus − 2). Desfoque gaussiano, sigma 8,73 px × Blur.
  // Saturação em volta do brilho Rec. 601, ganho 1 / (1 − 0,63 × valor). Vinheta: 1,75 × (16 u v (1−u)(1−v)) ^ (0,21 × valor), limitada a 1.
  { id: 'tiltshift', name: 'Tilt Shift', desc: 'Efeito miniatura: uma faixa nítida, o resto desfocado, com mais saturação e cantos escurecidos.',
    params: [P('blur', 'Desfoque', 0.9, 0, 1), P('pos', 'Posição', 0.5, 0, 1), P('focus', 'Foco', 0.4, 0, 1), P('falloff', 'Transição', 1, 0, 1), P('sat', 'Saturação', 0.7, 0, 1), P('vig', 'Vinheta', 0.5, 0, 1)],
    rparams: { Blur: 'blur', Position: 'pos', Focus: 'focus', Falloff: 'falloff', Saturation: 'sat', Vignette: 'vig' },
    gauss: (v, w, h) => 8.73 * v.blur * h / 1080,
    glsl: `vec4 fx(vec2 uv){
      float r = abs(1.0 - uv.y - pos), m = clamp(4.0 * falloff * falloff * r + 4.0 * focus - 2.0, 0.0, 1.0);
      vec4 c = mix(texture(uTex, uv), texture(uPrev, uv), blur > 0.0 ? m : 0.0);
      float L = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb = clamp(L + (c.rgb - L) / (1.0 - 0.63 * sat), 0.0, max(c.a, 0.0));
      float f = 16.0 * uv.x * uv.y * (1.0 - uv.x) * (1.0 - uv.y);
      c.rgb *= min(1.0, 1.75 * pow(max(f, 1e-6), 0.21 * vig));
      return c; }` },
  // SearchLight do Resolume 7.28, medido na bancada (tools/compare/sondas/perfil_luz.py, luz_anda.py; 1920×1080).
  // Círculo de raio Size × H/2; borda suave para dentro, smoothstep de largura 0,228 × H × Blur. O centro passeia por um ruído suave
  // (espectro de ~0,1 a 0,65 Hz com Frequency 0,77) até W/2 − raio para os lados e H/2 − raio para cima e para baixo; o caminho do Resolume
  // não se repete, então o nosso é outro ruído com o mesmo alcance e a mesma velocidade (mediana ~860 px/s com Size 0,3).
  { id: 'searchlight', name: 'SearchLight', desc: 'Um holofote redondo que passeia pela imagem; o resto fica escuro.',
    params: [P('size', 'Tamanho', 0.6, 0, 1), P('blur', 'Desfoque', 0.5, 0, 1), P('freq', 'Frequência', 0.77, 0, 2), P('invert', 'Inverter', 0, 0, 1, 1)],
    rparams: { Size: 'size', Blur: 'blur', Frequency: 'freq', Invert: 'invert' },
    glsl: `float slN(float t, vec3 f){ return 0.87 * (0.5 * sin(t + f.x) + 0.3 * sin(1.37 * t + f.y) + 0.2 * sin(2.13 * t + f.z)); }
    vec4 fx(vec2 uv){
      vec2 P = vec2(uv.x, 1.0 - uv.y) * uRes; float H = uRes.y, R = size * H * 0.5, t = uTime * freq * 3.41;
      // em Frequency 0 a luz para onde o Resolume para: (+0,0746; −0,085) × o alcance
      vec2 c = uRes * 0.5 + max(uRes * 0.5 - R, 0.0) * (vec2(slN(t, vec3(0.3, 1.1, 2.0)) - slN(0.0, vec3(0.3, 1.1, 2.0)), slN(t * 0.93, vec3(1.7, 0.4, 2.9)) - slN(0.0, vec3(1.7, 0.4, 2.9))) + vec2(0.0746, -0.085));
      float d = length(P - c), w = 0.2278 * H * blur;
      float m = w > 0.5 ? 1.0 - smoothstep(R - w, R, d) : step(d, R);
      if (invert > 0.5) m = 1.0 - m;
      return texture(uTex, uv) * m; }` },
  // WarpSpeed do Resolume 7.28, medido na bancada (tools/compare/sondas/raio_ws.py, troca_ws.py): 15 cópias da imagem, a n mostra o quadro de
  // n quadros atrás na escala Scale + n × (1 − Scale) / 14 (o que é novo nasce no centro e voa para fora). Cada cópia é opaca dentro do retângulo
  // dela (o preto também tampa) e entra por cima da mais velha com opacidade Fade + (1 − Fade) × n / 14: a mais nova, menor, fica por cima.
  // Trocar a imagem por preto apaga o rastro em ~13 quadros, como lá. Rotate gira a cópia n por 120° × valor × (1 − n/14), no sentido horário;
  // Center X/Y leva a cópia n por (valor × W/2, valor × H/2) × (1 − n/14), Y para baixo. Vinheta: a borda de cada cópia fica transparente,
  // opacidade × mín(1; 1,85 × f^(2 × valor)), f = 16uv(1−u)(1−v) da cópia (tirado do perfil do branco em escala 1, que é a soma das 15).
  { id: 'warpspeed', name: 'WarpSpeed', desc: 'Salto para a velocidade da luz: a imagem se repete do centro para fora, em rastro, como estrelas passando.',
    params: [P('vig', 'Vinheta', 0.2, 0, 1), P('fade', 'Esmaecer', 0.5, 0, 1), P('scale', 'Escala', 0.5, 0, 1), P('rot', 'Giro', 0, -1, 1), P('cx', 'Centro X', 0, -1, 1), P('cy', 'Centro Y', 0, -1, 1)],
    rparams: { Vignette: 'vig', Fade: 'fade', Scale: 'scale', Rotate: 'rot', 'Center X': 'cx', 'Center Y': 'cy' },
    hist: (v, w, h) => ({ n: 15, s: Math.min(1, 1080 / h) }),   // as cópias em tamanho cheio até 1080 linhas (na metade as bordas saíam moles: 2,09 → 1,59 na carta); acima disso, 1080
    glsl: `vec2 wsR(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(p.x * c + p.y * s, -p.x * s + p.y * c); }
    vec4 fx(vec2 uv){
      vec2 P = vec2(uv.x, 1.0 - uv.y) * uRes, c0 = uRes * 0.5;
      vec4 acc = vec4(0.0);
      for (int n = 14; n >= 0; n--) {   // da mais velha (maior, embaixo) para a mais nova (menor, por cima)
        float s = scale + float(n) * (1.0 - scale) / 14.0, al = mix(fade, 1.0, float(n) / 14.0), k = 1.0 - float(n) / 14.0;
        if (s <= 0.001) continue;
        vec2 q = wsR(P - c0 - vec2(cx, cy) * uRes * 0.5 * k, radians(120.0 * rot) * k) / s + c0;
        if (q.x < 0.0 || q.y < 0.0 || q.x > uRes.x || q.y > uRes.y) continue;
        vec2 t = vec2(q.x / uRes.x, 1.0 - q.y / uRes.y);
        vec4 c = n == 0 || uHistN < 2.0 ? texture(uTex, t) : texture(uHist, vec3(t, mod(uHistI - min(float(n), uHistN - 1.0) + uHistL, uHistL)));
        float f = 16.0 * t.x * t.y * (1.0 - t.x) * (1.0 - t.y);   // vinheta da própria cópia: a borda dela fica transparente
        acc = mix(acc, c, al * (vig > 0.0 ? min(1.0, 1.85 * pow(max(f, 1e-6), 2.0 * vig)) : 1.0));
      }
      return acc; }` },
  // LUT do Resolume 7.28: troca cada cor pela da tabela 3D (arquivo .cube), com interpolação entre os pontos; sem arquivo, passa a imagem.
  // A tabela vem de lut.js (f.lut: 'builtin:Nome' ou o caminho do .cube); o motor entrega em uLut (textura 3D) e uLutN (lado da tabela).
  { id: 'lut', name: 'LUT', desc: 'Troca as cores da imagem pelas de uma tabela 3D (arquivo .cube, como os de correção de cor de cinema), ou por uma das que vêm com o OpenLuz.', lut: true,
    params: [], rfields: { 'LUT 3D': 'lut' },
    glsl: `vec4 fx(vec2 uv){ vec4 c = texture(uTex, uv); if (uLutN < 2.0) return c;
      vec3 u = clamp(un(c), 0.0, 1.0); return pre(texture(uLut, (u * (uLutN - 1.0) + 0.5) / uLutN).rgb, c.a); }` },
  // Grid Cloner do Resolume 7.28, medido na bancada (tools/compare/sondas/caixas_rest.py; 1920×1080, unidade = altura H).
  // Cópia = a imagem inteira × Input Scale, girada por 2 × Input Rotation (anti-horário). Centros: do primeiro ao último, Width × H em x e
  // Height × H em y; Vertical Shift desce a 1ª coluna e sobe a última (± valor × H/2, linear no meio), Horizontal Shift empurra a 1ª fileira para a
  // direita; Scale afasta os centros (não aumenta a cópia); Rotation gira a grade por 2 × valor (anti-horário, as cópias não giram); Random Shift
  // no Resolume é sorteado de novo quando os controles mudam (às vezes igual para todas as cópias, às vezes uma por cópia, até ~0,4 × H): aqui é
  // um sorteio fixo por cópia, de até ± 0,45 × H × valor (não dá para igualar pixel a pixel). Ordem: Top Right = a de cima à direita é a 0 e fica por cima; Center = da mais perto do
  // centro para fora (empate como no Top Right). Delay: a cópia n mostra o quadro de n quadros atrás.
  { id: 'gridcloner', name: 'Grid Cloner', desc: 'Repete a imagem numa grade de cópias, com giro, deslocamento e atraso de uma cópia para a outra.',
    params: [P('cols', 'Colunas', 4, 1, 10, 1), P('rows', 'Fileiras', 4, 1, 10, 1), P('irot', 'Giro da entrada', 0, -180, 180, 0.1, '°'), P('iscale', 'Escala da entrada', 20, 0, 200, 0.1, ' %'),
      P('width', 'Largura', 1.2, 0, 2), P('height', 'Altura', 0.7, 0, 2), P('scale', 'Escala', 100, 0, 500, 0.1, ' %'), P('rot', 'Giro', 0, -180, 180, 0.1, '°'),
      P('vshift', 'Deslocamento vertical', 0, -1, 1), P('hshift', 'Deslocamento horizontal', 0, -1, 1), P('rshift', 'Deslocamento aleatório', 0, 0, 1),
      LIST('order', 'Ordem', ['Centro', 'Cima à direita'], ['Center', 'Top Right'], 1), P('delay', 'Atraso', 0, 0, 1, 1), COLOR('bg', 'Fundo', '#11ff6800', true)],
    rparams: { Columns: 'cols', Rows: 'rows', 'Input Rotation': 'irot', 'Input Scale': 'iscale', Width: 'width', Height: 'height', Scale: 'scale', Rotation: 'rot', 'Vertical Shift': 'vshift', 'Horiztonal Shift': 'hshift', 'Random Shift': 'rshift', Order: 'order', Delay: 'delay', Background: 'bg' },
    hist: (v, w, h) => { const n = Math.round(v.cols) * Math.round(v.rows); if (v.delay < 0.5 || n < 2) return null;
      let s = Math.min(1, Math.ceil(Math.max(0.125, v.iscale / 100) * 8) / 8); while (s > 0.125 && n * w * h * s * s * 4 > 256e6) s -= 0.125; return { n, s }; },
    uniforms: (v) => ({ uOrd: gcOrdem(Math.round(v.cols), Math.round(v.rows), v.order, v.width, v.height) }),
    glsl: `uniform float uOrd[100];
    vec2 gcR(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(p.x * c + p.y * s, -p.x * s + p.y * c); }   // anti-horário na tela (y para baixo)
    vec4 fx(vec2 uv){
      vec2 P = vec2(uv.x, 1.0 - uv.y) * uRes; float H = uRes.y;
      int C = int(cols + 0.5), R = int(rows + 0.5), N = C * R;
      float si = iscale / 100.0, ai = radians(2.0 * irot), ag = radians(2.0 * rot), hc = float(C - 1) * 0.5, hr = float(R - 1) * 0.5;
      vec4 acc = vec4(bg.rgb * bg.a, bg.a);
      if (si <= 0.0) return acc;
      for (int k = 99; k >= 0; k--) { if (k >= N) continue;
        int idx = int(uOrd[k] + 0.5), c = idx % C, r = idx / C;
        float tc = C > 1 ? (hc - float(c)) / hc : 0.0, tr = R > 1 ? (hr - float(r)) / hr : 0.0;
        vec2 o = vec2(-tc * width * H * 0.5 + hshift * H * 0.5 * tr, -tr * height * H * 0.5 + vshift * H * 0.5 * tc) * scale / 100.0;
        o = gcR(o, ag) + rshift * (vec2(hash(vec2(float(idx), 3.7)), hash(vec2(float(idx), 9.1))) - 0.5) * 0.9 * H;
        vec2 q = gcR(P - uRes * 0.5 - o, -ai) / si + uRes * 0.5;
        if (q.x < 0.0 || q.y < 0.0 || q.x > uRes.x || q.y > uRes.y) continue;
        vec2 t = vec2(q.x / uRes.x, 1.0 - q.y / uRes.y);
        vec4 s4 = uHistN > 0.0 ? texture(uHist, vec3(t, mod(uHistI - min(float(k), uHistN - 1.0) + uHistL, uHistL))) : texture(uTex, t);
        acc = s4 + acc * (1.0 - s4.a);
      }
      return acc; }` },
  { id: 'backgroundremoval', name: 'Background Removal', desc: 'Tira o fundo e deixa só a pessoa, para webcam ou qualquer clipe: os mesmos controles, presets e modelos do Resolume. Qualidade Baixa: PP-HumanSeg 192; Média: PP-MattingV2 480×384; Alta: o mesmo modelo, mais estável no tempo (rodam na placa de vídeo pelo DirectML). Dica: ponha antes do Transform.', mask: true,
    params: [P('refine', 'Refinar borda', 0.5, 0, 1), P('soft', 'Borda suave', 0.5, 0, 1), P('fill', 'Fechar buracos', 1, 0, 1, 1), P('hard', 'Máscara dura', 0, 0, 1, 1), P('specks', 'Filtrar pontinhos', 0.1, 0, 1), P('tsmooth', 'Suavidade no tempo', 0.1, 0, 1), LIST('mode', 'Modo', ['Alfa', 'Máscara'], ['Alpha', 'Mask']), P('invert', 'Inverter', 0, 0, 1, 1), LIST('quality', 'Qualidade do modelo', ['Baixa', 'Média', 'Alta'], ['Low', 'Medium', 'High'], 1)],
    rparams: { 'Refine Edge': 'refine', 'Soft Edge': 'soft', 'Fill Holes': 'fill', 'Hard Mask': 'hard', 'Filter Specks': 'specks', 'Temporal Smoothness': 'tsmooth', Mode: 'mode', Invert: 'invert', 'Model Quality': 'quality' },
    // os 7 presets do Resolume 7.29 (valores lidos pela API dele: tools/compare/sondas/br_presets.py; o 7.29 passou 3 para Medium e o Webcam para Specks 0,5)
    presets: [
      { name: 'Light-Weight', params: { refine: 0.411, soft: 1, fill: 1, hard: 0, specks: 1, tsmooth: 0, mode: 0, invert: 0, quality: 0 } },
      { name: 'Low-Light', params: { refine: 0.1, soft: 0.6, fill: 0, hard: 0, specks: 0.4, tsmooth: 0.8, mode: 0, invert: 0, quality: 1 } },
      { name: 'Moving Subject', params: { refine: 0.3, soft: 0.8, fill: 1, hard: 0, specks: 0.1, tsmooth: 0.5, mode: 0, invert: 0, quality: 1 } },
      { name: 'Multiple Subjects', params: { refine: 0.5, soft: 0.2, fill: 1, hard: 0, specks: 0.05, tsmooth: 0.7, mode: 0, invert: 0, quality: 1 } },
      { name: 'Music Video', params: { refine: 0.502, soft: 1, fill: 1, hard: 0, specks: 0, tsmooth: 0.4, mode: 0, invert: 0, quality: 1 } },
      { name: 'Static Subject', params: { refine: 0.2, soft: 0.5, fill: 1, hard: 0, specks: 0.2, tsmooth: 0.8, mode: 0, invert: 0, quality: 1 } },
      { name: 'Webcam', params: { refine: 0.5, soft: 0.8, fill: 0, hard: 0, specks: 0.5, tsmooth: 0.95, mode: 0, invert: 0, quality: 1 } },
    ],
    // A máscara chega no tamanho do modelo, já limpa e desfocada pelo processo nativo (seg-post.js), e cobre só o retângulo do clipe
    // (uMR, em uv da tela: o modelo vê o clipe sem as faixas pretas do encaixe). Aqui só é esticada, lisa. 12-36: o refino bilateral
    // que grudava a máscara na cor da imagem saía serrilhado e furado; a borda do Resolume 7.29 é larga e lisa (bancada br-lado.mjs).
    glsl: `uniform vec4 uMR;
    vec4 fx(vec2 uv){ vec4 c = tex(uv); vec2 q = (uv - uMR.xy) / uMR.zw;
      float m = (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) ? 0.0 : texture(uPrev, q).r;
      if (invert > 0.5) m = 1.0 - m;
      if (mode > 0.5) return vec4(vec3(m), 1.0);
      return c * m; }` },
  // Adesivos (plano 21-02, pedido do Felipe em 2026-12-11; maquete adesivos-camera-mockup.html): PNGs presos na cara, nos olhos,
  // na boca, no nariz ou nas mãos de quem aparece na imagem. A lista fica em f.adesivos (adesivos.js); os pontos vêm do processo
  // do rosto (YuNet + mãos do MediaPipe em ONNX), e o motor desenha os PNGs numa camada (uAds) que entra por cima da imagem.
  { id: 'adesivos', name: 'Adesivos', desc: 'Põe PNGs presos na cara, nos olhos, na boca, no nariz ou nas mãos de quem aparece na imagem (câmera, vídeo, celular), acompanhando o movimento, como filtro de Instagram. Acha rosto e mãos aqui no PC, sem internet, e não guarda nada. Vários ao mesmo tempo: o de cima da lista fica na frente.', adesivos: true,
    params: [LIST('lado', 'Esquerdo/direito', ['Da pessoa', 'Como na imagem'], ['Person', 'Image']), { key: 'marca', label: 'Mostrar os pontos achados', def: 0, min: 0, max: 1, step: 1, unit: '', bool: true }],
    glsl: `vec4 fx(vec2 uv){ vec4 b = tex(uv); vec4 s = texture(uAds, uv); return s + b * (1.0 - s.a); }` },
  { id: 'addsubtract', name: 'Add Subtract', desc: 'Soma ou tira um tanto de cada canal de cor.', params: [P('r', 'Vermelho', 0, -1, 1), P('g', 'Verde', 0, -1, 1), P('b', 'Azul', 0, -1, 1)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); return pre(un(c) + vec3(r, g, b), c.a); }` },
  { id: 'automask', name: 'Auto Mask', desc: 'O brilho da própria imagem vira a transparência dela.', params: [P('invert', 'Inverter', 0, 0, 1, 1), P('gain', 'Ganho', 1, 0.2, 4, 0.05)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); float l = clamp(lum(un(c)) * gain, 0.0, 1.0); if (invert > 0.5) l = 1.0 - l; return pre(un(c), c.a * l); }` },
  { id: 'bendoscope', name: 'Bendoscope', desc: 'Caleidoscópio que dobra a imagem em fatias curvas.', params: [P('div', 'Divisões', 6, 2, 24, 1), P('bend', 'Dobra', 1, 0.3, 3, 0.05), P('rot', 'Giro', 0, -2, 2, 0.05)],
    glsl: `vec4 fx(vec2 uv){ vec2 p = uv - 0.5; p.x *= ar(); float a = atan(p.y, p.x) + uTime * rot, r = pow(length(p) * 2.0, bend) * 0.5; float seg = 6.2831853 / div; a = mod(a, seg); a = abs(a - seg * 0.5); vec2 q = vec2(cos(a), sin(a)) * r; q.x /= ar(); return tex(q + 0.5); }` },
  { id: 'bloom', name: 'Bloom', desc: 'As partes claras brilham e vazam para fora.', params: [P('threshold', 'Limiar', 0.6, 0, 1), P('amount', 'Quantidade', 0.8, 0, 3, 0.05), P('size', 'Tamanho', 0.5, 0, 1)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec3 g = vec3(0.0); float rr = size * 16.0; for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) { vec4 s = tex(uv + vec2(float(i), float(j)) * rr / uRes); g += max(un(s) - threshold, 0.0) * s.a; } g /= 49.0; return vec4(c.rgb + g * amount, c.a); }` },
  { id: 'blow', name: 'Blow', desc: 'Sopra a imagem para fora a partir de um ponto.', params: [P('amount', 'Força', 0.3, -1, 1), P('x', 'Centro X', 0, -1, 1), P('y', 'Centro Y', 0, -1, 1)],
    glsl: `vec4 fx(vec2 uv){ vec2 c0 = vec2(0.5 + x * 0.5, 0.5 + y * 0.5); vec2 p = uv - c0; float d = length(p * vec2(ar(), 1.0)); p *= 1.0 - amount * exp(-d * d * 4.0); return texIn(c0 + p); }` },
  { id: 'chromakey', name: 'ChromaKey', desc: 'Tira uma cor (o verde do fundo, por exemplo).', params: [HUE('hue', 'Matiz', 0.33), P('tol', 'Tolerância', 0.25, 0, 1), P('soft', 'Suavidade', 0.1, 0, 0.5), P('minsat', 'Saturação mínima', 0.3, 0, 1)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec3 h = rgb2hsv(un(c)); float d = abs(h.x - hue); d = min(d, 1.0 - d); float k = 1.0 - smoothstep(tol, tol + soft, d / 0.5); k *= smoothstep(minsat - 0.1, minsat, h.y); return pre(un(c), c.a * (1.0 - k)); }` },
  { id: 'circles', name: 'Circles', desc: 'A imagem vira círculos, maiores onde é mais claro.', params: [P('size', 'Tamanho', 24, 4, 120, 1, ' px'), P('bg', 'Fundo preto', 1, 0, 1, 1)],
    glsl: `vec4 fx(vec2 uv){ vec2 g = uv * uRes / size; vec2 cell = floor(g) + 0.5; vec4 c = tex(cell * size / uRes); float l = lum(un(c)); float d = length(fract(g) - 0.5); float v = 1.0 - smoothstep(l * 0.5 - 0.05, l * 0.5 + 0.05, d); return bg > 0.5 ? vec4(un(c) * v * c.a, c.a) : pre(un(c), c.a * v); }` },
  { id: 'colorpass', name: 'Color Pass', desc: 'Só uma faixa de cor fica colorida; o resto vira cinza.', params: [HUE('hue', 'Matiz', 0), P('range', 'Faixa', 0.1, 0.01, 0.5), P('soft', 'Suavidade', 0.05, 0, 0.3)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec3 u = un(c), h = rgb2hsv(u); float d = abs(h.x - hue); d = min(d, 1.0 - d); float k = 1.0 - smoothstep(range, range + soft, d); return pre(mix(vec3(lum(u)), u, k), c.a); }` },
  { id: 'crop', name: 'Crop', desc: 'Recorta as bordas.', params: [P('l', 'Esquerda', 0, 0, 1), P('r', 'Direita', 0, 0, 1), P('t', 'Cima', 0, 0, 1), P('b', 'Baixo', 0, 0, 1), P('soft', 'Suavidade', 0, 0, 0.3)],
    glsl: `vec4 fx(vec2 uv){ float e = soft + 0.001; float k = smoothstep(l - e, l + e, uv.x) * smoothstep(r - e, r + e, 1.0 - uv.x) * smoothstep(b - e, b + e, uv.y) * smoothstep(t - e, t + e, 1.0 - uv.y); return tex(uv) * k; }` },
  { id: 'cubetiles', name: 'Cube Tiles', desc: 'Ladrilhos que giram como cubos.', params: [P('n', 'Ladrilhos', 6, 1, 24, 1), P('speed', 'Velocidade', 0.5, -3, 3, 0.05), P('spread', 'Desencontro', 0.5, 0, 1)],
    glsl: `vec4 fx(vec2 uv){ vec2 g = uv * vec2(n * ar(), n); vec2 cell = floor(g); vec2 loc = fract(g) - 0.5; float a = uTime * speed + hash(cell) * 6.2831853 * spread; loc = rot2(loc, a); float sc = abs(cos(a * 0.5)) * 0.7 + 0.3; loc /= sc; if (abs(loc.x) > 0.5 || abs(loc.y) > 0.5) return vec4(0.0); vec4 c = tex((cell + loc + 0.5) / vec2(n * ar(), n)); return vec4(c.rgb * (0.6 + 0.4 * sc), c.a); }` },
  { id: 'delayrgb', name: 'Delay RGB', desc: 'Cada canal de cor mostra um quadro mais antigo: o vermelho, o verde e o azul se descolam no movimento (ficha do Resolume: R delay, G delay, B delay).', ring: true,
    params: [P('rd', 'Atraso R', 0, 0, 1), P('gd', 'Atraso G', 0.15, 0, 1), P('bd', 'Atraso B', 0.3, 0, 1)], rparams: { 'R delay': 'rd', 'G delay': 'gd', 'B delay': 'bd' },
    // Medido na bancada (2026-10-25): é uma fila de quadros renderizados (1,0 = 40 quadros, ver RING_FRAMES no engine.js), não uma
    // mistura com o quadro anterior; ao trocar de clipe os três canais mostram o clipe novo de uma vez. O motor entrega em uDelR/uDelG/uDelB
    // o quadro de cada canal; o alfa fica o maior dos três.
    glsl: `vec4 fx(vec2 uv){ vec4 r = texture(uDelR, uv), g = texture(uDelG, uv), b = texture(uDelB, uv); return vec4(r.r, g.g, b.b, max(r.a, max(g.a, b.a))); }` },
  { id: 'dilate', name: 'Dilate', desc: 'Engorda as partes claras.', params: [P('radius', 'Raio', 2, 1, 6, 1, ' px'), P('dark', 'Escuros', 0, 0, 1, 1)],
    glsl: `vec4 fx(vec2 uv){ vec4 best = tex(uv); float bl = lum(best.rgb); for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) { if (abs(float(i)) > radius || abs(float(j)) > radius) continue; vec4 s = tex(uv + vec2(float(i), float(j)) / uRes); float l = lum(s.rgb); if (dark > 0.5 ? l < bl : l > bl) { bl = l; best = s; } } return best; }` },
  { id: 'displace', name: 'Displace', desc: 'Desloca a imagem pelo próprio brilho.', params: [P('amount', 'Força', 0.3, -1, 1), P('angle', 'Ângulo', 0, 0, 6.28, 0.05)],
    glsl: `vec4 fx(vec2 uv){ float d = (lum(un(tex(uv))) - 0.5) * amount * 0.3; return texIn(uv + vec2(cos(angle), sin(angle)) * d); }` },
  { id: 'distortion', name: 'Distortion', desc: 'Ondas que saem do centro.', params: [P('amount', 'Força', 0.3, 0, 1), P('freq', 'Frequência', 10, 1, 40, 0.5), P('speed', 'Velocidade', 1, -5, 5, 0.1)],
    glsl: `vec4 fx(vec2 uv){ vec2 p = (uv - 0.5) * vec2(ar(), 1.0); float d = length(p); float w = sin(d * freq - uTime * speed * 3.0) * amount * 0.05; return texIn(uv + normalize(p + 1e-5) * w); }` },
  { id: 'dither', name: 'Dither', desc: 'Poucas cores com pontilhado, como impressão antiga.', params: [P('levels', 'Níveis', 2, 2, 8, 1), P('size', 'Tamanho', 2, 1, 8, 1, ' px')],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec2 q = floor(uv * uRes / size); float bayer[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0); int idx = int(mod(q.x, 4.0)) + int(mod(q.y, 4.0)) * 4; float th = (bayer[idx] + 0.5) / 16.0; vec3 u = un(c) * (levels - 1.0); vec3 r = floor(u + th) / (levels - 1.0); return pre(r, c.a); }` },
  { id: 'dropshadow', name: 'Drop Shadow', desc: 'Sombra atrás da imagem.', params: [P('x', 'Deslocamento X', 0.02, -0.2, 0.2, 0.005), P('y', 'Deslocamento Y', -0.02, -0.2, 0.2, 0.005), P('opacity', 'Opacidade', 0.7, 0, 1), P('blur', 'Desfoque', 0.3, 0, 1)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); float a = 0.0; float rr = blur * 10.0; for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) a += texIn(uv - vec2(x, y) + vec2(float(i), float(j)) * rr / uRes).a; a = a / 25.0 * opacity; return over(vec4(0.0, 0.0, 0.0, a), c); }` },
  { id: 'fisheye', name: 'Fish Eye', desc: 'Lente olho de peixe.', params: [P('amount', 'Força', 0.5, -1, 1), P('zoom', 'Zoom', 1, 0.5, 2, 0.01)],
    glsl: `vec4 fx(vec2 uv){ vec2 p = (uv - 0.5) * vec2(ar(), 1.0) * 2.0 / zoom; float r = length(p); float k = 1.0 + amount * r * r; p = p / k; return texIn(p / vec2(ar(), 1.0) * 0.5 + 0.5); }` },
  { id: 'fragment', name: 'Fragment', desc: 'Várias cópias giradas e afastadas do centro.', params: [P('n', 'Fragmentos', 3, 1, 8, 1), P('dist', 'Distância', 0.2, 0, 1), P('rot', 'Giro', 0, -3.14, 3.14, 0.01), P('scale', 'Escala', 0.8, 0.2, 2, 0.01)],
    glsl: `vec4 fx(vec2 uv){ vec4 acc = vec4(0.0); for (int i = 0; i < 8; i++) { if (float(i) >= n) break; float a = rot + 6.2831853 * float(i) / n; vec2 off = vec2(cos(a), sin(a)) * dist * 0.5; vec2 p = rot2((uv - 0.5 - off) * vec2(ar(), 1.0), -a) / vec2(ar(), 1.0) / scale + 0.5; acc = over(acc, texIn(p)); } return acc; }` },
  { id: 'freeze', name: 'Freeze', desc: 'Congela o quadro atual enquanto estiver ligado.', feedback: true, params: [P('frozen', 'Congelado', 1, 0, 1, 1)],
    glsl: `vec4 fx(vec2 uv){ return frozen > 0.5 ? prv(uv) : tex(uv); }` },
  { id: 'goo', name: 'Goo', desc: 'A imagem escorre como gosma.', params: [P('amount', 'Força', 0.3, 0, 1), P('speed', 'Velocidade', 0.5, 0, 3, 0.05), P('scale', 'Escala', 3, 0.5, 10, 0.1)],
    glsl: `vec4 fx(vec2 uv){ vec2 p = uv * scale; float t = uTime * speed; vec2 d = vec2(vnoise(p + vec2(t, 0.0)), vnoise(p + vec2(0.0, t) + 7.3)) - 0.5; return texIn(uv + d * amount * 0.3); }` },
  { id: 'grid', name: 'Grid', desc: 'Grade de linhas por cima.', params: [P('n', 'Células', 8, 1, 64, 1), P('width', 'Largura', 0.05, 0.005, 0.5, 0.005), HUE('hue', 'Matiz', 0), P('bright', 'Brilho', 1, 0, 1)],
    glsl: `vec4 fx(vec2 uv){ vec2 g = fract(uv * vec2(n * ar(), n)); float line = step(g.x, width) + step(1.0 - width, g.x) + step(g.y, width) + step(1.0 - width, g.y); vec3 col = hsv2rgb(vec3(hue, bright > 0.99 ? 0.0 : 1.0, bright)); return over(tex(uv), vec4(col, 1.0) * clamp(line, 0.0, 1.0)); }` },
  { id: 'hatched', name: 'Hatched', desc: 'Hachuras de desenho a lápis.', params: [P('density', 'Densidade', 60, 10, 200, 1), P('angle', 'Ângulo', 0.785, 0, 3.14, 0.01)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); float l = lum(un(c)); vec2 p = rot2(uv * vec2(ar(), 1.0), angle) * density; float h1 = step(0.5, fract(p.y)), h2 = step(0.5, fract(p.x)), h3 = step(0.5, fract(p.y * 2.0 + p.x)); float v = 1.0; if (l < 0.75) v = min(v, h1); if (l < 0.5) v = min(v, h2); if (l < 0.25) v = min(v, h3); return pre(vec3(v), c.a); }` },
  { id: 'heat', name: 'Heat', desc: 'Câmera térmica: preto, vermelho, amarelo, branco.', params: [P('amount', 'Quantidade', 1, 0, 1)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec3 u = un(c); float l = lum(u); vec3 h = l < 0.33 ? mix(vec3(0.0), vec3(1.0, 0.0, 0.0), l / 0.33) : l < 0.66 ? mix(vec3(1.0, 0.0, 0.0), vec3(1.0, 1.0, 0.0), (l - 0.33) / 0.33) : mix(vec3(1.0, 1.0, 0.0), vec3(1.0), (l - 0.66) / 0.34); return pre(mix(u, h, amount), c.a); }` },
  { id: 'infinitezoom', name: 'Infinite Zoom', desc: 'Zoom sem fim para dentro (ou para fora) da própria imagem.', feedback: true, params: [P('zoom', 'Zoom', 1.02, 0.9, 1.2, 0.002), P('amount', 'Quantidade', 0.9, 0, 1), P('rot', 'Giro', 0, -0.2, 0.2, 0.002)],
    glsl: `vec4 fx(vec2 uv){ vec2 p = rot2((uv - 0.5) * vec2(ar(), 1.0) / zoom, rot) / vec2(ar(), 1.0) + 0.5; vec4 c = tex(uv), q = prv(p); return mix(c, over(c, q * amount), amount); }` },
  { id: 'iterate', name: 'Iterate', desc: 'Cópias em cadeia, cada uma movida, girada e reduzida.', params: [P('n', 'Cópias', 4, 1, 8, 1), P('x', 'Passo X', 0.05, -0.5, 0.5, 0.005), P('y', 'Passo Y', 0.05, -0.5, 0.5, 0.005), P('rot', 'Giro', 0.1, -1, 1, 0.01), P('scale', 'Escala', 0.9, 0.5, 1.2, 0.01), P('fade', 'Esmaecer', 0.2, 0, 1)],
    glsl: `vec4 fx(vec2 uv){ vec4 acc = vec4(0.0); for (int i = 7; i >= 0; i--) { if (float(i) >= n) continue; float k = float(i); vec2 p = rot2((uv - 0.5 - vec2(x, y) * k) * vec2(ar(), 1.0), -rot * k) / vec2(ar(), 1.0) / pow(scale, k) + 0.5; acc = over(acc, texIn(p) * pow(1.0 - fade, k)); } return acc; }` },
  { id: 'keystone', name: 'Keystone', desc: 'Puxa os quatro cantos, como um trapézio.', params: [P('tlx', 'Cima-esq. X', 0, -0.5, 0.5, 0.005), P('tly', 'Cima-esq. Y', 0, -0.5, 0.5, 0.005), P('trx', 'Cima-dir. X', 0, -0.5, 0.5, 0.005), P('try', 'Cima-dir. Y', 0, -0.5, 0.5, 0.005), P('blx', 'Baixo-esq. X', 0, -0.5, 0.5, 0.005), P('bly', 'Baixo-esq. Y', 0, -0.5, 0.5, 0.005), P('brx', 'Baixo-dir. X', 0, -0.5, 0.5, 0.005), P('bry', 'Baixo-dir. Y', 0, -0.5, 0.5, 0.005)],
    glsl: `vec2 bil(vec2 s){ vec2 bl = vec2(0.0 + blx, 0.0 + bly), br = vec2(1.0 + brx, 0.0 + bry), tl = vec2(0.0 + tlx, 1.0 + tly), tr = vec2(1.0 + trx, 1.0 + try); return mix(mix(bl, br, s.x), mix(tl, tr, s.x), s.y); }
vec4 fx(vec2 uv){ vec2 s = uv; for (int i = 0; i < 4; i++) { vec2 f = bil(s) - uv; vec2 dx = (bil(s + vec2(0.001, 0.0)) - bil(s)) / 0.001, dy = (bil(s + vec2(0.0, 0.001)) - bil(s)) / 0.001; float det = dx.x * dy.y - dx.y * dy.x; if (abs(det) < 1e-6) break; s -= vec2(dy.y * f.x - dy.x * f.y, -dx.y * f.x + dx.x * f.y) / det; } return texIn(s); }` },
  { id: 'keystonecrop', name: 'Keystone Crop', desc: 'Recorta por um quadrilátero de quatro cantos.', params: [P('tlx', 'Cima-esq. X', 0, 0, 1, 0.005), P('tly', 'Cima-esq. Y', 1, 0, 1, 0.005), P('trx', 'Cima-dir. X', 1, 0, 1, 0.005), P('try', 'Cima-dir. Y', 1, 0, 1, 0.005), P('blx', 'Baixo-esq. X', 0, 0, 1, 0.005), P('bly', 'Baixo-esq. Y', 0, 0, 1, 0.005), P('brx', 'Baixo-dir. X', 1, 0, 1, 0.005), P('bry', 'Baixo-dir. Y', 0, 0, 1, 0.005), P('soft', 'Suavidade', 0.01, 0, 0.2, 0.005)],
    glsl: `float side(vec2 a, vec2 b, vec2 p){ return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x); }
vec4 fx(vec2 uv){ vec2 A = vec2(blx, bly), B = vec2(brx, bry), C = vec2(trx, try), D = vec2(tlx, tly); float e = soft + 0.0005; float k = smoothstep(-e, e, side(A, B, uv)) * smoothstep(-e, e, side(B, C, uv)) * smoothstep(-e, e, side(C, D, uv)) * smoothstep(-e, e, side(D, A, uv)); return tex(uv) * k; }` },
  { id: 'keystonemask', name: 'Keystone Mask', desc: 'Máscara de quatro cantos, com inversão.', params: [P('tlx', 'Cima-esq. X', 0.1, 0, 1, 0.005), P('tly', 'Cima-esq. Y', 0.9, 0, 1, 0.005), P('trx', 'Cima-dir. X', 0.9, 0, 1, 0.005), P('try', 'Cima-dir. Y', 0.9, 0, 1, 0.005), P('blx', 'Baixo-esq. X', 0.1, 0, 1, 0.005), P('bly', 'Baixo-esq. Y', 0.1, 0, 1, 0.005), P('brx', 'Baixo-dir. X', 0.9, 0, 1, 0.005), P('bry', 'Baixo-dir. Y', 0.1, 0, 1, 0.005), P('soft', 'Suavidade', 0.02, 0, 0.3, 0.005), P('invert', 'Inverter', 0, 0, 1, 1)],
    glsl: `float side(vec2 a, vec2 b, vec2 p){ return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x); }
vec4 fx(vec2 uv){ vec2 A = vec2(blx, bly), B = vec2(brx, bry), C = vec2(trx, try), D = vec2(tlx, tly); float e = soft + 0.0005; float k = smoothstep(-e, e, side(A, B, uv)) * smoothstep(-e, e, side(B, C, uv)) * smoothstep(-e, e, side(C, D, uv)) * smoothstep(-e, e, side(D, A, uv)); if (invert > 0.5) k = 1.0 - k; return tex(uv) * k; }` },
  { id: 'kuwahara', name: 'Kuwahara', desc: 'Pintura a óleo: manchas lisas com bordas firmes.', params: [P('radius', 'Raio', 3, 1, 6, 1, ' px')],
    glsl: `vec4 fx(vec2 uv){ vec3 best = vec3(0.0); float bv = 1e9; vec4 c0 = tex(uv); for (int q = 0; q < 4; q++) { vec2 sgn = vec2(q == 0 || q == 3 ? 1.0 : -1.0, q < 2 ? 1.0 : -1.0); vec3 m = vec3(0.0), m2 = vec3(0.0); float n = 0.0; for (int i = 0; i <= 3; i++) for (int j = 0; j <= 3; j++) { if (float(i) > radius || float(j) > radius) continue; vec3 s = un(tex(uv + sgn * vec2(float(i), float(j)) / uRes)); m += s; m2 += s * s; n += 1.0; } m /= n; m2 = m2 / n - m * m; float v = m2.r + m2.g + m2.b; if (v < bv) { bv = v; best = m; } } return pre(best, c0.a); }` },
  { id: 'levels', name: 'Levels', desc: 'Níveis de entrada, gama e saída, como no Photoshop.', params: [P('inb', 'Preto de entrada', 0, 0, 1), P('inw', 'Branco de entrada', 1, 0, 1), P('gamma', 'Gama', 1, 0.1, 5, 0.05), P('outb', 'Preto de saída', 0, 0, 1), P('outw', 'Branco de saída', 1, 0, 1)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec3 u = clamp((un(c) - inb) / max(inw - inb, 0.001), 0.0, 1.0); u = pow(u, vec3(1.0 / gamma)); return pre(mix(vec3(outb), vec3(outw), u), c.a); }` },
  { id: 'linearcloner', name: 'Linear Cloner', desc: 'Cópias em fila numa direção.', params: [P('n', 'Cópias', 4, 1, 8, 1), P('dist', 'Distância', 0.15, -0.5, 0.5, 0.005), P('angle', 'Ângulo', 0, 0, 6.28, 0.05), P('scale', 'Escala no fim', 1, 0.2, 2, 0.01), P('rot', 'Giro no fim', 0, -3.14, 3.14, 0.01)],
    glsl: `vec4 fx(vec2 uv){ vec4 acc = vec4(0.0); for (int i = 7; i >= 0; i--) { if (float(i) >= n) continue; float k = n > 1.0 ? float(i) / (n - 1.0) : 0.0; vec2 off = vec2(cos(angle), sin(angle)) * dist * float(i); float sc = mix(1.0, scale, k); vec2 p = rot2((uv - 0.5 - off) * vec2(ar(), 1.0), -rot * k) / vec2(ar(), 1.0) / sc + 0.5; acc = over(acc, texIn(p)); } return acc; }` },
  { id: 'mask', name: 'Mask', desc: 'Máscara redonda ou retangular, com suavidade.', params: [P('shape', 'Forma', 0, 0, 1, 1), P('w', 'Largura', 0.6, 0, 2, 0.01), P('h', 'Altura', 0.6, 0, 2, 0.01), P('x', 'Centro X', 0, -1, 1), P('y', 'Centro Y', 0, -1, 1), P('soft', 'Suavidade', 0.05, 0, 0.5), P('invert', 'Inverter', 0, 0, 1, 1)],
    glsl: `vec4 fx(vec2 uv){ vec2 p = (uv - 0.5 - vec2(x, y) * 0.5) * 2.0; p.x *= ar(); float d = shape < 0.5 ? length(p / vec2(w * ar(), h) * vec2(1.0, 1.0) / vec2(1.0, 1.0) / vec2(1.0)) : max(abs(p.x) / (w * ar()), abs(p.y) / h); float k = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, d); if (invert > 0.5) k = 1.0 - k; return tex(uv) * k; }` },
  // Shape Mask do Resolume 7.28, medido na bancada em branco.png: tamanho = Escala% × altura do quadro. Quadrado: lado = tamanho.
  // Círculo: diâmetro. Triângulo: equilátero, vértice para cima, lado = tamanho. Pentágono: vértice para cima, apótema = tamanho/2.
  // Hexágono e octógono: lado reto em cima, apótema = tamanho/2. Hexagrama: dois triângulos, raio = tamanho/2. Feather = rampa
  // suave de 0 a 0,48 × valor, em pixels, para dentro da borda. Posição em meias-alturas (0,5 = um quarto da altura; Y para cima).
  { id: 'shapemask', name: 'Shape Mask', desc: 'Máscara em forma geométrica: quadrado, círculo, triângulo, pentágono, hexágono, octógono ou hexagrama, com suavidade, tamanho, giro e posição.',
    params: [LIST('shape', 'Forma', ['Quadrado', 'Círculo', 'Triângulo', 'Pentágono', 'Hexágono', 'Octógono', 'Hexagrama'], ['Square', 'Circle', 'Triangle', 'Pentagon', 'Hexagon', 'Octagon', 'Hexagram']), P('feather', 'Suavidade', 4, 0, 300, 1, ' px'), P('scale', 'Escala', 60, 0, 200, 1, ' %'), P('rot', 'Giro', 0, -180, 180, 1, ' °'), P('px', 'Posição X', 0, -2, 2, 0.01), P('py', 'Posição Y', 0, -2, 2, 0.01), P('invert', 'Inverter', 0, 0, 1, 1)],
    rparams: { Shape: 'shape', Feather: 'feather', Scale: 'scale', Rotation: 'rot', 'Position X': 'px', 'Position Y': 'py', Invert: 'invert' },
    glsl: `
    // distância com sinal (px, positiva fora) de um polígono regular de n lados e apótema A; vtx: vértice para cima (1) ou lado reto em cima (0)
    float sdReg(vec2 p, float n, float A, float vtx) { float seg = 6.2831853 / n; float a = atan(p.x, p.y); float b = vtx > 0.5 ? (floor(a / seg) + 0.5) * seg : floor(a / seg + 0.5) * seg; return dot(p, vec2(sin(b), cos(b))) - A; }
    vec4 fx(vec2 uv){
      vec2 p = (uv - 0.5) * uRes;                                                           // pixels, origem no centro (o uv já tem y para cima)
      p -= vec2(px, py) * uRes.y * 0.5;                                                     // posição em meias-alturas
      float c = cos(radians(-rot)), s = sin(radians(-rot)); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);   // giro positivo = horário, como no Resolume
      float size = scale / 100.0 * uRes.y, h = size * 0.5; float d;
      int sh = int(shape + 0.5);
      if (sh == 0) { vec2 q = abs(p) - h; d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
      else if (sh == 1) d = length(p) - h;
      else if (sh == 2) d = sdReg(p, 3.0, size / 3.4641016, 1.0);
      else if (sh == 3) d = sdReg(p, 5.0, h, 1.0);
      else if (sh == 4) d = sdReg(p, 6.0, h, 0.0);
      else if (sh == 5) d = sdReg(p, 8.0, h, 0.0);
      else d = min(sdReg(p, 3.0, h * 0.5, 1.0), sdReg(-p, 3.0, h * 0.5, 1.0));
      float f = max(feather * 0.48, 0.75);
      float k = 1.0 - smoothstep(-f, 0.0, d);
      if (invert > 0.5) k = 1.0 - k;
      return tex(uv) * k; }` },
  { id: 'metashape', name: 'Meta Shape', desc: 'Um polígono girando por cima, como máscara ou como forma.', params: [P('sides', 'Lados', 5, 3, 12, 1), P('size', 'Tamanho', 0.5, 0.05, 1.5, 0.01), P('rot', 'Giro', 0.3, -3, 3, 0.05), P('soft', 'Suavidade', 0.02, 0, 0.3, 0.005), P('mode', 'Modo', 0, 0, 1, 1)],
    glsl: `vec4 fx(vec2 uv){ vec2 p = (uv - 0.5) * vec2(ar(), 1.0) * 2.0; float a = atan(p.y, p.x) + uTime * rot; float seg = 6.2831853 / sides; float d = cos(floor(0.5 + a / seg) * seg - a) * length(p); float k = 1.0 - smoothstep(size - soft, size + soft, d); vec4 c = tex(uv); return mode < 0.5 ? c * k : over(c, vec4(vec3(1.0), 1.0) * k * 0.8); }` },
  { id: 'particlesystem', name: 'Particle System', desc: 'Partículas que caem ou sobem por cima da imagem.', params: [P('n', 'Partículas', 40, 1, 64, 1), P('size', 'Tamanho', 0.01, 0.002, 0.08, 0.001), P('speed', 'Velocidade', 0.3, -2, 2, 0.05), P('gravity', 'Gravidade', -0.3, -2, 2, 0.05), P('wind', 'Vento', 0, -1, 1, 0.05), HUE('hue', 'Matiz', 0.1), P('sat', 'Saturação', 0.5, 0, 1)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec3 add = vec3(0.0); vec3 col = hsv2rgb(vec3(hue, sat, 1.0)); for (int i = 0; i < 64; i++) { if (float(i) >= n) break; float s = float(i) * 1.37; float life = 3.0 + hash(vec2(s, 1.0)) * 4.0; float t = mod(uTime * abs(speed) + hash(vec2(s, 2.0)) * life, life); float x0 = hash(vec2(s, 3.0)), y0 = hash(vec2(s, 4.0)); vec2 pos = vec2(x0 + wind * t * 0.2 + (hash(vec2(s, 5.0)) - 0.5) * t * 0.1, y0 + gravity * t * 0.15 * sign(speed + 1e-5)); pos = fract(pos); float d = length((uv - pos) * vec2(ar(), 1.0)); float g = exp(-d * d / (size * size)) * (1.0 - t / life); add += col * g; } return vec4(c.rgb + add, clamp(c.a + length(add), 0.0, 1.0)); }` },
  { id: 'pixelblur', name: 'Pixel Blur', desc: 'Blocos borrados.', params: [P('size', 'Bloco', 12, 2, 64, 1, ' px'), P('amount', 'Desfoque', 0.5, 0, 1)],
    glsl: `vec4 fx(vec2 uv){ vec2 b = floor(uv * uRes / size) * size + size * 0.5; vec4 s = vec4(0.0); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += tex((b + vec2(float(i), float(j)) * size * amount) / uRes); return s / 9.0; }` },
  { id: 'pixelhighpass', name: 'Pixel High Pass', desc: 'Só os detalhes finos; o resto vira cinza.', params: [P('radius', 'Raio', 4, 1, 16, 1, ' px'), P('amount', 'Quantidade', 1, 0, 2, 0.05)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec3 bl = vec3(0.0); for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) bl += un(tex(uv + vec2(float(i), float(j)) * radius / 2.0 / uRes)); bl /= 25.0; return pre(mix(un(c), 0.5 + (un(c) - bl), amount), c.a); }` },
  { id: 'pointgrid', name: 'Point Grid', desc: 'Pontos numa grade, com a cor da imagem.', params: [P('size', 'Espaçamento', 16, 4, 80, 1, ' px'), P('dotsize', 'Ponto', 0.3, 0.05, 1), P('bg', 'Fundo preto', 1, 0, 1, 1)],
    glsl: `vec4 fx(vec2 uv){ vec2 g = uv * uRes / size; vec2 cell = floor(g) + 0.5; vec4 c = tex(cell * size / uRes); float d = length(fract(g) - 0.5); float v = 1.0 - smoothstep(dotsize * 0.5 - 0.05, dotsize * 0.5 + 0.05, d); return bg > 0.5 ? vec4(un(c) * v * c.a, c.a) : pre(un(c), c.a * v); }` },
  { id: 'polarkaleido', name: 'PolarKaleido', desc: 'Caleidoscópio em coordenadas polares.', params: [P('seg', 'Segmentos', 8, 1, 32, 1), P('zoom', 'Zoom', 1, 0.2, 4, 0.01), P('rot', 'Giro', 0, -2, 2, 0.05)],
    glsl: `vec4 fx(vec2 uv){ vec2 p = (uv - 0.5) * vec2(ar(), 1.0); float a = atan(p.y, p.x) + uTime * rot; float r = length(p) * 2.0 * zoom; float u = fract(a / 6.2831853 * seg); u = abs(u * 2.0 - 1.0); return tex(vec2(u, fract(r))); }` },
  { id: 'polkadot', name: 'Polkadot', desc: 'Bolinhas por cima da imagem.', params: [P('size', 'Tamanho', 40, 8, 200, 1, ' px'), P('dotsize', 'Bolinha', 0.5, 0.05, 1), HUE('hue', 'Matiz', 0.95), P('bright', 'Brilho', 1, 0, 1)],
    glsl: `vec4 fx(vec2 uv){ vec2 g = uv * uRes / size; float d = length(fract(g) - 0.5); float v = 1.0 - smoothstep(dotsize * 0.5 - 0.02, dotsize * 0.5 + 0.02, d); vec3 col = hsv2rgb(vec3(hue, 0.8, bright)); return over(tex(uv), vec4(col, 1.0) * v); }` },
  { id: 'radar', name: 'Radar', desc: 'Uma varredura girando, que deixa rastro.', feedback: true, params: [P('speed', 'Velocidade', 0.5, -3, 3, 0.05), P('decay', 'Rastro', 0.95, 0.5, 0.995, 0.005), P('width', 'Largura', 0.3, 0.02, 1.5, 0.01)],
    glsl: `vec4 fx(vec2 uv){ vec2 p = (uv - 0.5) * vec2(ar(), 1.0); float a = atan(p.y, p.x); float sweep = uTime * speed * 2.0; float d = mod(sweep - a, 6.2831853); float w = 1.0 - smoothstep(0.0, width, d); vec4 c = tex(uv), q = prv(uv); return max(q * decay, c * w); }` },
  { id: 'radialcloner', name: 'Radial Cloner', desc: 'Cópias em volta do centro.', params: [P('n', 'Cópias', 6, 1, 8, 1), P('radius', 'Raio', 0.3, 0, 1, 0.005), P('scale', 'Escala', 0.5, 0.1, 2, 0.01), P('rot', 'Giro', 0, -3, 3, 0.05), P('face', 'Virar para o centro', 1, 0, 1, 1)],
    glsl: `vec4 fx(vec2 uv){ vec4 acc = vec4(0.0); for (int i = 0; i < 8; i++) { if (float(i) >= n) break; float a = uTime * rot + 6.2831853 * float(i) / n; vec2 off = vec2(cos(a), sin(a)) * radius * 0.5; vec2 p = (uv - 0.5 - off) * vec2(ar(), 1.0); if (face > 0.5) p = rot2(p, -a); p = p / vec2(ar(), 1.0) / scale + 0.5; acc = over(acc, texIn(p)); } return acc; }` },
  { id: 'raster', name: 'Raster', desc: 'Linhas de varredura, como TV antiga.', params: [P('size', 'Linha', 4, 1, 32, 1, ' px'), P('amount', 'Quantidade', 0.6, 0, 1), P('speed', 'Velocidade', 0, -5, 5, 0.1)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); float l = step(0.5, fract((uv.y * uRes.y + uTime * speed * 60.0) / size)); return vec4(c.rgb * (1.0 - amount * l), c.a); }` },
  { id: 'recolor', name: 'Recolor', desc: 'Pinta os escuros, os meios e os claros com três cores.', params: [HUE('h1', 'Matiz escuro', 0.66), HUE('h2', 'Matiz médio', 0.85), HUE('h3', 'Matiz claro', 0.12), P('amount', 'Quantidade', 1, 0, 1)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec3 u = un(c); float l = lum(u); vec3 c1 = hsv2rgb(vec3(h1, 1.0, 0.35)), c2 = hsv2rgb(vec3(h2, 0.8, 0.8)), c3 = hsv2rgb(vec3(h3, 0.5, 1.0)); vec3 r = l < 0.5 ? mix(c1, c2, l * 2.0) : mix(c2, c3, (l - 0.5) * 2.0); return pre(mix(u, r, amount), c.a); }` },
  { id: 'reveal', name: 'Reveal', desc: 'Revela a imagem com uma cortina, numa direção.', params: [P('pos', 'Posição', 0.5, 0, 1), P('angle', 'Ângulo', 0, 0, 6.28, 0.05), P('soft', 'Suavidade', 0.05, 0, 0.5), P('invert', 'Inverter', 0, 0, 1, 1)],
    glsl: `vec4 fx(vec2 uv){ vec2 d = vec2(cos(angle), sin(angle)); float t = dot(uv - 0.5, d) + 0.5; float k = smoothstep(pos - soft, pos + soft, t); if (invert > 0.5) k = 1.0 - k; return tex(uv) * (1.0 - k); }` },
  { id: 'ripples', name: 'Ripples', desc: 'Ondas na água a partir do centro.', params: [P('amp', 'Amplitude', 0.3, 0, 1), P('freq', 'Frequência', 20, 1, 80, 0.5), P('speed', 'Velocidade', 1, -5, 5, 0.1), P('x', 'Centro X', 0, -1, 1), P('y', 'Centro Y', 0, -1, 1)],
    glsl: `vec4 fx(vec2 uv){ vec2 c0 = vec2(0.5 + x * 0.5, 0.5 + y * 0.5); vec2 p = (uv - c0) * vec2(ar(), 1.0); float d = length(p); vec2 n = normalize(p + 1e-5); float w = sin(d * freq - uTime * speed * 4.0) * amp * 0.02 / (0.3 + d); return texIn(uv + n * w / vec2(ar(), 1.0)); }` },
  { id: 'shaper', name: 'Shaper', desc: 'Uma forma geométrica (círculo, polígono) sobre a imagem, como máscara ou pintada.', params: [P('sides', 'Lados (0 = círculo)', 0, 0, 12, 1), P('size', 'Tamanho', 0.5, 0.02, 2, 0.01), P('x', 'Centro X', 0, -1, 1), P('y', 'Centro Y', 0, -1, 1), P('rot', 'Giro', 0, -3.14, 3.14, 0.01), P('soft', 'Suavidade', 0.01, 0, 0.3, 0.005), P('mode', 'Modo', 0, 0, 1, 1), HUE('hue', 'Matiz', 0)],
    glsl: `vec4 fx(vec2 uv){ vec2 p = (uv - 0.5 - vec2(x, y) * 0.5) * vec2(ar(), 1.0) * 2.0; p = rot2(p, rot); float d; if (sides < 2.5) d = length(p); else { float a = atan(p.y, p.x); float seg = 6.2831853 / sides; d = cos(floor(0.5 + a / seg) * seg - a) * length(p); } float k = 1.0 - smoothstep(size - soft, size + soft, d); vec4 c = tex(uv); return mode < 0.5 ? c * k : over(c, vec4(hsv2rgb(vec3(hue, 1.0, 1.0)), 1.0) * k); }` },
  { id: 'sharpen', name: 'Sharpen', desc: 'Realça os detalhes.', params: [P('amount', 'Quantidade', 0.5, 0, 3, 0.05)],
    glsl: `vec4 fx(vec2 uv){ vec2 d = 1.0 / uRes; vec4 c = tex(uv); vec4 n = tex(uv + vec2(d.x, 0.0)) + tex(uv - vec2(d.x, 0.0)) + tex(uv + vec2(0.0, d.y)) + tex(uv - vec2(0.0, d.y)); return vec4(clamp(c.rgb * (1.0 + 4.0 * amount) - n.rgb * amount, 0.0, 1.0), c.a); }` },
  { id: 'shiftglitch', name: 'Shift Glitch', desc: 'Faixas da imagem pulam de lugar.', params: [P('amount', 'Força', 0.3, 0, 1), P('bands', 'Faixas', 12, 2, 60, 1), P('rate', 'Ritmo', 8, 1, 30, 1), P('chance', 'Chance', 0.3, 0, 1)],
    glsl: `vec4 fx(vec2 uv){ float t = floor(uTime * rate); float b = floor(uv.y * bands); float h = hash(vec2(b, t)); float sh = h < chance ? (hash(vec2(t, b + 7.0)) - 0.5) * amount * 0.5 : 0.0; return tex(vec2(fract(uv.x + sh), uv.y)); }` },
  { id: 'slicetransform', name: 'Slice Transform', desc: 'Corta em fatias e desloca cada uma.', params: [P('n', 'Fatias', 8, 2, 64, 1), P('amount', 'Deslocamento', 0.2, -1, 1, 0.01), P('speed', 'Velocidade', 1, 0, 5, 0.05), P('vertical', 'Vertical', 0, 0, 1, 1)],
    glsl: `vec4 fx(vec2 uv){ float k = vertical > 0.5 ? floor(uv.x * n) : floor(uv.y * n); float sh = sin(uTime * speed + k * 1.7) * amount * 0.25; vec2 p = vertical > 0.5 ? vec2(uv.x, uv.y + sh) : vec2(uv.x + sh, uv.y); return texIn(p); }` },
  { id: 'snow', name: 'Snow', desc: 'Neve caindo por cima.', params: [P('amount', 'Flocos', 40, 1, 64, 1), P('size', 'Tamanho', 0.008, 0.002, 0.05, 0.001), P('speed', 'Velocidade', 0.3, 0.05, 2, 0.05), P('wind', 'Vento', 0.1, -1, 1, 0.05)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); float add = 0.0; for (int i = 0; i < 64; i++) { if (float(i) >= amount) break; float s = float(i) * 2.31; float sp = speed * (0.6 + 0.8 * hash(vec2(s, 1.0))); vec2 pos = vec2(fract(hash(vec2(s, 2.0)) + wind * uTime * 0.1 + sin(uTime + s) * 0.02), fract(hash(vec2(s, 3.0)) - uTime * sp * 0.2)); float d = length((uv - pos) * vec2(ar(), 1.0)); add += exp(-d * d / (size * size)); } return vec4(c.rgb + vec3(add), clamp(c.a + add, 0.0, 1.0)); }` },
  { id: 'snowy', name: 'Snowy', desc: 'Chuvisco de TV sem sinal misturado na imagem.', params: [P('amount', 'Quantidade', 0.5, 0, 1), P('size', 'Grão', 2, 1, 8, 1, ' px')],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); float n = hash(floor(uv * uRes / size) + fract(uTime * 13.0) * 100.0); return vec4(mix(c.rgb, vec3(n), amount), max(c.a, amount)); }` },
  { id: 'solidcolor', name: 'Solid Color', desc: 'Mistura uma cor lisa por cima.', params: [HUE('hue', 'Matiz', 0), P('sat', 'Saturação', 1, 0, 1), P('bright', 'Brilho', 1, 0, 1), P('amount', 'Opacidade', 0.5, 0, 1)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec3 col = hsv2rgb(vec3(hue, sat, bright)); return over(c, vec4(col, 1.0) * amount); }` },
  { id: 'sparkles', name: 'Sparkles', desc: 'Faíscas piscando nas partes claras.', params: [P('amount', 'Quantidade', 0.5, 0, 1), P('size', 'Tamanho', 12, 4, 60, 1, ' px'), P('threshold', 'Limiar', 0.5, 0, 1), P('rate', 'Ritmo', 6, 1, 30, 1)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec2 g = uv * uRes / size; vec2 cell = floor(g); float t = floor(uTime * rate); float h = hash(cell + t * 0.37); float l = lum(un(tex((cell + 0.5) * size / uRes))); float on = step(1.0 - amount * 0.5, h) * step(threshold, l); vec2 lc = fract(g) - 0.5; float star = max(0.0, 1.0 - (abs(lc.x) + abs(lc.y)) * 3.0) + max(0.0, 1.0 - length(lc) * 6.0); return vec4(c.rgb + vec3(star * on), clamp(c.a + star * on, 0.0, 1.0)); }` },
  { id: 'sphere', name: 'Sphere', desc: 'A imagem envolve uma esfera.', params: [P('size', 'Tamanho', 0.9, 0.1, 2, 0.01), P('rot', 'Giro', 0.2, -3, 3, 0.05), P('tilt', 'Inclinação', 0, -1.5, 1.5, 0.01)],
    glsl: `vec4 fx(vec2 uv){ vec2 p = (uv - 0.5) * vec2(ar(), 1.0) * 2.0 / size; float r = length(p); if (r > 1.0) return vec4(0.0); float z = sqrt(1.0 - r * r); vec3 n = vec3(p.x, p.y, z); n.yz = rot2(n.yz, tilt); float lon = atan(n.x, n.z) + uTime * rot; float lat = asin(clamp(n.y, -1.0, 1.0)); vec4 c = tex(vec2(fract(lon / 6.2831853 + 0.5), lat / 3.14159265 + 0.5)); float shade = 0.5 + 0.5 * dot(normalize(vec3(p, z)), normalize(vec3(-0.5, 0.6, 0.7))); return vec4(c.rgb * shade, c.a); }` },
  { id: 'stingysphere', name: 'Stingy Sphere', desc: 'Esfera que repete a imagem como azulejos.', params: [P('size', 'Tamanho', 0.9, 0.1, 2, 0.01), P('tiles', 'Repetições', 3, 1, 10, 1), P('rot', 'Giro', 0.3, -3, 3, 0.05)],
    glsl: `vec4 fx(vec2 uv){ vec2 p = (uv - 0.5) * vec2(ar(), 1.0) * 2.0 / size; float r = length(p); if (r > 1.0) return vec4(0.0); float z = sqrt(1.0 - r * r); float lon = atan(p.x, z) + uTime * rot; float lat = asin(clamp(p.y, -1.0, 1.0)); vec4 c = tex(fract(vec2(lon / 6.2831853, lat / 3.14159265 + 0.5) * tiles)); float shade = 0.5 + 0.5 * dot(normalize(vec3(p, z)), normalize(vec3(-0.5, 0.6, 0.7))); return vec4(c.rgb * shade, c.a); }` },
  { id: 'stopmotion', name: 'Stop Motion', desc: 'Segura cada quadro por um tempo, como animação em stop motion.', feedback: true, params: [P('fps', 'Quadros por segundo', 4, 0.5, 30, 0.5)],
    glsl: `vec4 fx(vec2 uv){ float f = fract(uTime * fps); return f < max(0.02, fps / 60.0 * 0.9) ? tex(uv) : prv(uv); }` },
  { id: 'stripper', name: 'Stripper', desc: 'Faixas que andam e escondem partes da imagem.', params: [P('n', 'Faixas', 8, 1, 64, 1), P('width', 'Largura', 0.5, 0, 1), P('speed', 'Velocidade', 0.5, -5, 5, 0.05), P('vertical', 'Vertical', 1, 0, 1, 1), P('soft', 'Suavidade', 0.02, 0, 0.5)],
    glsl: `vec4 fx(vec2 uv){ float t = (vertical > 0.5 ? uv.x : uv.y) * n + uTime * speed; float f = fract(t); float k = smoothstep(width - soft, width + soft, f); return tex(uv) * k; }` },
  // Strokes do Resolume 7.28, medido na bancada (tools/compare/sondas/strokes_*.py; as pinceladas estão em engine.strokesPass).
  // Aqui fica a MISTURA de cada quadro:
  // - fundo = a saída anterior (cor e transparência) × raiz(1 − (1 − Feedback)²) a cada quadro (0,5 → 0,866; 1 = não apaga), empurrada
  //   pelo Flow ao longo das bordas: o conteúdo anda 0,000437 × Flow × (gradiente do campo girado −90°), em unidades de tela, mais um
  //   resto fixo de 0,000435 × Flow para a esquerda e para baixo (medido no plano liso). O campo (uFld) é o brilho desfocado pelo Swirl;
  // - a camada das pinceladas (uStk) entra em "luz dura" sobre o fundo: canal da pincelada abaixo de 0,5 multiplica (2 × cor × B),
  //   acima clareia (1 − 2 × (1 − cor) × (1 − B)), com B = fundo + 0,5 × (1 − transparência do fundo). Sobre fundo vazio a cor sai igual;
  //   pincelada que fica parada com Feedback alto vai para os extremos (é o que dá as cores mais vivas que as da imagem).
  // Os pincéis são nossos (cinco desenhos no shader, no lugar dos cinco arquivos que os presets do Resolume usam em Resource): nenhuma
  // imagem do Resolume vai no programa. Os seis presets têm os valores lidos da API dele (tools/compare/sondas/strokes_presets.py).
  { id: 'strokes', name: 'Strokes', desc: 'A imagem é repintada com pinceladas: cada pincelada pega a cor do lugar onde cai e deita ao longo das bordas da imagem.', feedback: true, strokes: true,
    params: [P('amount', 'Quantidade', 1024, 1, 5000, 1), P('edges', 'Só nas bordas', 0, 0, 1, 1), LIST('fmode', 'Modo da frequência', ['Hz', 'BPM'], ['Hz', 'BPM']), P('freq', 'Frequência', 60, 0, 360, 0.1),
      LIST('smode', 'Modo do tamanho', ['Aleatório', 'Brilho'], ['Random', 'Brightness']), P('size', 'Tamanho', 0.2, 0, 1), P('vari', 'Variação', 0.1, 0, 1), P('swirl', 'Redemoinho', 0.3, 0, 1),
      P('flow', 'Fluxo', 0.25, -1, 1), P('feedback', 'Feedback', 0.5, 0, 1), P('reset', 'Recomeçar', 0, 0, 1, 1),
      LIST('brush', 'Pincel', ['Pincel', 'Riscos', 'Seta', 'Bolinhas', 'Marca'], ['Resource\\Strokes_Brush.png', 'Resource\\Strokes_Etch-a-Scratch.png', 'Resource\\Strokes_Arrow_Faded.png', 'Resource\\Strokes_Bubble_Bath.png', 'Resource\\resolume_logo.png']), P('rot', 'Giro', 0, 0, 1)],
    rparams: { Amount: 'amount', 'Edges Only': 'edges', 'Frequency Mode': 'fmode', Frequency: 'freq', 'Size Mode': 'smode', Size: 'size', Variation: 'vari', Swirl: 'swirl', Flow: 'flow', Feedback: 'feedback', Reset: 'reset', Resource: 'brush', Rotation: 'rot' },
    presets: [
      { name: 'Adamantium Claws', params: { amount: 1024, edges: 1, fmode: 0, freq: 30, smode: 1, size: 0.5, vari: 0.6, swirl: 0.3, flow: 0, feedback: 0.3, brush: 1, rot: 0 } },
      { name: 'Arrow Cloud', params: { amount: 2048, edges: 1, fmode: 1, freq: 240, smode: 1, size: 0.1, vari: 0.6, swirl: 0.2, flow: 0.02, feedback: 0.5, brush: 2, rot: 0 } },
      { name: 'Bubble Bath', params: { amount: 1024, edges: 1, fmode: 0, freq: 30, smode: 0, size: 0.22, vari: 0.45, swirl: 0.55, flow: 0.8, feedback: 0.2, brush: 3, rot: 0 } },
      { name: 'Floating Oil', params: { amount: 1024, edges: 0, fmode: 0, freq: 30, smode: 0, size: 0.134, vari: 0, swirl: 0.3, flow: 1, feedback: 0.87, brush: 0, rot: 0 } },
      { name: 'Product Placement', params: { amount: 2048, edges: 0, fmode: 1, freq: 120, smode: 1, size: 0.05, vari: 0.25, swirl: 0.25, flow: 0, feedback: 0.3, brush: 4, rot: 0 } },
      { name: 'Starry Night', params: { amount: 1024, edges: 1, fmode: 0, freq: 30, smode: 0, size: 0.15, vari: 0, swirl: 0.6, flow: 0.6, feedback: 0.8, brush: 0, rot: 0 } },
    ],
    glsl: `vec4 fx(vec2 uv){ vec2 t = 1.0 / uFldRes;
      vec2 g = vec2(texture(uFld, uv + vec2(t.x, 0.0)).r - texture(uFld, uv - vec2(t.x, 0.0)).r, texture(uFld, uv + vec2(0.0, t.y)).r - texture(uFld, uv - vec2(0.0, t.y)).r) * 0.5 * uFldRes;
      vec2 d = flow * (0.000437 * vec2(g.y, -g.x) - 0.000435);
      float q = 1.0 - feedback; vec4 fb = prv(uv - d) * sqrt(max(0.0, 1.0 - q * q)), s = texture(uStk, uv);
      if (s.a < 0.004) return fb;
      vec3 c = s.rgb / s.a, B = fb.rgb + 0.5 * (1.0 - fb.a);
      return mix(fb, vec4(mix(2.0 * c * B, 1.0 - 2.0 * (1.0 - c) * (1.0 - B), step(0.5, c)), 1.0), s.a); }` },
  { id: 'suckr', name: 'Suckr', desc: 'Suga a imagem para o centro, com giro.', params: [P('amount', 'Força', 0.5, -1, 1), P('twist', 'Giro', 1, -5, 5, 0.05), P('x', 'Centro X', 0, -1, 1), P('y', 'Centro Y', 0, -1, 1)],
    glsl: `vec4 fx(vec2 uv){ vec2 c0 = vec2(0.5 + x * 0.5, 0.5 + y * 0.5); vec2 p = (uv - c0) * vec2(ar(), 1.0); float d = length(p); p = rot2(p, twist * (1.0 - smoothstep(0.0, 0.8, d))); p *= 1.0 + amount * (1.0 - smoothstep(0.0, 0.8, d)); return texIn(c0 + p / vec2(ar(), 1.0)); }` },
  { id: 'terrain', name: 'Terrain', desc: 'Relevo: o brilho vira altura, com luz de lado.', params: [P('height', 'Altura', 1, 0, 4, 0.05), P('light', 'Ângulo da luz', 0.8, 0, 6.28, 0.05), P('amount', 'Quantidade', 1, 0, 1)],
    glsl: `vec4 fx(vec2 uv){ vec2 d = 2.0 / uRes; vec4 c = tex(uv); float hx = lum(tex(uv + vec2(d.x, 0.0)).rgb) - lum(tex(uv - vec2(d.x, 0.0)).rgb); float hy = lum(tex(uv + vec2(0.0, d.y)).rgb) - lum(tex(uv - vec2(0.0, d.y)).rgb); vec3 nrm = normalize(vec3(-hx * height * 20.0, -hy * height * 20.0, 1.0)); vec3 L = normalize(vec3(cos(light), sin(light), 0.6)); float sh = 0.3 + 0.7 * max(0.0, dot(nrm, L)); return vec4(c.rgb * mix(1.0, sh, amount), c.a); }` },
  { id: 'trails', name: 'Trails', desc: 'Rastro do movimento, como exposição longa (ficha do Resolume: Feedback e Mode).', feedback: true,
    params: [P('feedback', 'Feedback', 0.9, 0, 1), LIST('mode', 'Modo', ['Alfa', 'Luma', 'Clarear'], ['Alpha', 'Luma', 'Lighten'])], rparams: { Feedback: 'feedback', Mode: 'mode' },
    // Medido na bancada (2026-10-25), um passo por quadro renderizado: Alfa = média móvel (rastro × Feedback + novo × (1 − Feedback),
    // com o alfa junto); Luma = o rastro fica inteiro onde o brilho dele passa de 1 − Feedback e some onde não passa (sem esmaecer;
    // Feedback 0 apaga tudo), e o quadro novo entra pelo mais claro; Clarear = o mais claro entre o novo e o rastro × Feedback.
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv), p = prv(uv);
      if (mode < 0.5) return mix(c, p, feedback);
      if (mode < 1.5) return max(c, p * (lum(un(p)) > 1.0 - feedback ? 1.0 : 0.0));   // estrito: Feedback 0 apaga até o branco
      return max(c, p * feedback); }` },
  { id: 'triangulate', name: 'Triangulate', desc: 'A imagem vira triângulos.', params: [P('size', 'Tamanho', 40, 6, 200, 1, ' px')],
    glsl: `vec4 fx(vec2 uv){ vec2 g = uv * uRes / size; vec2 cell = floor(g); vec2 f = fract(g); vec2 ctr = f.x + f.y < 1.0 ? vec2(1.0 / 3.0) : vec2(2.0 / 3.0); return tex((cell + ctr) * size / uRes); }` },
  { id: 'tunnel', name: 'Tunnel', desc: 'Túnel sem fim feito da imagem.', params: [P('speed', 'Velocidade', 0.5, -3, 3, 0.05), P('rot', 'Giro', 0, -2, 2, 0.05), P('zoom', 'Zoom', 1, 0.2, 4, 0.01), P('x', 'Centro X', 0, -1, 1), P('y', 'Centro Y', 0, -1, 1)],
    glsl: `vec4 fx(vec2 uv){ vec2 p = (uv - 0.5 - vec2(x, y) * 0.5) * vec2(ar(), 1.0); float a = atan(p.y, p.x) / 6.2831853 + uTime * rot * 0.1; float r = zoom * 0.3 / max(length(p), 0.01) + uTime * speed * 0.5; vec4 c = tex(vec2(fract(a), fract(r))); float dark = smoothstep(0.0, 0.25, length(p)); return vec4(c.rgb * dark, c.a); }` },
  { id: 'twisted', name: 'Twisted', desc: 'Torce a imagem em volta do centro.', params: [P('amount', 'Giro', 2, -10, 10, 0.1), P('radius', 'Raio', 0.7, 0.1, 2, 0.01)],
    glsl: `vec4 fx(vec2 uv){ vec2 p = (uv - 0.5) * vec2(ar(), 1.0); float d = length(p); float k = 1.0 - smoothstep(0.0, radius, d); p = rot2(p, amount * k); return texIn(p / vec2(ar(), 1.0) + 0.5); }` },
  { id: 'uvmap', name: 'UV Map', desc: 'As cores da própria imagem viram coordenadas: onde é vermelho puxa para a direita, verde puxa para cima.', params: [P('amount', 'Quantidade', 0.3, 0, 1)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec2 m = un(c).rg; return texIn(mix(uv, m, amount * c.a)); }` },
  { id: 'vibrance', name: 'Vibrance', desc: 'Dá cor às partes sem cor, sem estourar as já saturadas.', params: [P('amount', 'Quantidade', 0.5, -1, 1)],
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec3 h = rgb2hsv(un(c)); h.y = clamp(h.y + amount * (1.0 - h.y) * h.y * 2.0 + amount * 0.1 * (1.0 - h.y), 0.0, 1.0); return pre(hsv2rgb(h), c.a); }` },
  { id: 'videowall', name: 'VideoWall', desc: 'Parede de telas repetindo a imagem.', params: [P('x', 'Colunas', 3, 1, 12, 1), P('y', 'Linhas', 3, 1, 12, 1), P('gap', 'Vão', 0.03, 0, 0.3, 0.005), P('vary', 'Variação de brilho', 0.2, 0, 1)],
    glsl: `vec4 fx(vec2 uv){ vec2 g = uv * vec2(x, y); vec2 cell = floor(g); vec2 f = fract(g); if (f.x < gap || f.y < gap || f.x > 1.0 - gap || f.y > 1.0 - gap) return vec4(0.0); vec2 l = (f - gap) / (1.0 - 2.0 * gap); vec4 c = tex(l); float v = 1.0 - vary * hash(cell); return vec4(c.rgb * v, c.a); }` },
];
