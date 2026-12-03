// Gera as amostras da bateria do OpenLuz Lízu (plano 17-02) com o ffmpeg embarcado, numa pasta fora do repositório.
// Uso: node tools/lizu-gerar-amostras.mjs [pasta]     (padrão: %TEMP%\openluz-lizu-amostras)
// Cada amostra tem ~3 s de testsrc2 (o contador do quadro está na imagem) e um tom, salvo onde o caso pede sem som.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), FF = path.join(HERE, 'ffmpeg', 'ffmpeg.exe');
const PRINCIPAL = !!process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
export const PASTA = (PRINCIPAL && process.argv[2]) || process.env.LIZU_AMOSTRAS || path.join(os.tmpdir(), 'openluz-lizu-amostras');
fs.mkdirSync(PASTA, { recursive: true });
const V = (w = 640, h = 360, r = 30, d = 3) => ['-f', 'lavfi', '-i', `testsrc2=size=${w}x${h}:rate=${r}:duration=${d}`];
const A = (d = 3) => ['-f', 'lavfi', '-i', `sine=frequency=440:duration=${d}:sample_rate=48000`];
const VA = (...a) => [...V(...a), ...A(a[3] || 3)];
const H264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p'];
const HDR = (trc) => ['-vf', `zscale=tin=bt709:pin=bt709:min=bt709:t=${trc}:p=bt2020:m=bt2020nc:npl=203,format=yuv420p10le`, '-c:v', 'libx265', '-preset', 'fast', '-x265-params', 'log-level=error', '-tag:v', 'hvc1',
  '-color_primaries', 'bt2020', '-color_trc', trc, '-colorspace', 'bt2020nc'];

