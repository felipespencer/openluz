// ✦ Visual com IA (plano 09-05, maquete criacao-ia-mockup.html): a IA escreve o shader de uma fonte animada no formato das
// fontes do OpenLuz, com controles próprios. O código só roda na placa, e é compilado à parte antes de ir ao ar; se não
// compilar, o erro volta para a IA uma vez. Fica salvo no clipe (clip.vis).
export const VIS_ID = 'visualia';
const RESERVADOS = new Set(['uv', 'v', 'o', 'src', 'main', 'uRes', 'uTime', 'uBeat', 'uAudio', 'uTex', 'uPrev', 'lum', 'hash', 'hsv2rgb', 'noise', 'fbm', 'time', 'float', 'int', 'vec2', 'vec3', 'vec4', 'in', 'out']);
// visual de partida: ondas que pulsam na batida (aparece antes do primeiro pedido)
export const VIS_INICIAL = () => ({
  pedido: '', nome: 'Ondas na batida', status: '', erro: '', servico: '',
  params: [{ key: 'hue', label: 'Cor', def: 0.85, min: 0, max: 1, step: 0.01 }, { key: 'ondas', label: 'Ondas', def: 8, min: 1, max: 20, step: 1 }, { key: 'pulso', label: 'Pulso', def: 0.6, min: 0, max: 1, step: 0.01 }],
  glsl: `vec4 src(vec2 uv){
  vec2 p = uv * 2.0 - 1.0; p.x *= uRes.x / uRes.y;
  float b = pow(1.0 - fract(uBeat), 3.0) * pulso, d = 0.0;
  for (float i = 0.0; i < 20.0; i++) { if (i >= ondas) break;
    float y = sin(p.x * (1.5 + i * 0.35) + uTime * (0.6 + i * 0.07) + i) * (0.25 + b * 0.3) + (i / ondas - 0.5) * 1.4;
    d += 0.012 / abs(p.y - y); }
  vec3 c = mix(hsv2rgb(vec3(hue, 0.8, 1.0)), hsv2rgb(vec3(hue - 0.18, 0.8, 1.0)), uv.x) * d;
  return vec4(c, 1.0);
}`,
});

export const VIS_SISTEMA = `Você escreve shaders GLSL ES 3.00 para o OpenLuz, um programa de VJ e projeção mapeada. O visual é projetado em
paredes e palcos ao vivo: prefira fundo preto, cores fortes, movimento contínuo e contraste alto.

Escreva SÓ a função:
  vec4 src(vec2 uv)
uv vai de (0,0) embaixo à esquerda até (1,1) em cima à direita. Devolva a cor em RGB de 0 a 1 e alfa (1.0 = opaco).

Já existem e você pode usar (não declare de novo):
  uniform vec2 uRes;    // tamanho da imagem em pixels
  uniform float uTime;  // segundos
  uniform float uBeat;  // batidas desde o começo, no BPM do programa: fract(uBeat) vai de 0 a 1 a cada batida
  uniform vec3 uAudio;  // nível do som agora: x graves, y médios, z agudos, de 0 a 1
  float lum(vec3 c); float hash(vec2 p); vec3 hsv2rgb(vec3 hsv);
Seus controles viram uniforms float com o id que você der (não declare: o programa declara).

Regras: nada de #version, #define, #include, texture(), uniforms novos ou "precision". Funções auxiliares suas podem vir
antes de src. Laços com limite constante (no máximo 64 voltas). Corrija a proporção com uRes.x / uRes.y quando desenhar
formas redondas. Use de 1 a 6 controles úteis (cores como matiz de 0 a 1, velocidade, tamanho, quantidade, pulso na batida).

Responda em JSON: {"nome": "curto, em português", "controles": [{"id": "minusculas", "nome": "Em português", "padrao": n, "min": n, "max": n}], "glsl": "o código"}`;

export const VIS_SCHEMA = { type: 'object', additionalProperties: false, required: ['nome', 'controles', 'glsl'], properties: {
  nome: { type: 'string' }, glsl: { type: 'string' },
  controles: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'nome', 'padrao', 'min', 'max'], properties: { id: { type: 'string' }, nome: { type: 'string' }, padrao: { type: 'number' }, min: { type: 'number' }, max: { type: 'number' } } } },
} };

