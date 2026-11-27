// Efeitos refeitos com os controles e a imagem do Resolume 7.28 — lote 6. Ver tools/compare/LOTES.md.
// As contas saíram das fotos do gabarito: a carta de prova diz, pela cor, de que ponto da entrada veio cada pixel,
// e com isso se acha o centro, o tamanho e o giro de cada cópia. Nenhum código do Resolume entra aqui.
import { N, B, L, C, E, def } from './effects-rk.js';

const ATRASO = ['New To Old', 'Old To New', 'Bounce', 'Random'], ATRASO_PT = ['Do novo ao velho', 'Do velho ao novo', 'Vai e volta', 'Sorteado'];

// Icosfera de triângulos soltos (02-13): icosaedro (0, ±1, ±φ) e cada triângulo cortado em 4 pelo meio das arestas,
// n vezes, com os vértices levados à esfera de raio 1.
function icosfera(n) {
  const t = (1 + Math.sqrt(5)) / 2, V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const un = v => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
  let T = F.map(f => f.map(i => un(V[i])));
  for (let k = 0; k < n; k++) {
    const N = [];
    for (const [a, b, c] of T) { const m = (p, q) => un([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]), ab = m(a, b), bc = m(b, c), ca = m(c, a); N.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]); }
    T = N;
  }
  const aux = new Float32Array(T.length * 9); for (let i = 0; i < T.length; i++) aux.set([1, 0, 0, 0, 1, 0, 0, 0, 1], i * 9);
  return { pos: new Float32Array(T.flat(2)), aux };
}
// Vértice: o ruído empurra cada vértice para fora; a câmera de 60° fica em z = 1,89 − 1,70 × Zoom olhando para −z.
const ESF_VS = `#version 300 es
in vec3 aPos; out vec3 vObj; out vec3 vVis;
vec3 h3(vec3 p){ p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453) * 2.0 - 1.0; }
float h1(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float grad(vec3 p){ vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dot(h3(i), f), dot(h3(i + vec3(1, 0, 0)), f - vec3(1, 0, 0)), u.x), mix(dot(h3(i + vec3(0, 1, 0)), f - vec3(0, 1, 0)), dot(h3(i + vec3(1, 1, 0)), f - vec3(1, 1, 0)), u.x), u.y),
             mix(mix(dot(h3(i + vec3(0, 0, 1)), f - vec3(0, 0, 1)), dot(h3(i + vec3(1, 0, 1)), f - vec3(1, 0, 1)), u.x), mix(dot(h3(i + vec3(0, 1, 1)), f - vec3(0, 1, 1)), dot(h3(i + vec3(1, 1, 1)), f - vec3(1, 1, 1)), u.x), u.y), u.z) * 0.5 + 0.5; }
float valor(vec3 p){ vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h1(i), h1(i + vec3(1, 0, 0)), u.x), mix(h1(i + vec3(0, 1, 0)), h1(i + vec3(1, 1, 0)), u.x), u.y), mix(mix(h1(i + vec3(0, 0, 1)), h1(i + vec3(1, 0, 1)), u.x), mix(h1(i + vec3(0, 1, 1)), h1(i + vec3(1, 1, 1)), u.x), u.y), u.z); }
// Gradient: um sorteio por vértice (as pontas do Resolume saem uma a uma); Value e Fractal: manchas mais largas.
// A fase troca o sorteio aos poucos (de um valor ao seguinte).
float sorteio(vec3 d, float k){ return h1(floor(d * 997.0 + 0.5) + vec3(k * 13.0, k * 7.0, k * 3.0)); }
float ruido(vec3 d, float ph){
  if (ntype > 1.5) return clamp(0.55 * valor(d * 3.0 + ph) + 0.3 * valor(d * 6.1 + 2.0 * ph + 5.1) + 0.15 * valor(d * 12.3 + 9.7), 0.0, 1.0);
  if (ntype > 0.5) return valor(d * 3.0 + ph);
  float k = floor(ph), f = ph - k; return mix(sorteio(d, k), sorteio(d, k + 1.0), f * f * (3.0 - 2.0 * f)); }
mat3 giro(){ vec3 a = radians(vec3(rotx, roty, rotz)), c = cos(a), s = sin(a);
  mat3 X = mat3(1, 0, 0, 0, c.x, s.x, 0, -s.x, c.x), Y = mat3(c.y, 0, -s.y, 0, 1, 0, s.y, 0, c.y), Z = mat3(c.z, s.z, 0, -s.z, c.z, 0, 0, 0, 1);
  return Z * Y * X; }
void main(){
  vec3 d = normalize(aPos);
  float n = ruido(d, nphase * 8.0);
  if (invert > 0.5) n = 1.0 - n;
  float k = ntype > 0.5 ? 10.0 * n : 10.0 * pow(n, 5.0);   // Value e Fractal: manchas lisas, o corpo todo cresce (foto NoiseType)
  vec3 o = d * 0.983 * size * (1.0 + extr * k);   // aqui a ponta multiplica o raio (silhueta com Size 0,15 e 0,3: a mesma proporção)   // força e cauda das pontas pela silhueta medida (área e raio por grau, Extrusion 0,02 a 0,1)
  vObj = o;
  vec3 v = giro() * o - vec3(0.0, 0.0, 1.89 - 1.70 * zoom);
  vVis = v;
  float f = 1.7320508, ar = uRes.x / uRes.y, pe = 0.01, lo = 100.0;
  gl_Position = vec4(v.x * f / ar, v.y * f, (v.z * (lo + pe) / (pe - lo)) + 2.0 * lo * pe / (pe - lo), -v.z);
}`;
// Face: normal chapada pelas derivadas; luz da câmera; cor no ponto (|z|, |y|) da normal do objeto.
const ESF_FS = `#version 300 es
in vec3 vObj; in vec3 vVis; out vec4 o;
float lumE(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
void main(){
  vec3 nO = normalize(cross(dFdx(vObj), dFdy(vObj))); if (dot(nO, vObj) < 0.0) nO = -nO;
  vec3 nV = normalize(cross(dFdx(vVis), dFdy(vVis))); if (dot(nV, -vVis) < 0.0) nV = -nV;
  vec4 t = texture(uTex, vec2(abs(nO.z), 1.0 - abs(nO.y)));
  vec3 c = (t.a > 0.001 ? t.rgb / t.a : t.rgb) * ccontrast;
  c = cmode < 0.5 ? c + cval.rgb * cval.a : cmode < 1.5 ? mix(c, c * cval.rgb, cval.a) : mix(c, cval.rgb, 0.5 * cval.a);
  c *= max(nV.z, 0.0);
  if (lumE(c) < tval) { if (tmode > 1.5) discard; c = tmode > 0.5 ? vec3(lumE(c)) : vec3(0.0); }
  o = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

// Stingy Sphere: vértice com a imagem em latitude e longitude e o espinho pelo luma da imagem naquele ponto.
const STG_VS = `#version 300 es
#define COR_LOD 0.0
#define ESP_LOD 0.0
in vec3 aPos; in vec3 aLuv; out vec2 vUv; out vec3 vObj; out vec3 vVis; out vec3 vBar; out vec4 vCor;
float h1(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
mat3 giro(){ vec3 a = radians(vec3(rotx, roty, rotz)), c = cos(a), s = sin(a);
  mat3 X = mat3(1, 0, 0, 0, c.x, s.x, 0, -s.x, c.x), Y = mat3(c.y, 0, -s.y, 0, 1, 0, s.y, 0, c.y), Z = mat3(c.z, s.z, 0, -s.z, c.z, 0, 0, 0, 1);
  return Z * Y * X; }
void main(){
  vec3 d = normalize(aPos);
  vUv = vec2(0.25 + atan(d.x, d.z) / 6.2831853, 0.5 + asin(clamp(d.y, -1.0, 1.0)) / 3.14159265);
  vec4 t = textureLod(uTex, vec2(fract(vUv.x), vUv.y), ESP_LOD); vCor = textureLod(uTex, vec2(fract(vUv.x), vUv.y), COR_LOD);
  float l = dot(t.a > 0.001 ? t.rgb / t.a : t.rgb, vec3(0.299, 0.587, 0.114));
  if (invert > 0.5) l = 1.0 - l;
  if (noise > 0.5) l += namount * (h1(floor(d * 997.0 + 0.5)) - 0.5);
  vec3 o = d * 0.3543 * (size + extr * max(l, 0.0));   // o espinho soma, não multiplica (medido com Sphere size 0,25, 0,5 e 1)
  vObj = o; vBar = aLuv;
  vec3 v = giro() * o - vec3(0.0, 0.0, 3.5366 - 3.1539 * zoom);
  vVis = v;
  float f = 1.7320508, ar = uRes.x / uRes.y, pe = 0.01, lo = 100.0;
  gl_Position = vec4(v.x * f / ar, v.y * f, (v.z * (lo + pe) / (pe - lo)) + 2.0 * lo * pe / (pe - lo), -v.z);
}`;
const STG_FS = `#version 300 es
#define POR_VERTICE true
in vec2 vUv; in vec3 vObj; in vec3 vVis; in vec3 vBar; in vec4 vCor; out vec4 o;
void main(){
  if (wired > 0.5) { vec3 w = fwidth(vBar); vec3 e = smoothstep(vec3(0.0), w * 1.2, vBar); if (min(e.x, min(e.y, e.z)) > 0.5) discard; }
  vec4 t = POR_VERTICE ? vCor : texture(uTex, vUv);
  vec3 c = t.a > 0.001 ? t.rgb / t.a : t.rgb;
  if (satur > 0.5) { float g = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(g), c, 1.0 + 4.0 * samount); }
  if (light > 0.5) { vec3 n = normalize(cross(dFdx(vVis), dFdy(vVis))); if (dot(n, -vVis) < 0.0) n = -n;
    float k = lflat > 0.5 ? 1.0 : max(n.z, 0.0); c *= max(minlight, k); }
  o = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

export const R6 = [
  // Cópias em caudas que saem do centro. Cópia i de n: posição na cauda fp = (i/(n−1))^p, tamanho e giro por fs = (i/n)^p,
  // p = 8^(Distribution/100 − 0,5). Centro da cópia = Center × L/2 + Tail Length × L × fp ao longo da cauda e
  // Distortion × L × fp(1−fp) de lado (L = largura). Tamanho = Start × (1 − fs(1 − End)); giro = Start − End × fs.
  // Cauda k de t: direção k × 360°/t; Tail Rotation gira as cópias da cauda k em TR × 3,6° × (1 + k/t).
  // Por cima fica a cópia do centro; entre caudas, a de número maior. (Medido: centros com erro de ~1 px.)
  def({ id: 'linearcloner', name: 'Linear Cloner', desc: 'Cópias em fila saindo do centro, diminuindo e girando ao longo de cada cauda.',
    params: [N('clones', 'Clones', 'Cópias', 25, 1, 50, 1), N('tails', 'Tails', 'Caudas', 2, 1, 8, 1), N('center', 'Center', 'Centro', 0, -1, 1), N('tlen', 'Tail Length', 'Comprimento da cauda', 0.5, -1, 1),
      N('sscale', 'Start Scale', 'Escala inicial', 50, 0, 100, 0.1, ' %'), N('srot', 'Start Rotation', 'Giro inicial', 0, -180, 180, 0.1, '°'), N('escale', 'End Scale', 'Escala final', 0, 0, 100, 0.1, ' %'), N('erot', 'End Rotation', 'Giro final', 90, 0, 360, 0.1, '°'),
      N('distrib', 'Distribution', 'Distribuição', 50, 0, 100, 0.1, ' %'), N('distort', 'Distortion', 'Curvatura', 45, -100, 100, 0.1, ' %'), B('reverse', 'Reverse', 'Inverter a ordem'),
      N('trot', 'Tail Rotation', 'Giro por cauda', 0, 0, 100, 0.1, ' %'), N('mrot', 'Master Rotation', 'Giro geral', 0, -180, 180, 0.1, '°'),
      B('den', 'Delay Enabled', 'Atraso ligado'), N('damt', 'Delay Amount', 'Quanto de atraso', 0.5, 0, 1),
      L('dord', 'Delay Order', 'Ordem do atraso', ['New To Old', 'Old To New', 'Bounce', 'Bounce Tail', 'Random'], ['Do novo ao velho', 'Do velho ao novo', 'Vai e volta', 'Vai e volta por cauda', 'Sorteado']),
      L('dfill', 'Delay Fill', 'Preenchimento do atraso', ['Repeat', 'Transparent'], ['Repetir', 'Transparente'])],
    glsl: `vec4 fx(vec2 uv){
      vec2 P = vec2(uv.x, 1.0 - uv.y) * uRes, Cn = uRes * 0.5; float W = uRes.x;
      int n = int(floor(clones + 0.001)), t = int(floor(tails + 0.001));
      float p = pow(8.0, distrib / 100.0 - 0.5), mr = radians(mrot);
      vec4 acc = vec4(0.0);
      for (int a = 0; a < 50; a++) { if (a >= n) break;
        int i = reverse > 0.5 ? n - 1 - a : a;
        float fs = i > 0 ? pow(float(i) / float(n), p) : 0.0, fp = i > 0 ? pow(float(i) / float(n - 1), p) : 0.0;
        float s = sscale / 100.0 * mix(1.0, escale / 100.0, fs);
        if (s <= 0.0) continue;
        float th0 = radians(srot - erot * fs) + mr;
        vec2 loc = vec2(center * 0.5 * W + tlen * W * fp, distort / 100.0 * W * fp * (1.0 - fp));
        for (int kk = 0; kk < 8; kk++) { if (kk >= t) break;
          int k = t - 1 - kk; float fk = float(k) / float(t);
          vec2 c = Cn + rot2(loc, 6.2831853 * fk + mr);
          float th = th0 + radians(trot * 3.6) * (1.0 + fk);
          vec2 q = rot2(P - c, -th) / (s * uRes) + 0.5;
          if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) continue;
          vec4 s4 = texture(uTex, vec2(q.x, 1.0 - q.y));
          acc += s4 * (1.0 - acc.a);
          if (acc.a > 0.999) return acc;
        }
      }
      return acc; }` }),
  // Cópias em roda. Cópia i de n: ângulo (a partir do alto, sentido horário) = Fan × 360° × (i + Fan Offset)/n;
  // raio = Start Radius × L/2 × (1 − (i/n)(1 − End Radius)); tamanho = Start × (1 − (i/n)(1 − End));
  // giro = Start + End × Fan × (i + Fan Offset)/n. Por cima fica a de número maior, contado a partir de Fan Offset × n (a ordem dá a volta). (Medido: centros com erro de ~1 px.)
  def({ id: 'radialcloner', name: 'Radial Cloner', desc: 'Cópias em roda em volta do centro, com raio, tamanho e giro mudando de uma para a outra.',
    params: [N('clones', 'Clones', 'Cópias', 8, 1, 50, 1), N('srad', 'Start Radius', 'Raio inicial', 0.5, 0, 1), N('sscale', 'Start Scale', 'Escala inicial', 25, 0, 100, 0.1, ' %'), N('srot', 'Start Rotation', 'Giro inicial', 0, -180, 180, 0.1, '°'),
      N('erad', 'End Radius', 'Raio final', 1, 0, 1), N('escale', 'End Scale', 'Escala final', 100, 0, 100, 0.1, ' %'), N('erot', 'End Rotation', 'Giro final', 360, 0, 360, 0.1, '°'),
      N('fan', 'Fan', 'Abertura do leque', 100, 0, 100, 0.1, ' %'), N('fanoff', 'Fan Offset', 'Deslocamento do leque', 0, 0, 100, 0.1, ' %'), N('mrot', 'Master Rotation', 'Giro geral', 0, -180, 180, 0.1, '°'),
      B('den', 'Delay Enabled', 'Atraso ligado'), N('damt', 'Delay Amount', 'Quanto de atraso', 0.5, 0, 1), L('dord', 'Delay Order', 'Ordem do atraso', ATRASO, ATRASO_PT), L('dfill', 'Delay Fill', 'Preenchimento do atraso', ['Repeat', 'Transparent'], ['Repetir', 'Transparente'])],
    glsl: `vec4 fx(vec2 uv){
      vec2 P = vec2(uv.x, 1.0 - uv.y) * uRes, Cn = uRes * 0.5; float W = uRes.x;
      int n = int(floor(clones + 0.001)); float mr = radians(mrot);
      vec4 acc = vec4(0.0);
      for (int a = 0; a < 50; a++) { if (a >= n) break;
        int i = ((n - 1 - a - int(floor(fanoff / 100.0 * float(n) + 0.001))) % n + n) % n; float f = float(i) / float(n), g = fan / 100.0 * (float(i) + fanoff / 100.0) / float(n);
        float s = sscale / 100.0 * mix(1.0, escale / 100.0, f);
        if (s <= 0.0) continue;
        float ang = 6.2831853 * g + mr, rad = srad * 0.5 * W * mix(1.0, erad, f);
        vec2 c = Cn + rad * vec2(sin(ang), -cos(ang));
        float th = radians(srot + erot * g) + mr;
        vec2 q = rot2(P - c, -th) / (s * uRes) + 0.5;
        if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) continue;
        vec4 s4 = texture(uTex, vec2(q.x, 1.0 - q.y));
        acc += s4 * (1.0 - acc.a);
        if (acc.a > 0.999) return acc;
      }
      return acc; }` }),
  // Parede de n × n telas vista em perspectiva. n = 2^(4 × Screens); a parede enche a tela com Zoom 1 e cresce 1/Zoom².
  // Giros de ±45° feitos no quadrado −1…1 (por isso a imagem inclina junto com a proporção da tela); perspectiva
  // z/3 antes do zoom (medido: 0,03 com Zoom 0,3). Pan anda meia parede para cada lado. GapSize² é a parte de cada
  // tela que vira vão. BrightnessVary escurece cada tela por um sorteio (os 4 valores medidos valem para 2 × 2).
  // SubscreenMode: até 0,25 a imagem inteira em cada tela; 0,5 o miolo ampliado 2×; daí em diante um recorte sorteado.
  def({ id: 'videowall', name: 'VideoWall', desc: 'Parede de telas repetindo a imagem, com zoom, giro em 3D, vão entre as telas e brilho variado.',
    params: [N('screens', 'Screens', 'Telas', 0.3, 0, 1), N('zoom', 'Zoom', 'Zoom', 0.3, 0, 1), N('rotx', 'RotateX', 'Giro X', 0.5, 0, 1), N('roty', 'RotateY', 'Giro Y', 0.5, 0, 1), N('rotz', 'RotateZ', 'Giro Z', 0.5, 0, 1),
      N('panx', 'PanX', 'Deslocamento X', 0.5, 0, 1), N('pany', 'PanY', 'Deslocamento Y', 0.5, 0, 1), N('subsize', 'SubscreenSize', 'Tamanho da tela maior', 0, 0, 1), N('submode', 'SubscreenMode', 'Modo das telas', 0, 0, 1),
      N('gap', 'GapSize', 'Vão', 0, 0, 1), N('vary', 'BrightnessVary', 'Variação de brilho', 0, 0, 1), B('blackbg', 'Black BG', 'Fundo preto')],
    glsl: `vec4 fx(vec2 uv){
      vec4 bg = vec4(0.0, 0.0, 0.0, blackbg > 0.5 ? 1.0 : 0.0);
      if (zoom <= 0.0) return bg;
      float S = 1.0 / (zoom * zoom), t = 1.0 / (3.0 * S);
      float ax = radians((rotx - 0.5) * 90.0), ay = radians((0.5 - roty) * 90.0), az = radians((0.5 - rotz) * 90.0);
      float cx = cos(ax), sx = sin(ax), cy = cos(ay), sy = sin(ay), cz = cos(az), sz = sin(az);
      mat3 RX = mat3(1.0, 0.0, 0.0, 0.0, cx, sx, 0.0, -sx, cx), RY = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy), RZ = mat3(cz, sz, 0.0, -sz, cz, 0.0, 0.0, 0.0, 1.0);
      mat3 R = RZ * RY * RX;
      vec3 O = vec3(uv.x * 2.0 - 1.0, 1.0 - 2.0 * uv.y, 0.0), d = vec3(O.xy * t, 1.0), Nn = R[2];
      float dn = dot(d, Nn); if (abs(dn) < 1e-6) return bg;
      float z = -dot(O, Nn) / dn; if (1.0 + z * t <= 0.0) return bg;
      vec3 pw = (O + z * d) * R;
      vec2 X = pw.xy / S - vec2((panx - 0.5) * 2.0, (0.5 - pany) * 2.0);
      if (abs(X.x) > 1.0 || abs(X.y) > 1.0) return bg;
      float n = subsize > 0.0 ? 1.0 : floor(pow(2.0, 4.0 * screens) + 0.001);
      vec2 U = (X + 1.0) * 0.5 * n, cell = min(floor(U), n - 1.0), f = U - cell;
      float g = 1.0 - gap * gap; if (g <= 0.0) return bg;
      f = (f - 0.5) / g + 0.5;
      if (f.x < 0.0 || f.y < 0.0 || f.x > 1.0 || f.y > 1.0) return bg;
      float m = floor(submode * 3.0 + 0.001);
      if (m > 1.5) { float zf = 4.0 + 3.0 * hash(cell + 7.3); vec2 c = vec2(hash(cell + 1.7), hash(cell + 4.1)); f = mix(vec2(0.5 / zf), vec2(1.0 - 0.5 / zf), c) + (f - 0.5) / zf; }
      else if (m > 0.5) f = (f - 0.5) * 0.5 + 0.5;
      float r = n == 2.0 ? (cell.x < 0.5 ? (cell.y < 0.5 ? 0.885 : 0.9) : (cell.y < 0.5 ? 0.08 : 0.015)) : hash(cell + 2.9);
      vec4 c4 = texture(uTex, vec2(f.x, 1.0 - f.y));
      c4.rgb *= 1.0 - vary * r;
      return c4 + bg * (1.0 - c4.a); }` }),
  // Um cubo oco (aresta 2) com n × n ladrilhos por face, n = 2 + 14 × Resolution; cada ladrilho mostra a imagem
  // inteira e está presente por sorteio (Amount: de ~10 % a 100 %). Câmera com 45° de abertura a 9 − 8 × Zoom do centro;
  // giro X·Y·Z de (valor − 0,5) × 360°. Medido com o cubo cheio (contorno igual em 99,9 %); quais ladrilhos faltam
  // é sorteio, não bate por pixel. Num Cubes soma cubos girados ao acaso (a quantidade é palpite).
  def({ id: 'cubetiles', name: 'Cube Tiles', desc: 'Um cubo feito de ladrilhos com a imagem, alguns faltando, visto em perspectiva.',
    params: [N('res', 'Resolution', 'Resolução', 0.3, 0, 1), N('zoom', 'Zoom', 'Zoom', 0.75, 0, 1), N('amount', 'Amount', 'Quantidade', 0.5, 0, 1), E('rand', 'Randomize', 'Sortear de novo'),
      N('rotx', 'Rotate X', 'Giro X', 0.6, 0, 1), N('roty', 'Rotate Y', 'Giro Y', 0.6, 0, 1), N('rotz', 'Rotate Z', 'Giro Z', 0.5, 0, 1), N('ncubes', 'Num Cubes', 'Mais cubos', 0, 0, 1), B('blackbg', 'Black BG', 'Fundo preto')],
    glsl: `mat3 ctRX(float a){ float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
    mat3 ctRY(float a){ float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
    mat3 ctRZ(float a){ float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
    bool ctTem(float eixo, float plano, vec2 ij, float seed, float p){ return hash(vec2(eixo * 17.0 + plano + seed * 53.0, ij.x + ij.y * 31.0 + seed * 7.0)) < p; }
    vec4 ctCor(int a, vec3 g){ vec3 f = fract(g); vec2 t = a == 0 ? vec2(f.z, f.y) : a == 1 ? vec2(f.x, 1.0 - f.z) : vec2(f.x, f.y); return texture(uTex, t); }
    // o cubo é oco: só as 6 faces têm ladrilhos, vistos pelos dois lados. Devolve a cor do primeiro presente e a distância em th
    vec4 ctCubo(vec3 o, vec3 d, float n, float p, float seed, out float th){
      th = 1e9;
      vec3 inv = 1.0 / d, t1 = (-1.0 - o) * inv, t2 = (1.0 - o) * inv, tn = min(t1, t2), tf = max(t1, t2);
      float tN = max(max(tn.x, tn.y), tn.z), tF = min(min(tf.x, tf.y), tf.z);
      if (tN >= tF || tF <= 0.0) return vec4(0.0);
      for (int k = 0; k < 2; k++) {
        float t = k == 0 ? tN : tF; if (t <= 0.0) continue;
        vec3 tt = k == 0 ? tn : tf;
        int a = k == 0 ? (tn.x >= tN ? 0 : tn.y >= tN ? 1 : 2) : (tf.x <= tF ? 0 : tf.y <= tF ? 1 : 2);
        vec3 pt = o + d * t, g = clamp((pt + 1.0) * 0.5 * n, 0.0, n - 0.0001), cell = floor(g);
        float lado = (a == 0 ? pt.x : a == 1 ? pt.y : pt.z) > 0.0 ? 1.0 : 0.0;
        vec2 ij = a == 0 ? cell.yz : a == 1 ? cell.xz : cell.xy;
        if (ctTem(float(a), lado, ij, seed, p)) { th = t; return ctCor(a, g); }
      }
      return vec4(0.0); }
    vec4 fx(vec2 uv){
      vec4 bg = vec4(0.0, 0.0, 0.0, blackbg > 0.5 ? 1.0 : 0.0);
      float n = 2.0 + floor(14.0 * res + 0.001), p = 0.1 + 0.9 * amount, f = 2.41421356;
      mat3 R = ctRX((rotx - 0.5) * 6.2831853) * ctRY((roty - 0.5) * 6.2831853) * ctRZ((rotz - 0.5) * 6.2831853);
      vec3 eye = vec3(0.0, 0.0, 9.0 - 8.0 * zoom), dir = vec3((uv.x - 0.5) * 2.0 * ar() / f, (uv.y - 0.5) * 2.0 / f, -1.0);
      vec3 o = eye * R, d = dir * R; d += vec3(equal(d, vec3(0.0))) * 1e-6;
      float best = 1e9, th; vec4 c = ctCubo(o, d, n, p, 0.0, th), r = vec4(0.0);
      if (th < best) { best = th; r = c; }
      int extra = int(ceil(ncubes * 8.0 - 0.001));
      for (int k = 1; k <= 8; k++) { if (k > extra) break; float fk = float(k);
        mat3 Rk = ctRX(hash(vec2(fk, 1.3)) * 6.2831853) * ctRY(hash(vec2(fk, 2.7)) * 6.2831853) * ctRZ(hash(vec2(fk, 4.1)) * 6.2831853);
        vec3 ok = o * Rk, dk = d * Rk; dk += vec3(equal(dk, vec3(0.0))) * 1e-6;
        c = ctCubo(ok, dk, n, p, fk, th); if (th < best) { best = th; r = c; } }
      return r + bg * (1.0 - r.a); }` }),
  // n = 50 × Iterations cópias somadas (cada soma arredondada em 8 bits, alfa = opacidade²); BlendMode ≥ 0,5 põe uma
  // sobre a outra. A cópia j (de 0) parte da anterior e anda (valor − 0,5)/15 da tela (os D… somam j vezes isso), gira
  // (valor − 0,5) × 24° e escala 1 + j(valor − 0,5)/15 (DScale: j(j−1)/2). Tudo no quadrado −1…1, sem perspectiva.
  // Medido só nos passos de deslocamento, escala, giro X e opacidade; o resto segue por analogia (a soma estoura
  // em branco e esconde quase tudo). TranslateZ não mudou nada no gabarito.
  def({ id: 'iterate', name: 'Iterate', desc: 'Cópias somadas em cadeia, cada uma deslocada, girada e escalada a partir da anterior.',
    params: [N('strength', 'TransformStrength', 'Força da transformação', 1, 0, 1), N('iter', 'Iterations', 'Repetições', 0.3, 0, 1), N('sop', 'StartOpacity', 'Opacidade inicial', 1, 0, 1), N('opc', 'OpacityChange', 'Mudança de opacidade', 0.5, 0, 1),
      N('tx', 'TranslateX', 'Deslocamento X', 0.5, 0, 1), N('ty', 'TranslateY', 'Deslocamento Y', 0.5, 0, 1), N('tz', 'TranslateZ', 'Deslocamento Z', 0.5, 0, 1), N('rx', 'RotateX', 'Giro X', 0.5, 0, 1), N('ry', 'RotateY', 'Giro Y', 0.5, 0, 1), N('rz', 'RotateZ', 'Giro Z', 0.5, 0, 1), N('sc', 'Scale', 'Escala', 0.5, 0, 1),
      N('dopc', 'DOpacityChange', 'Aceleração da opacidade', 0.5, 0, 1), N('dtx', 'DTranslateX', 'Aceleração: deslocamento x', 0.5, 0, 1), N('dty', 'DTranslateY', 'Aceleração: deslocamento y', 0.5, 0, 1), N('dtz', 'DTranslateZ', 'Aceleração: deslocamento z', 0.5, 0, 1), N('drx', 'DRotateX', 'Aceleração: giro x', 0.5, 0, 1), N('dry', 'DRotateY', 'Aceleração: giro y', 0.5, 0, 1), N('drz', 'DRotateZ', 'Aceleração: giro z', 0.5, 0, 1), N('dsc', 'DScale', 'Aceleração: escala', 0.5, 0, 1),
      N('blend', 'BlendMode', 'Modo de mistura', 0, 0, 1), N('grx', 'GRotateX', 'Giro geral X', 0.5, 0, 1), N('gry', 'GRotateY', 'Giro geral Y', 0.5, 0, 1), N('grz', 'GRotateZ', 'Giro geral Z', 0.5, 0, 1), B('blackbg', 'Black BG', 'Fundo preto')],
    glsl: `vec4 fx(vec2 uv){
      vec4 bg = vec4(0.0, 0.0, 0.0, blackbg > 0.5 ? 1.0 : 0.0);
      int n = int(floor(iter * 50.0 + 0.5));
      vec2 p = uv * 2.0 - 1.0;
      float gz = (grz - 0.5) * 6.2831853, cgx = cos((grx - 0.5) * 6.2831853), cgy = cos((gry - 0.5) * 6.2831853);
      if (abs(cgx) < 1e-4 || abs(cgy) < 1e-4) return bg;
      p = rot2(p, -gz); p /= vec2(cgy, cgx);
      vec4 acc = vec4(0.0); float st = strength, sax = 0.0, say = 0.0;
      for (int j = 0; j < 50; j++) { if (j >= n) break; float fj = float(j), fk = fj + 1.0, tri = fj * (fj - 1.0) * 0.5;
        vec2 t = (vec2(tx, ty) - 0.5 + (vec2(dtx, dty) - 0.5) * fj) * st / 3.75;
        float az = radians(((rz - 0.5) + (drz - 0.5) * fj) * 24.0) * st;
        sax += radians(((rx - 0.5) + (drx - 0.5) * fj) * 24.0) * st; say += radians(((ry - 0.5) + (dry - 0.5) * fj) * 24.0) * st;
        float sk = 1.0 + ((sc - 0.5) * fj + (dsc - 0.5) * tri) * st / 15.0;
        if (abs(sk) < 1e-4) break;
        p = rot2(p - t, -az) / sk;
        vec2 sq = vec2(cos(say), cos(sax));
        float op = clamp(sop + (opc - 0.5) * fk / 30.0 + (dopc - 0.5) * fk * (fk + 1.0) / 60.0, 0.0, 1.0);
        if (abs(sq.x) < 1e-4 || abs(sq.y) < 1e-4 || op <= 0.0) continue;
        vec2 q = p / sq;
        if (abs(q.x) > 1.0 || abs(q.y) > 1.0) continue;
        vec4 c = texture(uTex, q * 0.5 + 0.5);
        if (blend < 0.375) acc = min(acc + floor(vec4(c.rgb * op, c.a * op * op) * 255.0 + 0.5) / 255.0, 1.0);
        else { vec4 s4 = c * op; acc = s4 + acc * (1.0 - s4.a); }
      }
      acc.rgb = min(acc.rgb, vec3(acc.a));
      return acc + bg * (1.0 - acc.a); }` }),
  // Túnel: a largura da imagem dá a volta (u = 1 − ângulo/360°, horário), a altura vai para o fundo
  // (fundura = 1 − 0,0914/(ρ + 0,0907) − Position, ρ = raio/meia altura; cada volta mostra de 0,055 a 0,996 da altura;
  // lei ajustada às fotos, erro ~0,003).
  // Rotation soma (0,5 − valor) a u; Kaleidoscope repete o ângulo 2^(4 × valor) vezes; Twist torce u com a fundura.
  // TurnH/TurnV puxam o centro (valor − 0,5) × min(4 × fundura, 1,2). Speed 0,5 é parado; a imagem anda 30 × (0,5 − Speed)³ alturas
  // por segundo (medido no 02-12 com o Resolume a 30 quadros por segundo, sondas/tunnel_veloc.py: 0 → +3,75; 0,25 → +0,47; 0,4 → +0,03). Segunda passada (fotos com o efeito recém-posto, fase zerada): Twist torce 4 × (0,5 − valor) × fundura
  // (de ~85 para ~13 de diferença); Kaleidoscope (17 a 47) e Wobble (38 a 60) seguem em aberto.
  // Plano 02-10 (sondas/tunnel_mapa.py, imagem em que cada pixel carrega a própria posição): cada fundura d é um círculo de raio
  // 0,0935/d − 0,0933 com o centro em 3,905 × d × (Turn − 0,5) − 0,327 × raio × sen(24 × Wobble × d) (o Wobble é parado e a força dele só
  // muda a frequência: 4 × Wobble ondas ao longo da fundura, 8π e não 24, conferido pelos zeros do centro dos anéis no 02-12); vale o círculo mais perto que cobre o ponto (os da frente tapam os de trás). Kaleidoscope: 2, 4, 8 ou 16 gomos
  // (trocas em 0,25 / 0,5 / 0,75), cada gomo mostra a largura inteira e volta nos últimos 11,25°. A imagem escurece para o fundo:
  // 2 × (1,002 − d), e some para d > 0,91. O túnel deles é uma malha em perspectiva (z = d/(1 − d), raio na tela 0,0935/z) com um anel a
  // cada 1/32 de d, 30 anéis; entre dois anéis a parede é reta, então Twist, curvas e Wobble valem nos anéis e o meio é interpolado
  // (é o que deixa a espiral do Twist facetada). Twist gira cada anel 4 × (0,5 − valor) × d de volta. A altura da imagem vai de 0,059 a 1 em cada volta; Twist torce 3,98 × (0,5 − valor) × d.
  def({ id: 'tunnel', name: 'Tunnel', desc: 'Túnel sem fim feito da imagem, com torção, caleidoscópio e curvas.',
    params: [N('pos', 'Position', 'Posição', 0, 0, 1), N('speed', 'Speed', 'Velocidade', 0.5, 0, 1), N('twist', 'Twist', 'Torção', 0.5, 0, 1), N('kal', 'Kaleidoscope', 'Caleidoscópio', 0, 0, 1), N('rot', 'Rotation', 'Giro', 0.5, 0, 1),
      N('turnh', 'TurnH', 'Curva horizontal', 0.5, 0, 1), N('turnv', 'TurnV', 'Curva vertical', 0.5, 0, 1), N('wobh', 'WobbleH', 'Balanço horizontal', 0, 0, 1), N('wobv', 'WobbleV', 'Balanço vertical', 0, 0, 1), B('blackbg', 'Black BG', 'Fundo preto')],
    glsl: `float tnZ(float d){ return d / (1.0 - 0.99786 * d); }
    vec2 tnW(float d){ return 3.905 * d * tnZ(d) * vec2(turnh - 0.5, turnv - 0.5) - 0.03057 * sin(25.132741 * d * vec2(wobh, wobv)); }
    float tnG(vec2 Q, float d, out vec2 P, out float s, out float k){
      k = min(floor(d * 32.0), 29.0); float z0 = tnZ(k / 32.0), z1 = tnZ((k + 1.0) / 32.0), z = tnZ(d);
      s = (z - z0) / (z1 - z0); float dth = 0.7853982 * (0.5 - twist);
      P = Q - mix(tnW(k / 32.0), tnW((k + 1.0) / 32.0), s) / z;
      return length(P) - 0.0935 * sqrt((1.0 - s) * (1.0 - s) + s * s + 2.0 * s * (1.0 - s) * cos(dth)) / z; }
    vec4 fx(vec2 uv){
      vec2 Q = (uv - 0.5) * uRes / (uRes.y * 0.5), P; float s, k;
      float d0 = 0.01, d1 = 0.9375; bool hit = false;
      for (int i = 1; i <= 120; i++) { float d = 0.01 + 0.9275 * float(i) / 120.0; if (tnG(Q, d, P, s, k) >= 0.0) { d1 = d; hit = true; break; } d0 = d; }
      vec4 bg = vec4(0.0, 0.0, 0.0, blackbg > 0.5 ? 1.0 : 0.0);
      for (int i = 0; i < 8; i++) { float m = 0.5 * (d0 + d1); if (tnG(Q, m, P, s, k) >= 0.0) d1 = m; else d0 = m; }
      float d = 0.5 * (d0 + d1); tnG(Q, d, P, s, k);
      if (!hit || d > 0.90625) return bg;
      float dth = 0.7853982 * (0.5 - twist);
      float u = fract(atan(P.y, P.x) / 6.2831853 + 0.5 - rot + (0.5 - twist) * 4.0 * k / 32.0 + atan(s * sin(dth), 1.0 - s + s * cos(dth)) / 6.2831853);
      float n = kal <= 0.0 ? 1.0 : pow(2.0, ceil(4.0 * kal - 0.0001));
      if (n > 1.5) { float t = fract(u * n), w = n / 32.0; u = t < 1.0 - w ? t : (1.0 - t) * (1.0 - w) / w; }
      float sv = 0.5 - speed, v = 0.059 + 0.941 * fract(1.0004 - d - pos + 30.0 * sv * sv * sv * uTime);
      vec4 c = texture(uTex, vec2(u, 1.0 - v)) * clamp(2.0 * (1.002 - d), 0.0, 1.0);
      return c + bg * (1.0 - c.a); }` }),
  // No Resolume, sem o arquivo de mapa (Image) a saída é vazia: é o que o gabarito mostra em todos os casos.
  // O motor ainda não carrega um arquivo por efeito, então os controles ficam e a saída sai vazia como lá.
  def({ id: 'uvmap', name: 'UV Map', desc: 'Redesenha a imagem seguindo um mapa de coordenadas (vermelho = horizontal, verde = vertical). Sem um mapa carregado a saída fica vazia, como no Resolume; carregar o mapa ainda não é possível aqui.',
    params: [B('flipu', 'Flip U', 'Espelhar U'), B('flipv', 'Flip V', 'Espelhar V'), N('offx', 'Offset X', 'Deslocamento X', 0, 0, 1), N('offy', 'Offset Y', 'Deslocamento Y', 0, 0, 1),
      N('fstr', 'Filter Strength', 'Força do filtro', 0.25, 0, 1), C('fcolor', 'Filter Color', 'Cor do filtro', '#00000000', true), B('blacktr', 'Black Is Transparent', 'Preto é transparente')],
    glsl: `vec4 fx(vec2 uv){ return vec4(0.0); }` }),
  // Medido no Resolume (02-13, sondas/triangulate.py): grade de triângulos equiláteros com um vértice no centro; o nível l
  // tem lado Scale × altura × (2/3)^l. Cada triângulo lê a imagem (com interpolação) no meio da altura da sua fileira, na
  // vertical do seu centro. Brilho = (2R + 3G + B) / 6; d = ceil(1 / brilho) − 2 (claridade ≥ 1/2 → 0, de 1/3 a 1/2 → 1,
  // de 1/4 a 1/3 → 2...). Com Flip Direction o ponto desce de nível enquanto min(d, Levels − 1) > nível (o escuro fica
  // miúdo); sem ele o alvo é Levels − 1 − min(d, Levels − 1), contado a partir do nível em que está e limitado pelo do
  // triângulo de cima (o claro fica miúdo). Só as arestas inclinadas escurecem (tabela medida pela distância à aresta).
  // Threshold apaga (transparente) o triângulo com brilho abaixo do limiar. Gabarito: 28,5 → 0,56.
  def({ id: 'triangulate', name: 'Triangulate', desc: 'A imagem vira um mosaico de triângulos, menores onde é mais escura (ou mais clara, sem Flip Direction).',
    params: [N('scale', 'Scale', 'Escala', 0.125, 0, 1), N('levels', 'Levels', 'Níveis', 4, 1, 10, 1), B('flip', 'Flip Direction', 'Inverter a direção', 1), N('thresh', 'Threshold', 'Limiar', 0, 0, 1)],
    glsl: `const float trT[14] = float[14](0.0, 0.017, 0.034, 0.051, 0.068, 0.10, 0.137, 0.171, 0.24, 0.34, 0.51, 0.68, 0.85, 1.0);
    const float trF[14] = float[14](0.788, 0.83, 0.854, 0.869, 0.881, 0.896, 0.907, 0.92, 0.935, 0.95, 0.97, 0.979, 0.994, 1.0);
    float trSombra(float t){ for (int i = 1; i < 14; i++) if (t <= trT[i]) return mix(trF[i - 1], trF[i], (t - trT[i - 1]) / (trT[i] - trT[i - 1])); return 1.0; }
    float trLum(vec3 c){ return dot(c, vec3(2.0, 3.0, 1.0) / 6.0); }
    vec4 fx(vec2 uv){
      if (scale <= 0.0) return tex(uv);
      vec2 p = (uv - 0.5) * uRes;
      int n = max(1, int(floor(levels + 0.001))); float fn = float(n), T = 1e9;
      vec4 col = vec4(0.0); float sd = 0.0;
      for (int l = 0; l < 10; l++) { if (l >= n) break;
        sd = scale * uRes.y * pow(2.0 / 3.0, float(l)); float h = sd * 0.8660254;
        vec2 q = vec2(p.x / sd - p.y / (2.0 * h), p.y / h), c = floor(q), f = q - c;
        bool up = f.x + f.y < 1.0; vec2 s = c + (up ? vec2(0.25, 0.5) : vec2(0.75, 0.5));
        col = tex(vec2((s.x + s.y * 0.5) * sd, s.y * h) / uRes + 0.5);
        float lu = trLum(un(col)), d = lu > 1e-6 ? max(ceil(1.0 / lu - 1e-4) - 2.0, 0.0) : 99.0;
        float fl = float(l), m = min(d, fn - 1.0);
        bool para;
        if (flip > 0.5) para = m <= fl; else { T = min(T, fl + fn - 1.0 - m); para = T <= fl; }
        if (para) break; }
      float h = sd * 0.8660254, a = (p.x - p.y / 1.7320508) / sd, b = (p.x + p.y / 1.7320508) / sd;
      float dd = min(abs(a - floor(a + 0.5)), abs(b - floor(b + 0.5))) * h;
      vec3 u = un(col) * trSombra(clamp(dd / (h * 0.5), 0.0, 1.0));
      if (thresh > 0.0 && trLum(un(col)) < thresh - 1e-4) return vec4(0.0);
      return pre(u, col.a); }` }),
  // Camadas da imagem em escalas crescentes (Range), somadas e sempre avançando (Zoom) e girando (Rotation Speed).
  // Mexe sozinho: não bate por pixel; a conta do peso de cada camada é aproximada.
  def({ id: 'infinitezoom', name: 'Infinite Zoom', desc: 'Zoom sem fim: camadas da imagem em escalas crescentes, somadas, avançando e girando.',
    params: [N('rspeed', 'Rotation Speed', 'Velocidade do giro', 0, -2, 2), N('zoom', 'Zoom', 'Zoom', 0.05, -0.2, 0.2, 0.001), N('range', 'Range', 'Alcance', 3, 0, 20, 0.1), N('alpha', 'Alpha', 'Opacidade', 0.5, 0, 1), N('slices', 'Num Slices', 'Camadas', 10, 2, 30, 1), E('reset', 'Reset', 'Reiniciar')],
    glsl: `vec4 fx(vec2 uv){
      int n = int(floor(slices + 0.001)); float fn = float(n), ph = fract(uTime * zoom * 2.0), ang = uTime * rspeed;
      vec2 p = (uv - 0.5) * vec2(ar(), 1.0); vec4 acc = vec4(0.0);
      for (int i = 0; i < 30; i++) { if (i >= n) break;
        float t = (float(i) + ph) / fn, sc = exp(range * t), w = range > 0.0 ? sin(3.14159265 * t) : 1.0 / fn;
        vec2 q = rot2(p, ang * (1.0 + t)) / sc / vec2(ar(), 1.0) + 0.5;
        acc += texIn(q) * w * alpha * (range > 0.0 ? 0.3 : 2.0); }
      return min(acc, vec4(1.0)); }` }),
  // Os três abaixo são malhas 3D no Resolume (esfera de polígonos com pontas, esfera com espinhos, relevo); aqui são
  // aproximações por marcha de raio num passe só: a forma geral e a resposta dos controles, não a mesma malha.
  // Medido no Resolume 7.28 (02-13, sondas/esfera.py): icosaedro com vértices em (0, ±1, ±φ), subdividido ao meio
  // floor(Resolution × 5) vezes; raio 0,983 × Size; câmera de 60° na vertical a 1,89 − 1,70 × Zoom do centro. Cada face é
  // chapada: o brilho é o z da normal vista da câmera (luz que sai da câmera) e a cor vem da imagem no ponto
  // (|z|, |y|) da normal do próprio objeto, vezes ColorContrast. As pontas saem de um ruído 3D NOSSO (o do Resolume não se
  // mede por fora): o tamanho e o jeito são parecidos, o lugar de cada ponta não é o mesmo.
  def({ id: 'sphere', name: 'Sphere', desc: 'Uma esfera de facetas com pontas, pintada com a imagem.',
    params: [N('size', 'Size', 'Tamanho', 0.3, 0, 1), N('res', 'Resolution', 'Resolução', 0.6, 0, 1), N('extr', 'Extrusion', 'Pontas', 0.1, 0, 1), B('invert', 'Invert', 'Inverter'), N('nphase', 'NoisePhase', 'Fase do ruído', 0, 0, 1),
      L('ntype', 'NoiseType', 'Tipo de ruído', ['Gradient', 'Value', 'Fractal'], ['Gradiente', 'Valor', 'Fractal']), C('cval', 'ColorValue', 'Cor', '#ffffffff', true), L('cmode', 'ColorMode', 'Modo da cor', ['Add', 'Multiply', 'Interpolate'], ['Somar', 'Multiplicar', 'Misturar'], 1),
      N('ccontrast', 'ColorContrast', 'Contraste da cor', 1.5, 1, 10, 0.01), N('tval', 'ThresholdValue', 'Limiar', 0.1, 0, 1), L('tmode', 'ThresholdMode', 'Modo do limiar', ['Color', 'Greyscale', 'Transparent'], ['Cor', 'Cinza', 'Transparente']),
      N('zoom', 'Zoom', 'Zoom', 0.5, 0, 1), N('rotx', 'Rotation X', 'Giro X', 0, -180, 180, 0.1, '°'), N('roty', 'Rotation Y', 'Giro Y', 0, -180, 180, 0.1, '°'), N('rotz', 'Rotation Z', 'Giro Z', 0, -180, 180, 0.1, '°'), B('blackbg', 'Black BG', 'Fundo preto')],
    mesh: { chave: V => String(Math.floor(Math.min(1, Math.max(0, V.res)) * 5 + 1e-6)), gera: V => icosfera(Math.floor(Math.min(1, Math.max(0, V.res)) * 5 + 1e-6)), vs: ESF_VS, fs: ESF_FS },
    glsl: `vec4 fx(vec2 uv){ vec4 m = texture(uMesh, uv); return blackbg > 0.5 ? vec4(m.rgb + (1.0 - m.a) * vec3(0.0), 1.0) : m; }` }),
  // Medido no Resolume 7.28 (02-13, sondas/esfera.py com EFEITO=Stingy Sphere): a mesma icosfera do Sphere (nível
  // floor(Resolution × 5)); raio 0,354 × Sphere size; câmera de 60° a 3,537 − 3,154 × Zoom. A imagem vai em latitude e
  // longitude (centro da vista em u = 0,25), interpolada pelos vértices; cada vértice sai para fora 2 × Extrusion × luma
  // da imagem no seu ponto, somado ao raio (cinzas, R, G, B puros e três tamanhos medidos). Cor da imagem por vértice, sem luz.
  def({ id: 'stingysphere', name: 'Stingy Sphere', desc: 'Uma esfera com a imagem enrolada; as partes claras saltam em espinhos.',
    params: [N('size', 'Sphere size', 'Tamanho da esfera', 0.5, 0, 1), N('extr', 'Extrusion', 'Espinhos', 0.5, 0, 1), B('fft', 'FFT', 'Seguir o som'), L('entrada', 'Input', 'Entrada', ['Local', 'Composition', 'External'], ['Local', 'Composição', 'Externa'], 1),
      N('fallback', 'Fallback', 'Queda', 1000, 100, 2000, 1), N('gain', 'Gain', 'Ganho', 0, -2, 24, 0.1), B('noise', 'Noise', 'Ruído'), N('namount', 'Noise Amount', 'Quanto de ruído', 0.5, 0, 1), B('light', 'Light', 'Luz'), B('lflat', 'Light Flat', 'Luz chapada'),
      N('minlight', 'Min Light', 'Luz mínima', 0.2, 0, 1), B('satur', 'Saturate', 'Saturar'), N('samount', 'Saturate Amount', 'Quanto saturar', 0.2, 0, 1), B('wired', 'Wired', 'Aramado'), B('invert', 'Invert', 'Inverter'),
      N('zoom', 'Zoom', 'Zoom', 0.5, 0, 1), N('res', 'Resolution', 'Resolução', 1, 0, 1), N('rotx', 'Rotate X', 'Giro X', 0, -180, 180, 0.1, '°'), N('roty', 'Rotate Y', 'Giro Y', 0, -180, 180, 0.1, '°'), N('rotz', 'Rotate Z', 'Giro Z', 0, -180, 180, 0.1, '°'), B('blackbg', 'Black BG', 'Fundo preto')],
    mesh: { chave: V => String(Math.floor(Math.min(1, Math.max(0, V.res)) * 5 + 1e-6)), gera: V => icosfera(Math.floor(Math.min(1, Math.max(0, V.res)) * 5 + 1e-6)), vs: STG_VS, fs: STG_FS, mip: true },
    glsl: `vec4 fx(vec2 uv){ vec4 m = texture(uMesh, uv); return blackbg > 0.5 ? vec4(m.rgb, 1.0) : m; }` }),
  def({ id: 'terrain', name: 'Terrain', desc: 'Um relevo ondulado pintado com a imagem, visto de dentro e sempre andando.',
    params: [N('tilt', 'Tilt', 'Inclinação', 1, 0, 90, 0.1, '°'), N('dir', 'Direction', 'Direção', 0, -180, 180, 0.1, '°'), N('posy', 'Position Y', 'Altura da câmera', 8, 0, 35, 0.1), N('height', 'Height', 'Altura do relevo', 15, 0, 23, 0.1), N('wobble', 'Wobble', 'Balanço', 0, 0, 0.02, 0.0005),
      N('speed', 'Speed', 'Velocidade', 1, -3, 3), N('jag', 'Jagginess', 'Aspereza', 0, 0, 1), N('atten', 'Attenuation', 'Atenuação', 100, 10, 300, 1), N('texrep', 'Texture Rep', 'Repetição da imagem', 0, 0, 12, 0.1), B('additive', 'Additive', 'Somar', 1)],
    glsl: `float teAlt(vec2 x){ float h = vnoise(x * 0.035) + 0.5 * vnoise(x * 0.08 + 7.0); h += jag * (vnoise(x * 0.3) + 0.5 * vnoise(x * 0.9)) * 0.5;
      return height * (h - 0.6) * 1.6 + wobble * 400.0 * sin(x.x * 0.05 + uTime * 3.0); }
    vec4 teCor(vec3 p, float t){ vec2 q = fract(p.xz * max(texrep, 1.0) / 120.0 + 0.5);
      vec4 c = tex(q); float k = clamp(atten / max(t, 1.0) * 0.5, 0.0, 1.0); return vec4(c.rgb * k, c.a); }
    vec4 fx(vec2 uv){
      vec2 s = (uv - 0.5) * vec2(ar(), 1.0) * 2.0;
      vec3 ro = vec3(0.0, posy, 0.0), rd = normalize(vec3(s.x, s.y, 1.6));
      rd.yz = rot2(rd.yz, -radians(tilt)); rd.xz = rot2(rd.xz, radians(dir)); ro.xz = rot2(vec2(0.0, uTime * speed * 12.0), radians(dir));
      float t = 1.0; vec4 acc = vec4(0.0);
      for (int i = 0; i < 90; i++) { vec3 p = ro + rd * t; float f = p.y - teAlt(p.xz);
        if (f < 0.02 * t) { vec4 c = teCor(p, t);
          if (additive < 0.5) return vec4(min(c.rgb, vec3(1.0)), 1.0) * c.a;
          acc.rgb += c.rgb * 0.6; acc.a = min(1.0, acc.a + 0.7); t += 6.0 + 0.05 * t; if (acc.a >= 1.0) break; continue; }
        t += max(f * 0.5, 0.05 * t + 0.2); if (t > 600.0) break; }
      return vec4(min(acc.rgb, vec3(acc.a)), acc.a); }` }),
];
