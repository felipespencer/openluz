// 12-34: clipes de prova do stress test de vídeo e áudio, pelo ffmpeg embarcado. Saem em tools/estresse/clipes/ (fora do git).
// Cada quadro leva o seu número em binário numa faixa no topo: 12 blocos (fileira 1 = bit, fileira 2 = bit invertido, para a
// leitura se conferir sozinha). "sinc": a cada segundo cheio a tela pisca branca num quadro e sai um clique de 5 ms no mesmo instante.
// "tom": senoide de 440 Hz contínua, para achar buraco e estalo. Uso: node tools/estresse/gera-clipes.mjs [nome ...]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
const AQUI = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const FF = path.join(AQUI, '..', 'ffmpeg', 'ffmpeg.exe'), OUT = path.join(AQUI, 'clipes'); fs.mkdirSync(OUT, { recursive: true });
const BITS = 12;
const faixa = (W, H) => { const bw = W / BITS, bh = Math.round(H / 18), f = [`drawbox=x=0:y=0:w=${W}:h=${2 * bh}:color=black:t=fill`];
  for (let k = 0; k < BITS; k++) { const x = Math.round((BITS - 1 - k) * bw), w = Math.round(bw);
    f.push(`drawbox=x=${x}:y=0:w=${w}:h=${bh}:color=white:t=fill:enable='eq(mod(floor(n/${2 ** k}),2),1)'`);
    f.push(`drawbox=x=${x}:y=${bh}:w=${w}:h=${bh}:color=white:t=fill:enable='eq(mod(floor(n/${2 ** k}),2),0)'`); }
  return f.join(','); };
// pesado: ruído que muda a cada quadro por baixo do número, para o arquivo ter a taxa de bits de câmera (o decodificador sua de verdade)
const video = (W, H, fps, d, flash, pesado) => [`color=c=0x405060:s=${W}x${H}:r=${fps}:d=${d}`, ...(pesado ? ['format=yuv420p', 'noise=alls=60:allf=t+u'] : []),
  `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='%{n}':fontsize=${Math.round(H / 5)}:fontcolor=white:x=(w-tw)/2:y=(h-th)/2`,
  ...(flash ? [`drawbox=x=0:y=0:w=${W}:h=${H}:color=white:t=fill:enable='eq(mod(n,${fps}),0)'`] : []), faixa(W, H)].join(',');
// [nome, largura, altura, qps, segundos, áudio (null|'sinc'|'tom'|'tom-mp3'), codificação]
const X264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-crf', '18'];
const CLIPES = [
  ['h264-1080p30', 1920, 1080, 30, 20, null, X264],
  ['h264-1080p60', 1920, 1080, 60, 20, null, X264],
  ['h264-4k30', 3840, 2160, 30, 20, null, X264],
  ['h264-gop1s-1080p30', 1920, 1080, 30, 20, null, [...X264, '-g', '30']],
  ['hevc-4k30', 3840, 2160, 30, 20, null, ['-c:v', 'hevc_nvenc', '-preset', 'p4', '-pix_fmt', 'yuv420p', '-b:v', '40M', '-tag:v', 'hvc1']],
  ['hevc-4k60', 3840, 2160, 60, 20, null, ['-c:v', 'hevc_nvenc', '-preset', 'p4', '-pix_fmt', 'yuv420p', '-b:v', '60M', '-tag:v', 'hvc1']],
  ['vp9-1080p30.webm', 1920, 1080, 30, 20, null, ['-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8', '-b:v', '8M', '-pix_fmt', 'yuv420p']],
  ['prores-1080p30.mov', 1920, 1080, 30, 10, null, ['-c:v', 'prores_ks', '-profile:v', '2']],
  ['intra-1080p30.proj', 1920, 1080, 30, 20, null, [...X264, '-g', '1']],
  ['h264-1366x768', 1366, 768, 30, 20, null, X264],
  ['h264-retrato-1080x1920', 1080, 1920, 30, 20, null, X264],
  ['sinc-h264-1080p30', 1920, 1080, 30, 60, 'sinc', X264],
  ['sinc-hevc-4k30', 3840, 2160, 30, 60, 'sinc', ['-c:v', 'hevc_nvenc', '-preset', 'p4', '-pix_fmt', 'yuv420p', '-b:v', '40M', '-tag:v', 'hvc1']],
  ['sinc-intra-1080p30.proj', 1920, 1080, 30, 60, 'sinc', [...X264, '-g', '1']],
  ['tom-h264-1080p30', 1920, 1080, 30, 20, 'tom', X264],
  ['tom-mp3-h264-1080p30', 1920, 1080, 30, 20, 'tom-mp3', X264],
  // pesados (taxa de bits de câmera; o nome começa com "pesado-")
  ['pesado-h264-1080p30', 1920, 1080, 30, 20, null, [...X264, '-maxrate', '50M', '-bufsize', '100M']],
  ['pesado-h264-1080p60', 1920, 1080, 60, 20, null, [...X264, '-maxrate', '80M', '-bufsize', '160M']],
  ['pesado-h264-4k30', 3840, 2160, 30, 20, null, ['-c:v', 'h264_nvenc', '-preset', 'p4', '-pix_fmt', 'yuv420p', '-b:v', '120M', '-maxrate', '150M', '-bufsize', '300M']],
  ['pesado-hevc-4k30', 3840, 2160, 30, 20, null, ['-c:v', 'hevc_nvenc', '-preset', 'p4', '-pix_fmt', 'yuv420p', '-b:v', '100M', '-tag:v', 'hvc1']],
  ['pesado-hevc-4k60', 3840, 2160, 60, 20, null, ['-c:v', 'hevc_nvenc', '-preset', 'p4', '-pix_fmt', 'yuv420p', '-b:v', '150M', '-tag:v', 'hvc1']],
  ['pesado-intra-1080p30.proj', 1920, 1080, 30, 20, null, [...X264, '-g', '1']],
];
const quer = process.argv.slice(2);
for (const [nome, W, H, fps, d, au, cod] of CLIPES) {
  if (quer.length && !quer.some(q => nome.includes(q))) continue;
  const ext = /\.(webm|mov)$/.test(nome) ? '' : '.mp4', arq = path.join(OUT, nome + ext);
  if (fs.existsSync(arq)) { console.log('já existe', path.basename(arq)); continue; }
  const a = ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', video(W, H, fps, d, au === 'sinc', nome.startsWith('pesado-'))];
  if (au === 'sinc') a.push('-f', 'lavfi', '-i', `aevalsrc='if(lt(mod(t\\,1)\\,0.005)\\,0.8*sin(2*PI*2000*t)\\,0)':s=48000:d=${d}`);
  if (au && au.startsWith('tom')) a.push('-f', 'lavfi', '-i', `sine=f=440:sample_rate=48000:d=${d}`);
  a.push(...cod, '-r', String(fps));
  if (au) a.push(...(au === 'tom-mp3' ? ['-c:a', 'libmp3lame', '-b:a', '192k'] : ['-c:a', 'aac', '-b:a', '192k']), '-shortest');
  a.push('-movflags', '+faststart', arq);
  if (ext === '') a.splice(a.indexOf('-movflags'), 2);
  const t0 = Date.now(); execFileSync(FF, a, { stdio: 'inherit' });
  console.log(`${path.basename(arq)}  ${W}×${H} ${fps} qps ${d} s ${au || 'sem som'}  ${(fs.statSync(arq).size / 1e6).toFixed(1)} MB  ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