// estilo Riso Brasil (09-06): as regras da skill estilo-riso-halftone-brasil do Felipe
export const VIS_ESTILOS = [['livre', 'Livre'], ['riso', 'Riso Brasil']];
const ESTILO_RISO = `ESTILO OBRIGATÓRIO "Riso Brasil" (risografia do Felipe): papel amarelo vec3(1.0, 0.867, 0.0) (ou creme vec3(0.988, 0.976, 0.941)) por baixo;
de 3 a 6 tintas chapadas, vivas, da paleta: azul (0.063,0.165,0.588), vermelho (0.933,0.141,0.173), verde (0.0,0.62,0.286), rosa choque (1.0,0.243,0.588),
laranja (1.0,0.478,0.102), turquesa (0.0,0.651,0.651), roxo (0.42,0.184,0.627). Cada tinta é uma chapa: multiplique sobre o papel (cor *= mix(1, tinta, cobertura)),
nunca cubra opaco; tinta sobre tinta escurece e cria cor nova. Muita retícula: pontos redondos cujo raio segue o tom, em ângulos diferentes por chapa (15, 45, 75 graus),
ou linhas com espessura pelo tom; cada chapa deslocada alguns pixels (erro de registro). Falhas pequenas e grão leve. Formas chapadas sem contorno. Uma cor de destaque.`;
export function visPedido(texto, anterior, erro, estilo) {
  let user = 'VISUAL: ' + String(texto || '').trim() + (estilo === 'riso' ? '\n\n' + ESTILO_RISO : '');
  if (anterior && erro) user += '\n\nO código anterior não compilou. Erro do compilador:\n' + String(erro).slice(0, 1200) + '\n\nCódigo anterior:\n' + anterior.slice(0, 6000) + '\n\nDevolva a versão corrigida, no mesmo JSON.';
  return { system: VIS_SISTEMA, user, schema: VIS_SCHEMA, tipo: 'visual' };
}

// confere o que veio da IA e põe no formato do clipe; joga erro com o motivo
export function visValida(r) {
  if (!r || typeof r.glsl !== 'string') throw new Error('a IA não devolveu código');
  let glsl = r.glsl.replace(/^```(?:glsl)?\s*/i, '').replace(/```\s*$/, '').trim();
  if (glsl.length > 12000) throw new Error('o código veio grande demais');
  if (/^\s*#/m.test(glsl)) glsl = glsl.split('\n').filter(l => !/^\s*#/.test(l)).join('\n');   // #version, #define: tira
  glsl = glsl.replace(/^\s*precision\s+\w+\s+float\s*;\s*$/gm, '').replace(/^\s*uniform\s[^;]*;\s*$/gm, '');
  if (!/vec4\s+src\s*\(\s*vec2\s+\w+\s*\)/.test(glsl)) throw new Error('o código não tem a função vec4 src(vec2 uv)');
  if (/\btexture\s*\(/.test(glsl)) throw new Error('o código usa textura, que esta fonte não tem');
  const params = [], vistos = new Set();
  for (const c of (Array.isArray(r.controles) ? r.controles : []).slice(0, 8)) {
    const key = String(c.id || '').replace(/[^a-z0-9_]/gi, '').toLowerCase();
    if (!/^[a-z][a-z0-9_]{0,15}$/.test(key) || RESERVADOS.has(key) || vistos.has(key)) continue;
    let min = +c.min, max = +c.max; if (!isFinite(min) || !isFinite(max) || min === max) { min = 0; max = 1; } if (min > max) [min, max] = [max, min];
    const def = Math.max(min, Math.min(max, isFinite(+c.padrao) ? +c.padrao : min));
    const inteiro = Number.isInteger(min) && Number.isInteger(max) && Number.isInteger(def) && max - min >= 3;
    vistos.add(key); params.push({ key, label: String(c.nome || key).slice(0, 24), def, min, max, step: inteiro ? 1 : +((max - min) / 100).toPrecision(2) });
  }
  return { nome: String(r.nome || 'Visual').slice(0, 40), params, glsl };
}
