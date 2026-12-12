// Efeitos de vídeo, com os nomes do Resolume. Cada um é um trecho de GLSL ES 3.0 com a função
// `vec4 fx(vec2 uv)`, lendo a entrada em uTex (premultiplicada), uRes (largura, altura), uTime e
// os parâmetros como uniforms float. O motor monta o programa (ver engine.js, applyChain).
// Um efeito pode ir num clipe, numa camada ou na composição.
import { MORE } from './effects2.js';
import { RESOLUME } from './effects-r.js';
const P = (key, label, def, min, max, step = 0.01, unit = '') => ({ key, label, def, min, max, step, unit });
// controle de cor ("#rrggbb", vira vec3 no shader; com alpha: "#rrggbbaa", vira vec4, como as cores do Resolume, que têm alfa)
// e de lista (o índice da opção; ropts = os nomes no Resolume, para a bancada)
export const COLOR = (key, label, def, alpha = false) => ({ key, label, def, color: true, alpha });
export const LIST = (key, label, opts, ropts, def = 0) => ({ key, label, def, opts, ropts, min: 0, max: opts.length - 1, step: 1, unit: '' });
// Efeitos igualados ao Resolume (Fase 2): `rparams` liga o nome do controle no Resolume à chave daqui, para a
// bancada tools/compare levar os mesmos valores aos dois programas. Os controles seguem a ficha da API REST
// (referencia-resolume/FICHAS.md); a conta de cada um é nossa, ajustada pela comparação lado a lado.
const HELPERS = `
float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 hsv2rgb(vec3 c){ vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0/3.0, 1.0/3.0)) * 6.0 - 3.0); return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y); }
vec3 rgb2hsv(vec3 c){ vec4 K = vec4(0.0, -1.0/3.0, 2.0/3.0, -1.0); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g)); vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y); float e = 1.0e-10; return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x); }
vec4 tex(vec2 uv){ return texture(uTex, clamp(uv, 0.0, 1.0)); }
vec4 texIn(vec2 uv){ return (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) ? vec4(0.0) : texture(uTex, uv); }
// cor sem a multiplicação pelo alfa, e de volta
vec3 un(vec4 c){ return c.a > 0.001 ? c.rgb / c.a : c.rgb; }
vec4 pre(vec3 rgb, float a){ return vec4(clamp(rgb, 0.0, 1.0) * a, a); }
vec4 over(vec4 a, vec4 b){ return a * (1.0 - b.a) + b; }
vec2 rot2(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
float ar(){ return uRes.x / uRes.y; }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
// a saída deste efeito no quadro anterior (só nos efeitos com feedback)
vec4 prv(vec2 uv){ return texture(uPrev, clamp(uv, 0.0, 1.0)); }
`;
const BASE = [
  { id: 'blur', name: 'Blur', desc: 'Desfoca a imagem.', params: [P('amount', 'Quantidade', 0.3, 0, 1)], glsl: `vec4 fx(vec2 uv){ vec4 s = vec4(0.0); float r = amount * 12.0; for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) s += tex(uv + vec2(float(i), float(j)) * r / uRes); return s / 49.0; }` },
  { id: 'radialblur', name: 'RadialBlur', desc: 'Borrão em volta do centro, como zoom em movimento.', params: [P('amount', 'Quantidade', 0.3, 0, 1)], glsl: `vec4 fx(vec2 uv){ vec4 s = vec4(0.0); vec2 d = (uv - 0.5) * amount * 0.15; for (int i = 0; i < 12; i++) s += tex(uv - d * float(i)); return s / 12.0; }` },
  { id: 'brightcontrast', name: 'Bright.Contrast', desc: 'Ajusta brilho e contraste.', params: [P('bright', 'Brilho', 0, -1, 1), P('contrast', 'Contraste', 0, -1, 1)], glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec3 r = un(c) + bright; r = (r - 0.5) * (1.0 + contrast) + 0.5; return pre(r, c.a); }` },
  { id: 'exposure', name: 'Exposure', desc: 'Exposição, como na câmera.', params: [P('ev', 'Exposição', 0, -3, 3, 0.05)], glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); return pre(un(c) * pow(2.0, ev), c.a); }` },
  { id: 'saturation', name: 'Saturation', desc: 'Mais ou menos cor.', params: [P('amount', 'Saturação', 1, 0, 3, 0.01)], glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec3 r = un(c); return pre(mix(vec3(lum(r)), r, amount), c.a); }` },
  { id: 'huerotate', name: 'Hue Rotate', desc: 'Gira as cores pela roda de matiz, com velocidade.', params: [P('hue', 'Matiz', 0, 0, 1), P('speed', 'Velocidade', 0, -2, 2, 0.05)], glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec3 h = rgb2hsv(un(c)); h.x = fract(h.x + hue + uTime * speed * 0.2); return pre(hsv2rgb(h), c.a); }` },
  { id: 'invertrgb', name: 'Invert RGB', desc: 'Inverte cada canal de cor.', params: [P('r', 'Vermelho', 1, 0, 1, 1), P('g', 'Verde', 1, 0, 1, 1), P('b', 'Azul', 1, 0, 1, 1)], glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec3 u = un(c); return pre(mix(u, 1.0 - u, vec3(r, g, b)), c.a); }` },
  { id: 'tint', name: 'Tint', desc: 'Tinge a imagem com uma cor.', params: [P('hue', 'Matiz', 0.6, 0, 1), P('amount', 'Quantidade', 0.7, 0, 1)], glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); vec3 u = un(c); return pre(mix(u, lum(u) * hsv2rgb(vec3(hue, 1.0, 1.0)), amount), c.a); }` },
  { id: 'colorize', name: 'Colorize', desc: 'Pinta os escuros com uma cor e os claros com outra.', params: [P('hue1', 'Matiz escuro', 0.65, 0, 1), P('hue2', 'Matiz claro', 0.1, 0, 1)], glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); float l = lum(un(c)); return pre(mix(hsv2rgb(vec3(hue1, 1.0, 0.4)), hsv2rgb(vec3(hue2, 0.6, 1.0)), l), c.a); }` },
  { id: 'posterize', name: 'Posterize', desc: 'Reduz as cores a poucos níveis.', params: [P('levels', 'Níveis', 4, 2, 16, 1)], glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); return pre(floor(un(c) * levels) / (levels - 1.0), c.a); }` },
  { id: 'threshold', name: 'Threshold', desc: 'Duas cores por limiar de brilho: acima do limiar a Cor 1, abaixo a Cor 2.',
    params: [P('level', 'Limiar', 0.5, 0, 1), P('soft', 'Suavidade', 0, 0, 1), COLOR('color1', 'Cor 1', '#ffffffff', true), COLOR('color2', 'Cor 2', '#000000ff', true),
      LIST('alpha', 'Alfa', ['Original', 'Combinar', 'Substituir'], ['Original', 'Combine', 'Replace'])],
    rparams: { Threshold: 'level', Smoothness: 'soft', 'Color 1': 'color1', 'Color 2': 'color2', Alpha: 'alpha' },
    // Medido na bancada (2026-10-25): o limiar é pelo brilho SEM premultiplicar, com os pesos Rec. 601 (corrigido em 2026-11-12 pela carta de teste: 709 errava a linha de corte); a rampa de
    // 10 % a 90 % mede 0,52 × Suavidade (smoothstep de meia-largura 0,43 × Suavidade); a cor escolhida sai escurecida pelo
    // próprio alfa; e o modo Alfa decide o alfa da saída: Original = o do clipe, Combinar = o do clipe × o da cor,
    // Substituir = só o da cor. ("smooth" é palavra reservada do GLSL.)
    glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); float l = dot(un(c), vec3(0.299, 0.587, 0.114)); float s = soft * 0.5;
      float m = s > 0.0 ? smoothstep(level - s, level + s, l) : (l > level ? 1.0 : 0.0);   // medido nos cinzas da carta: meia-largura 0,5 × Suavidade (bate até 0,5; acima disso a curva do Resolume é mais reta, em aberto); no limiar exato fica a Cor 2
      vec4 k = mix(color2, color1, m);
      float a = alpha < 0.5 ? c.a : (alpha < 1.5 ? c.a * k.a : k.a);
      return pre(k.rgb * k.a, a); }` },
  { id: 'edgedetection', name: 'Edge Detection', desc: 'Só as bordas.', params: [P('amount', 'Intensidade', 1, 0, 3, 0.05)], glsl: `vec4 fx(vec2 uv){ vec2 d = 1.0 / uRes; float gx = lum(tex(uv + vec2(d.x, 0.0)).rgb) - lum(tex(uv - vec2(d.x, 0.0)).rgb); float gy = lum(tex(uv + vec2(0.0, d.y)).rgb) - lum(tex(uv - vec2(0.0, d.y)).rgb); float e = clamp(length(vec2(gx, gy)) * 4.0 * amount, 0.0, 1.0); return vec4(vec3(e) * tex(uv).a, tex(uv).a); }` },
  { id: 'dotscreen', name: 'Dot Screen', desc: 'Retícula de pontos, como impressão.', params: [P('size', 'Tamanho', 8, 2, 40, 1, ' px'), P('angle', 'Ângulo', 0.4, 0, 3.14, 0.01)], glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); float l = lum(un(c)); vec2 p = uv * uRes; float s = sin(angle), co = cos(angle); vec2 q = vec2(co * p.x - s * p.y, s * p.x + co * p.y) / size; float d = length(fract(q) - 0.5); float v = step(d, l * 0.7); return pre(vec3(v), c.a); }` },
  { id: 'lorez', name: 'LoRez', desc: 'Pixela a imagem.', params: [P('size', 'Pixel', 16, 2, 128, 1, ' px')], glsl: `vec4 fx(vec2 uv){ vec2 p = floor(uv * uRes / size) * size + size * 0.5; return tex(p / uRes); }` },
  { id: 'mirror', name: 'Mirror', desc: 'Espelha a metade esquerda sobre a direita.', params: [P('axis', 'Eixo', 0, 0, 1, 1), P('center', 'Centro', 0.5, 0, 1)], glsl: `vec4 fx(vec2 uv){ if (axis < 0.5) { uv.x = uv.x > center ? 2.0 * center - uv.x : uv.x; } else { uv.y = uv.y > center ? 2.0 * center - uv.y : uv.y; } return tex(uv); }` },
  // Riso Brasil (09-06): o estilo da skill estilo-riso-halftone-brasil do Felipe. Cada tinta é uma chapa com retícula de pontos
  // no seu ângulo e o seu erro de registro; as chapas multiplicam sobre o papel (amarelo #FFDD00 ou creme #FCF9F0), com falhas e grão.
  // A quantidade de cada tinta sai da projeção do que o pixel escurece sobre o que a tinta tira, dividida entre as tintas que mais
  // combinam com a cor (as mais parecidas ganham quase tudo).
  { id: 'risobrasil', name: 'Riso Brasil', desc: 'Risografia com cara de Brasil: tintas vivas, retícula, papel amarelo e chapas desencontradas (estilo do Felipe).',
    params: [P('tintas', 'Tintas', 5, 2, 7, 1), { key: 'fundo', label: 'Papel', def: 0, opts: ['Amarelo', 'Creme', 'Branco'] }, P('ponto', 'Ponto', 9, 3, 40, 0.5), P('registro', 'Registro', 3, 0, 14, 0.5),
      P('contraste', 'Contraste', 0.6, 0, 1), P('falhas', 'Falhas', 0.35, 0, 1), P('grao', 'Grão', 0.3, 0, 1)],
    glsl: `const vec3 RI0 = vec3(0.063, 0.165, 0.588), RI1 = vec3(0.933, 0.141, 0.173), RI2 = vec3(0.0, 0.62, 0.286), RI3 = vec3(1.0, 0.243, 0.588),
      RI4 = vec3(1.0, 0.478, 0.102), RI5 = vec3(0.0, 0.651, 0.651), RI6 = vec3(0.42, 0.184, 0.627);
    vec3 riInk(int i){ return i == 0 ? RI0 : i == 1 ? RI1 : i == 2 ? RI2 : i == 3 ? RI3 : i == 4 ? RI4 : i == 5 ? RI5 : RI6; }
    // cor do pixel (vista pela chapa i, com o erro de registro dela) e o quanto ela se parece com cada tinta; o preto sai de azul + vermelho
    vec3 riCor(vec2 uv, int i){ vec2 o = vec2(cos(float(i) * 2.4 + 0.6), sin(float(i) * 2.4 + 0.6)) * registro * (0.6 + 0.4 * fract(float(i) * 0.618)) / uRes;
      vec4 c = tex(uv + o); vec3 u = mix(vec3(1.0), un(c), c.a); return clamp((u - 0.5) * (1.0 + contraste * 1.2) + 0.5, 0.0, 1.0); }
    float riCov(vec3 u, int i, int n){ float k = 7.0, wp = exp(-k * dot(u - 1.0, u - 1.0)), wk = exp(-k * dot(u - RI0 * RI1, u - RI0 * RI1)), s = wp + wk, wi = 0.0;
      for (int j = 0; j < 7; j++) { if (j >= n) break; float w = exp(-k * dot(u - riInk(j), u - riInk(j))); s += w; if (j == i) wi = w; }
      if (i <= 1) wi += wk;   // preto = azul por cima do vermelho
      return clamp(wi / max(s, 1e-4), 0.0, 1.0); }
    float riPonto(vec2 px, int i, float cov){ float a = 0.2618 + float(i) * 0.7854 + float(i / 4) * 0.4363; mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a));
      vec2 q = r * px / ponto, f = fract(q) - 0.5; float rad = sqrt(cov) * 0.7, aa = 1.2 / ponto; return smoothstep(rad + aa, rad - aa, length(f)); }
    vec4 fx(vec2 uv){
      vec3 papel = fundo < 0.5 ? vec3(1.0, 0.867, 0.0) : fundo < 1.5 ? vec3(0.988, 0.976, 0.941) : vec3(1.0);
      int n = int(tintas + 0.5); vec2 px = uv * uRes; vec3 o = papel;
      for (int i = 0; i < 7; i++) { if (i >= n) break; float cov = riCov(riCor(uv, i), i, n);
        float falha = step(1.0 - falhas * 0.22, hash(floor(px / 2.0) + float(i) * 17.0)) + falhas * 0.35 * smoothstep(0.75, 1.0, hash(vec2(floor(px.x / 3.0) + float(i) * 31.0, 7.0)));
        // cor cheia sai chapada; meio-tom vira ponto de retícula
        float chapa = cov > 0.82 ? 1.0 : riPonto(px, i, cov / 0.82);
        float tinta = chapa * (1.0 - clamp(falha, 0.0, 1.0)) * (0.88 + 0.12 * hash(floor(px / 9.0) + float(i)));
        o *= mix(vec3(1.0), riInk(i), tinta); }
      o *= 1.0 - grao * 0.12 * hash(px + fract(uTime * 0.0));
      return vec4(o, 1.0); }` },
  { id: 'mirrorquad', name: 'Mirror Quad', desc: 'Espelha nos quatro cantos.', params: [], glsl: `vec4 fx(vec2 uv){ return tex(vec2(uv.x > 0.5 ? 1.0 - uv.x : uv.x, uv.y > 0.5 ? 1.0 - uv.y : uv.y) * 2.0); }` },
  { id: 'kaleidoscope', name: 'Kaleidoscope', desc: 'Caleidoscópio em volta do centro.', params: [P('segments', 'Segmentos', 6, 2, 24, 1), P('rot', 'Giro', 0, -2, 2, 0.05)], glsl: `vec4 fx(vec2 uv){ vec2 p = uv - 0.5; p.x *= uRes.x / uRes.y; float a = atan(p.y, p.x) + uTime * rot, r = length(p); float seg = 6.2831853 / segments; a = mod(a, seg); a = abs(a - seg * 0.5); vec2 q = vec2(cos(a), sin(a)) * r; q.x /= uRes.x / uRes.y; return tex(q + 0.5); }` },
  { id: 'tile', name: 'Tile', desc: 'Repete a imagem em ladrilhos.', params: [P('x', 'Horizontal', 2, 1, 16, 1), P('y', 'Vertical', 2, 1, 16, 1)], glsl: `vec4 fx(vec2 uv){ return tex(fract(uv * vec2(x, y))); }` },
  { id: 'flip', name: 'Flip', desc: 'Vira a imagem.', params: [P('horiz', 'Horizontal', 1, 0, 1, 1), P('vert', 'Vertical', 0, 0, 1, 1)], glsl: `vec4 fx(vec2 uv){ return tex(vec2(horiz > 0.5 ? 1.0 - uv.x : uv.x, vert > 0.5 ? 1.0 - uv.y : uv.y)); }` },
  { id: 'shiftrgb', name: 'Shift RGB', desc: 'Desloca os canais de cor, como aberração.', params: [P('amount', 'Deslocamento', 0.3, 0, 1), P('angle', 'Ângulo', 0, 0, 6.28, 0.05)], glsl: `vec4 fx(vec2 uv){ vec2 d = vec2(cos(angle), sin(angle)) * amount * 0.03; vec4 a = tex(uv); return vec4(tex(uv + d).r, a.g, tex(uv - d).b, a.a); }` },
  { id: 'wavewarp', name: 'Wave Warp', desc: 'Ondula a imagem.', params: [P('amount', 'Força', 0.3, 0, 1), P('freq', 'Frequência', 6, 1, 30, 0.5), P('speed', 'Velocidade', 1, 0, 5, 0.1)], glsl: `vec4 fx(vec2 uv){ uv.x += sin(uv.y * freq + uTime * speed * 2.0) * amount * 0.08; uv.y += cos(uv.x * freq * 0.7 + uTime * speed * 1.3) * amount * 0.05; return texIn(uv); }` },
  { id: 'twitch', name: 'Twitch', desc: 'Pulos nervosos de posição.', params: [P('amount', 'Força', 0.3, 0, 1), P('rate', 'Ritmo', 8, 1, 30, 1)], glsl: `vec4 fx(vec2 uv){ float t = floor(uTime * rate); vec2 j = (vec2(hash(vec2(t, 1.0)), hash(vec2(t, 2.0))) - 0.5) * amount * 0.3; return texIn(uv + j); }` },
  { id: 'strobe', name: 'Strobe', desc: 'Pisca.', params: [P('rate', 'Ritmo', 8, 1, 30, 1), P('duty', 'Aceso', 0.5, 0.05, 0.95)], glsl: `vec4 fx(vec2 uv){ return fract(uTime * rate) < duty ? tex(uv) : vec4(0.0); }` },
  { id: 'vignette', name: 'Vignette', desc: 'Escurece as bordas para puxar o olhar ao centro.', params: [P('amount', 'Quantidade', 0.6, 0, 1), P('soft', 'Suavidade', 0.5, 0.05, 1)], glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); float d = length((uv - 0.5) * vec2(1.0, uRes.y / uRes.x) * 2.0); float v = 1.0 - amount * smoothstep(1.0 - soft, 1.4, d); return vec4(c.rgb * v, c.a); }` },
  { id: 'noisy', name: 'Noisy', desc: 'Chuvisco por cima.', params: [P('amount', 'Quantidade', 0.3, 0, 1)], glsl: `vec4 fx(vec2 uv){ vec4 c = tex(uv); float n = hash(uv * uRes + fract(uTime) * 100.0) - 0.5; return vec4(c.rgb + n * amount * c.a, c.a); }` },
  { id: 'static', name: 'Static', desc: 'Faixas e ruído de TV antiga.', params: [P('amount', 'Quantidade', 0.4, 0, 1)], glsl: `vec4 fx(vec2 uv){ float line = step(0.97, hash(vec2(floor(uv.y * 200.0), floor(uTime * 20.0)))) * amount; vec4 c = tex(uv + vec2(line * 0.05, 0.0)); float n = hash(uv * uRes + uTime * 7.0); return vec4(mix(c.rgb, vec3(n) * c.a, amount * 0.3 + line), c.a); }` },
  { id: 'slide', name: 'Slide', desc: 'Desliza a imagem continuamente.', params: [P('x', 'Horizontal', 0.2, -2, 2, 0.05), P('y', 'Vertical', 0, -2, 2, 0.05)], glsl: `vec4 fx(vec2 uv){ return tex(fract(uv + vec2(x, y) * uTime * 0.2)); }` },
  { id: 'transform', name: 'Transform', desc: 'Move, redimensiona e gira.', params: [P('x', 'Posição X', 0, -1, 1), P('y', 'Posição Y', 0, -1, 1), P('scale', 'Escala', 1, 0.05, 4, 0.01), P('rot', 'Giro', 0, -180, 180, 1, '°')], glsl: `vec4 fx(vec2 uv){ vec2 p = uv - 0.5 - vec2(x, -y) * 0.5; p.x *= uRes.x / uRes.y; float a = -rot * 3.14159265 / 180.0; p = vec2(cos(a) * p.x - sin(a) * p.y, sin(a) * p.x + cos(a) * p.y) / scale; p.x /= uRes.x / uRes.y; return texIn(p + 0.5); }` },
];
// as duas levas, em ordem alfabética como no painel Efeitos do Resolume
// RESOLUME (effects-r*.js): os efeitos refeitos com os controles e a imagem do Resolume, conferidos contra o gabarito
// (tools/compare/confere.mjs). Cada um toma o lugar do antigo de mesmo id.
const NOVOS = new Map(RESOLUME.map(e => [e.id, e]));
export const EFFECTS = [...[...BASE, ...MORE].filter(e => !NOVOS.has(e.id)), ...RESOLUME].sort((a, b) => a.name.localeCompare(b.name));
export const EFFECT_HELPERS = HELPERS;
export const effectById = (id) => EFFECTS.find(e => e.id === id);
// uma instância de efeito numa cadeia (clipe, camada ou composição)
// Algodão-doce (18-02): efeitos que guardam quadros na placa (fila, rastro, quadro anterior) ou sobem um modelo de IA.
// No modo leve não aparecem na lista, não entram por arrasto e, se a composição os tiver, o motor os pula.
export const PESADOS = new Set(['backgroundremoval', 'bloom', 'delayrgb', 'trails', 'freeze', 'stopmotion', 'strokes', 'acuarela', 'gridcloner', 'warpspeed', 'adesivos']);
export function mkFx(id) { const d = effectById(id); if (!d) return null; const params = {}; for (const p of d.params) params[p.key] = p.def; return { id: d.id, params, bypass: false, anim: {}, ...(d.v ? { v: d.v } : {}) }; }
// cópia independente de uma instância de efeito (parâmetros e animações na batida)
export const cloneFx = (f) => { const d = effectById(f.id);
  // efeito refeito com os controles do Resolume e instância gravada antes disso: os valores antigos não servem, volta ao padrão
  if (d && d.v && f.v !== d.v) return { ...mkFx(f.id), bypass: !!f.bypass, panim: {}, ...(f.iagen ? { iagen: true } : {}) };
  return { ...Object.fromEntries(Object.entries(f).filter(([k]) => k[0] !== '_')), params: { ...f.params }, panim: JSON.parse(JSON.stringify(f.panim || {})), ...(f.adesivos ? { adesivos: f.adesivos.map(a => ({ ...a })) } : {}) }; };   // Adesivos (21-02): a cópia tem a lista dela   // o _ fica: a cópia não pode dividir textura e memória do recorte com o original
