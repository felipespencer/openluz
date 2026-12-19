# Vídeo lado a lado: câmera | RVM sobre verde | OpenLuz Média sobre verde (máscaras do 12-39/12-40). Só arquivo, sem janela.
import os, subprocess, numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(HERE, 'saida', 'br40'); FF = os.path.join(HERE, '..', 'ffmpeg', 'ffmpeg.exe')
OUT = os.path.join(D, 'lado-a-lado-rvm.mp4'); W, H = 640, 360
rvm = np.load(os.path.join(D, 'RVM.openluz.npy')); med = np.load(os.path.join(D, 'Medium.openluz.npy'))
src = subprocess.Popen([FF, '-v', 'error', '-i', os.path.join(D, 'camera.mp4'), '-vf', f'scale={W}:{H}', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], stdout=subprocess.PIPE)
dst = subprocess.Popen([FF, '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W*3}x{H}', '-r', '30', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', OUT], stdin=subprocess.PIPE)
verde = np.array([0, 255, 0], np.float32)
def comp(f, a):
    al = cv2.resize(a, (W, H), interpolation=cv2.INTER_LINEAR).astype(np.float32)[..., None] / 255
    return (f * al + verde * (1 - al)).astype(np.uint8)
def rot(im, t):
    cv2.putText(im, t, (10, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2, cv2.LINE_AA); return im
i = 0
while True:
    raw = src.stdout.read(W * H * 3)
    if len(raw) < W * H * 3 or i >= len(rvm): break
    f = np.frombuffer(raw, np.uint8).reshape(H, W, 3).astype(np.float32)
    dst.stdin.write(np.hstack([rot(f.astype(np.uint8).copy(), 'camera'), rot(comp(f, rvm[i]), 'RVM'), rot(comp(f, med[i]), 'OpenLuz Media')]).tobytes()); i += 1
dst.stdin.close(); dst.wait(); print(i, 'quadros', os.path.getsize(OUT) // 1024, 'KB')
