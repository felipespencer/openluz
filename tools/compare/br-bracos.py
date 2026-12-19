# 12-41: vídeo com braços. Máscaras RVM (960x544 e 640x384) e PP-MattingV2 cru (DirectML) em saida/br41. Mede área, acordo, piscar de borda
# e gera: lado-a-lado (câmera | RVM | PP-MattingV2 cru) e uma folha com os quadros em que os dois mais discordam.
import os, subprocess, numpy as np, cv2
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'saida', 'br41'); FF = os.path.join(D, '..', '..', '..', 'ffmpeg', 'ffmpeg.exe')
W, H = 384, 216
ld = lambda n: np.fromfile(os.path.join(D, n + '.bin'), np.uint8).reshape(-1, H, W)
R, Rb, P = ld('br.rvm'), ld('brb.rvm'), ld('br.ppm'); N = len(R)
raw = subprocess.run([FF, '-v', 'error', '-i', os.path.join(D, 'bracos.mp4'), '-vf', f'scale={W}:{H}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
cam = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)[:N]
b = lambda a: a > 127
def pisca(a):
    x = b(a); p = np.zeros_like(x); p[1:-1] = (x[1:-1] != x[:-2]) & (x[2:] == x[:-2]); return p.mean() * 30 * 100 * 100 / max(1, x.mean() * 100)
for nome, a in (('RVM 960x544', R), ('RVM 640x384', Rb), ('PP-MattingV2 cru', P)):
    print(f'{nome:18s} area media {b(a).mean()*100:5.2f}%  meio-tom {((a>10)&(a<245)).mean()*100:4.1f}%  quadros sem pessoa {int((b(a).mean((1,2))<0.01).sum())}')
iou = np.array([(b(R[i]) & b(P[i])).sum() / max(1, (b(R[i]) | b(P[i])).sum()) for i in range(N)])
so_r = np.array([(b(R[i]) & ~b(P[i])).sum() for i in range(N)]); so_p = np.array([(b(P[i]) & ~b(R[i])).sum() for i in range(N)])
print('IoU RVM x PPM: media', iou.mean().round(3), 'pior', iou.min().round(3), '| px so RVM/quadro', int(so_r.mean()), '| px so PPM/quadro', int(so_p.mean()))
# fundo vs. pessoa: quadros em que a máscara do RVM tem pedaços longe do corpo (componentes pequenos)
def comp(a):
    n, l, st, _ = cv2.connectedComponentsWithStats(b(a).astype(np.uint8)); return n - 1, (np.sort(st[1:, 4])[::-1][1:].sum() if n > 2 else 0)
print('componentes extras (px fora do maior) por quadro: RVM', np.mean([comp(R[i])[1] for i in range(N)]).round(0), ' PPM', np.mean([comp(P[i])[1] for i in range(N)]).round(0))
verde = np.array([0, 255, 0], np.float32)
def c(f, a):
    al = a.astype(np.float32)[..., None] / 255; return (f * al + verde * (1 - al)).astype(np.uint8)
def rot(im, t): im = im.copy(); cv2.putText(im, t, (6, 18), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 1, cv2.LINE_AA); return im
fr = lambda i: np.hstack([rot(cam[i], 'camera'), rot(c(cam[i].astype(np.float32), R[i]), 'RVM'), rot(c(cam[i].astype(np.float32), P[i]), 'PP-MattingV2 cru')])
out = os.path.join(D, 'bracos-lado-a-lado.mp4')
p = subprocess.Popen([FF, '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W*3}x{H}', '-r', '30', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', out], stdin=subprocess.PIPE)
for i in range(N): p.stdin.write(fr(i).tobytes())
p.stdin.close(); p.wait()
pior = np.argsort(iou)[:6]; cv2.imwrite(os.path.join(D, 'bracos-folha.png'), cv2.cvtColor(np.vstack([fr(i) for i in sorted(pior)]), cv2.COLOR_RGB2BGR))
print('quadros de maior discordancia:', sorted(int(i) for i in pior)); print(out)
