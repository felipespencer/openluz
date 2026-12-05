// 12-34: o corte de trecho do yt-dlp (--download-sections) em WebM deixa o vídeo começando segundos depois do som (o corte
// copia a partir do quadro-chave anterior e marca o começo do vídeo lá na frente: Charge 4K começava em 9,2 s, sem imagem antes).
// Aqui cada arquivo baixado cujo vídeo não começa em 0 é recortado sem recodificar a partir do primeiro quadro do vídeo, som e
// imagem juntos, e a versão Lízu antiga (feita do arquivo torto) é apagada para ser refeita.
// Uso: node tools/estresse/acerta-inicio.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
const AQUI = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const REAIS = path.join(AQUI, 'clipes', 'reais'), FF = path.resolve(AQUI, '..', 'ffmpeg', 'ffmpeg.exe');
const inicioVideo = (p) => { let t = ''; try { t = execFileSync(FF, ['-hide_banner', '-v', 'error', '-i', p, '-map', '0:v:0', '-frames:v', '1', '-f', 'framemd5', '-'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (e) { t = String(e.stdout || ''); }
  const tb = t.match(/#tb 0: (\d+)\/(\d+)/), l = t.split('\n').find(x => /^0,/.test(x)); if (!tb || !l) return null; return +l.split(',')[1] * +tb[1] / +tb[2]; };
for (const n of fs.readdirSync(REAIS).filter(n => /\.(mp4|webm)$/i.test(n) && !/\.proj\.mp4$/i.test(n))) {
  const p = path.join(REAIS, n), t0 = inicioVideo(p);
  if (t0 == null) { console.log(`${n}: ilegível`); continue; }
  if (t0 < 0.05) { console.log(`${n}: ok (vídeo começa em ${t0.toFixed(3)} s)`); continue; }
  const tmp = p.replace(/(\.\w+)$/, '.acerto$1');
  execFileSync(FF, ['-hide_banner', '-v', 'error', '-y', '-ss', t0.toFixed(3), '-i', p, '-map', '0', '-c', 'copy', '-avoid_negative_ts', 'make_zero', tmp], { stdio: 'inherit' });
  const t1 = inicioVideo(tmp); fs.renameSync(tmp, p);
  const lizu = p.replace(/\.(mp4|webm)$/i, '.proj.mp4'); if (fs.existsSync(lizu)) fs.unlinkSync(lizu);
  console.log(`${n}: vídeo começava em ${t0.toFixed(3)} s; recortado, agora começa em ${t1?.toFixed(3)} s${fs.existsSync(lizu) ? '' : ' (Lízu antigo apagado)'}`);
}