// transparentes (17-03): testsrc2 com um círculo de borda macia andando sobre fundo transparente (a borda dá para medir)
const ALFA_VF = (extra = '') => ['-vf', "format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*clip((110-hypot(X-W/2-120*sin(T*2),Y-H/2))/30,0,1)'" + extra];
export const ALFA = new Set(['alfa-prores4444.mov', 'alfa-hap.mov', 'alfa-vp9.webm', 'alfa-png.mov', 'alfa-qtrle.mov', 'alfa.gif']);
// [arquivo, argumentos, o que se espera ('ok' | 'erro'), nota]
export const AMOSTRAS = [
  // recipientes
  ['h264.mp4', [...VA(), ...H264, '-c:a', 'aac'], 'ok'],
  ['h264.mov', [...VA(), ...H264, '-c:a', 'aac'], 'ok'],
  ['h264.m4v', [...VA(), ...H264, '-c:a', 'aac', '-f', 'mp4'], 'ok'],
  ['h264.mkv', [...VA(), ...H264, '-c:a', 'libvorbis'], 'ok'],
  ['vp9.webm', [...VA(), '-c:v', 'libvpx-vp9', '-b:v', '1M', '-deadline', 'realtime', '-cpu-used', '8', '-c:a', 'libopus'], 'ok'],
  ['mpeg4.avi', [...VA(), '-c:v', 'mpeg4', '-q:v', '4', '-c:a', 'mp2'], 'ok'],
  ['wmv2.wmv', [...VA(), '-c:v', 'wmv2', '-b:v', '2M', '-c:a', 'wmav2'], 'ok'],
  ['entrelacado.mts', [...VA(1920, 1080, 50), '-vf', 'tinterlace=mode=interleave_top,setfield=tff', ...H264, '-x264-params', 'interlaced=1:tff=1', '-c:a', 'ac3', '-f', 'mpegts'], 'ok', 'câmera 1080i'],
  ['h264.m2ts', [...VA(), ...H264, '-c:a', 'ac3', '-f', 'mpegts'], 'ok'],
  ['mpeg2.mpg', [...VA(), '-c:v', 'mpeg2video', '-q:v', '4', '-c:a', 'mp2', '-f', 'mpeg'], 'ok'],
  ['flv1.flv', [...VA(), '-c:v', 'flv', '-q:v', '4', '-c:a', 'aac'], 'ok'],
  ['h263.3gp', [...VA(352, 288), '-c:v', 'h263', '-q:v', '4', '-c:a', 'aac', '-ar', '16000'], 'ok'],
  ['theora.ogv', [...VA(), '-c:v', 'libtheora', '-q:v', '6', '-c:a', 'libvorbis'], 'ok'],
  ['animado.gif', [...V(320, 180, 10), '-vf', 'split[a][b];[a]palettegen[p];[b][p]paletteuse'], 'ok'],
  // codecs
  ['hevc8.mp4', [...VA(), '-c:v', 'libx265', '-preset', 'fast', '-x265-params', 'log-level=error', '-tag:v', 'hvc1', '-pix_fmt', 'yuv420p', '-c:a', 'aac'], 'ok'],
  ['hevc10.mp4', [...VA(), '-c:v', 'libx265', '-preset', 'fast', '-x265-params', 'log-level=error', '-tag:v', 'hvc1', '-pix_fmt', 'yuv420p10le', '-c:a', 'aac'], 'ok'],
  ['vp8.webm', [...VA(), '-c:v', 'libvpx', '-b:v', '1M', '-deadline', 'realtime', '-cpu-used', '8', '-c:a', 'libvorbis'], 'ok'],
  ['av1.mp4', [...VA(), '-c:v', 'libsvtav1', '-preset', '10', '-pix_fmt', 'yuv420p', '-c:a', 'aac'], 'ok'],
  ['prores422.mov', [...VA(), '-c:v', 'prores_ks', '-profile:v', '2', '-pix_fmt', 'yuv422p10le', '-c:a', 'pcm_s16le'], 'ok'],
  ['dnxhr.mov', [...VA(), '-c:v', 'dnxhd', '-profile:v', 'dnxhr_hq', '-pix_fmt', 'yuv422p', '-c:a', 'pcm_s16le'], 'ok'],
  ['dnxhd.mxf', [...VA(1920, 1080, 25), '-c:v', 'dnxhd', '-b:v', '120M', '-pix_fmt', 'yuv422p', '-c:a', 'pcm_s16le'], 'ok'],
  ['hap.mov', [...V(), '-c:v', 'hap'], 'ok'],
  ['dxv.mov', [...V(), '-c:v', 'dxv'], 'ok'],
  ['mjpeg.avi', [...VA(), '-c:v', 'mjpeg', '-q:v', '3', '-pix_fmt', 'yuvj420p', '-c:a', 'pcm_s16le'], 'ok'],
  // casos difíceis
  ['vfr-celular.mp4', [...VA(), '-vf', "select='lt(mod(n\\,10)\\,6)+lt(n\\,15)'", '-fps_mode', 'vfr', ...H264, '-c:a', 'aac'], 'ok', 'quadros/s variável'],
  ['hdr-pq.mp4', [...VA(), ...HDR('smpte2084'), '-c:a', 'aac'], 'ok', 'iPhone HDR (PQ)'],
  ['hdr-hlg.mp4', [...VA(), ...HDR('arib-std-b67'), '-c:a', 'aac'], 'ok', 'HDR HLG'],
  ['sdr-ref.mp4', [...VA(), ...H264, '-c:a', 'aac'], 'ok', 'referência de cor para os HDR'],
  ['impar-444.mp4', [...VA(641, 361), '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv444p', '-c:a', 'aac'], 'ok', 'tamanho ímpar, 4:4:4'],
  ['gigante-5000.mp4', [...V(5000, 2814, 10, 2), '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p'], 'ok', 'maior que 4096 px'],
  ['anamorfico.mp4', [...VA(1440, 1080, 25), '-vf', 'setsar=4/3', ...H264, '-c:a', 'aac'], 'ok', 'pixel não quadrado (HDV)'],
  ['sem-som.mp4', [...V(), ...H264], 'ok'],
  ['so-som.m4a', [...A(), '-c:a', 'aac'], 'erro', 'só som'],
  // transparentes (17-03)
  ['alfa-prores4444.mov', [...V(), ...ALFA_VF(), '-c:v', 'prores_ks', '-profile:v', '4', '-pix_fmt', 'yuva444p10le', '-alpha_bits', '16'], 'ok', 'transparente: ProRes 4444'],
  ['alfa-hap.mov', [...V(), ...ALFA_VF(), '-c:v', 'hap', '-format', 'hap_alpha'], 'ok', 'transparente: HAP Alpha'],
  ['alfa-vp9.webm', [...V(), ...ALFA_VF(), '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '2M', '-auto-alt-ref', '0', '-deadline', 'realtime', '-cpu-used', '8'], 'ok', 'transparente: WebM VP9'],
  ['alfa-png.mov', [...V(), ...ALFA_VF(), '-c:v', 'png', '-pix_fmt', 'rgba'], 'ok', 'transparente: MOV PNG'],
  ['alfa-qtrle.mov', [...V(), ...ALFA_VF(), '-c:v', 'qtrle', '-pix_fmt', 'argb'], 'ok', 'transparente: MOV Animation'],
  ['alfa.gif', [...V(320, 180, 10), ...ALFA_VF(",split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse=alpha_threshold=128")], 'ok', 'transparente: GIF'],
  ['opaco-4444.mov', [...V(), '-vf', 'format=yuva444p10le', '-c:v', 'prores_ks', '-profile:v', '4', '-pix_fmt', 'yuva444p10le'], 'ok', 'ProRes 4444 com alfa todo opaco (não é transparente)'],
];
// girado: grava normal e remonta com a rotação no metadado (como o celular faz)
const DEPOIS = [
  ['girado-90.mp4', 'h264.mp4', ['-display_rotation', '90'], 'ok', 'celular em pé (metadado de rotação)'],
];
export const TODAS = [...AMOSTRAS.map(([f, , e, n]) => ({ f, espera: e, nota: n || '' })), ...DEPOIS.map(([f, , , e, n]) => ({ f, espera: e, nota: n })), { f: 'cortado.mp4', espera: 'erro', nota: 'download cortado pela metade' }];

if (PRINCIPAL) {
  let falhas = 0;
  for (const [f, args] of AMOSTRAS) {
    const out = path.join(PASTA, f);
    if (fs.existsSync(out) && fs.statSync(out).size > 0) { console.log('já existe  ' + f); continue; }
    try { execFileSync(FF, ['-y', '-loglevel', 'error', ...args, out], { stdio: ['ignore', 'ignore', 'pipe'] }); console.log('gerada     ' + f); }
    catch (e) { falhas++; console.log('FALHOU     ' + f + ': ' + String(e.stderr || e.message).trim().split('\n').slice(-2).join(' ')); }
  }
  for (const [f, de, pre] of DEPOIS) {
    try { execFileSync(FF, ['-y', '-loglevel', 'error', ...pre, '-i', path.join(PASTA, de), '-c', 'copy', path.join(PASTA, f)], { stdio: ['ignore', 'ignore', 'pipe'] }); console.log('gerada     ' + f); }
    catch (e) { falhas++; console.log('FALHOU     ' + f + ': ' + String(e.stderr || e.message).trim().split('\n').slice(-2).join(' ')); }
  }
  // cortado: um mp4 com o índice (moov) no fim, truncado na metade, como um download que caiu
  try {
    const cheio = path.join(PASTA, '_cheio.mp4');
    execFileSync(FF, ['-y', '-loglevel', 'error', ...VA(), ...H264, '-c:a', 'aac', cheio]);
    const b = fs.readFileSync(cheio); fs.writeFileSync(path.join(PASTA, 'cortado.mp4'), b.subarray(0, Math.floor(b.length / 2))); fs.rmSync(cheio);
    console.log('gerada     cortado.mp4');
  } catch (e) { falhas++; console.log('FALHOU     cortado.mp4: ' + e.message); }
  console.log(`\n${TODAS.length} amostras em ${PASTA}${falhas ? ` — ${falhas} falharam` : ''}`);
  process.exit(falhas ? 1 : 0);
}
