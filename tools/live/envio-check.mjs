// 15-02: confere o envio da live sem abrir o programa. Um "YouTube de mentira" (o próprio ffmpeg escutando RTMP em
// 127.0.0.1) recebe o que o live-main.js manda; a entrada imita o gravador da página (Matroska, H.264 + Opus).
// Uso: node tools/live/envio-check.mjs
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import os from 'node:os';
const require = createRequire(import.meta.url);
const PROJ = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', '..');
const FF = path.join(PROJ, 'tools/ffmpeg/ffmpeg.exe');
// o ffprobe não vai no instalador: o do sistema (PATH) basta para a bateria
const FP = process.env.FFPROBE || 'ffprobe';
const { argsFfmpeg, mascara, destino } = require(path.join(PROJ, 'live-main.js'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'live-check-'));
let falhas = 0; const check = (n, ok, x = '') => { if (!ok) falhas++; console.log((ok ? 'OK    ' : 'FALHA ') + n + (x ? '  — ' + x : '')); };
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const probe = (f) => JSON.parse(execFileSync(FP, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', f]).toString());

async function rodada({ nome, audio, venc = 'copy', segs = 6, fps = 30, porta }) {
  const out = path.join(TMP, nome + '.flv');
  const srv = spawn(FF, ['-hide_banner', '-loglevel', 'error', '-listen', '1', '-i', `rtmp://127.0.0.1:${porta}/live/chave-secreta`, '-c', 'copy', '-y', out], { stdio: 'ignore' });
  await wait(800);
  // "página": vídeo de teste em H.264 (quadro-chave a cada 2 s, como o gravador vai pedir) + Opus, em Matroska, em tempo real
  const fonte = ['-hide_banner', '-loglevel', 'error', '-re', '-f', 'lavfi', '-i', `testsrc2=size=1280x720:rate=${fps}`];
  if (audio) fonte.push('-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000');
  fonte.push('-t', String(segs), '-c:v', 'libx264', '-preset', 'ultrafast', '-g', String(fps * 2), '-pix_fmt', 'yuv420p');
  if (audio) fonte.push('-c:a', 'libopus', '-b:a', '128k');
  fonte.push('-f', 'matroska', 'pipe:1');
  const pg = spawn(FF, fonte, { stdio: ['ignore', 'pipe', 'ignore'] });
  const args = argsFfmpeg({ alvo: destino(`rtmp://127.0.0.1:${porta}/live`, 'chave-secreta'), fps, audio, venc, vbps: 4 });
  const env = spawn(FF, args, { stdio: ['pipe', 'pipe', 'pipe'] });
  let prog = '', err = ''; env.stdout.on('data', d => prog += d); env.stderr.on('data', d => err += d);
  pg.stdout.pipe(env.stdin);
  const fim = await new Promise(r => env.on('close', r));
  await new Promise(r => { srv.on('close', r); setTimeout(() => { try { srv.kill(); } catch { } r(); }, 5000); });
  check(`${nome}: envio terminou limpo`, fim === 0, err.trim().slice(-200));
  check(`${nome}: progresso lido (progress=end)`, /progress=end/.test(prog));
  if (!fs.existsSync(out)) { check(`${nome}: servidor gravou`, false); return; }
  const p = probe(out), v = p.streams.find(s => s.codec_type === 'video'), a = p.streams.find(s => s.codec_type === 'audio');
  const dur = +p.format.duration;
  check(`${nome}: chegou H.264 1280×720`, v && v.codec_name === 'h264' && v.width === 1280 && v.height === 720, v && `${v.codec_name} ${v.width}×${v.height}`);
  check(`${nome}: chegou AAC 48 kHz estéreo`, a && a.codec_name === 'aac' && +a.sample_rate === 48000 && a.channels === 2, a && `${a.codec_name} ${a.sample_rate} ${a.channels}`);
  check(`${nome}: duração ≈ ${segs} s`, Math.abs(dur - segs) < 1, dur.toFixed(2) + ' s');
  const r = v && v.avg_frame_rate.split('/').map(Number); const q = r ? r[0] / r[1] : 0;
  check(`${nome}: ${fps} qps`, Math.abs(q - fps) < 0.6, q.toFixed(2));
  // quadros-chave a cada ≤ 2 s (o YouTube pede ≤ 4)
  const kf = execFileSync(FP, ['-v', 'error', '-select_streams', 'v', '-skip_frame', 'nokey', '-show_entries', 'frame=pts_time', '-of', 'csv=p=0', out]).toString().trim().split('\n').map(Number).filter(n => !isNaN(n));
  const passo = Math.max(...kf.slice(1).map((t, i) => t - kf[i]));
  check(`${nome}: quadro-chave a cada ≤ 2,1 s`, kf.length >= 2 && passo <= 2.1, kf.length + ' chaves, maior passo ' + passo.toFixed(2) + ' s');
}

check('chave escondida no registro', mascara('rtmp://a/live/abc123', 'abc123') === 'rtmp://a/live/••••');
check('endereço montado sem barra dupla', destino('rtmp://a/live2/', '/k') === 'rtmp://a/live2/k');
await rodada({ nome: 'com som (vídeo copiado)', audio: true, porta: 19350 });
await rodada({ nome: 'sem som (silêncio no lugar)', audio: false, porta: 19351 });
await rodada({ nome: 'recodificado na placa (h264_nvenc)', audio: true, venc: 'h264_nvenc', porta: 19352 });
fs.rmSync(TMP, { recursive: true, force: true });
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK'); process.exit(falhas ? 1 : 0);
