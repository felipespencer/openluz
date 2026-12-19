# 12-40: roda o RVM (Robust Video Matting, mobilenetv3 fp32, onnx) no camera.mp4 do 12-39, em CPU, quadro a quadro com o estado recorrente.
# Grava saida/br40/RVM.openluz.npy (+ .json) no formato do br-camera.py (384x216, uint8) e copia as medidas do OpenLuz do br39 para comparar.
import os, sys, json, time, shutil, subprocess
import numpy as np, onnxruntime as ort
HERE = os.path.dirname(os.path.abspath(__file__)); S = os.path.join(HERE, 'saida'); D = os.path.join(S, 'br40'); B = os.path.join(S, 'br39')
FF = os.path.join(HERE, '..', 'ffmpeg', 'ffmpeg.exe'); RATIO = float(sys.argv[1]) if len(sys.argv) > 1 else 0.25
for f in ('camera.mp4', 'cadeira.json', 'Low.openluz.npy', 'Low.openluz.json', 'Medium.openluz.npy', 'Medium.openluz.json', 'High.openluz.npy', 'High.openluz.json'):
    if not os.path.exists(os.path.join(D, f)): shutil.copy(os.path.join(B, f), os.path.join(D, f))
s = ort.InferenceSession(os.path.join(D, 'modelo', 'rvm.onnx'), providers=['CPUExecutionProvider'])
W, H = 1280, 720
p = subprocess.Popen([FF, '-v', 'error', '-i', os.path.join(D, 'camera.mp4'), '-vf', f'scale={W}:{H}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
z = np.zeros((1, 1, 1, 1), np.float32); r = [z, z, z, z]; ds = np.array([RATIO], np.float32)
out = []; ms = []; n = 0
import cv2
while True:
    raw = p.stdout.read(W * H * 3)
    if len(raw) < W * H * 3: break
    x = (np.frombuffer(raw, np.uint8).reshape(H, W, 3).astype(np.float32) / 255).transpose(2, 0, 1)[None]
    t = time.perf_counter()
    fgr, pha, *r = s.run(None, {'src': x, 'r1i': r[0], 'r2i': r[1], 'r3i': r[2], 'r4i': r[3], 'downsample_ratio': ds})
    ms.append((time.perf_counter() - t) * 1000)
    out.append(cv2.resize((np.clip(pha[0, 0], 0, 1) * 255).astype(np.uint8), (384, 216), interpolation=cv2.INTER_AREA)); n += 1
    if n % 60 == 0: print(n, f'{np.mean(ms[-60:]):.0f} ms/quadro', flush=True)
a = np.stack(out); np.save(os.path.join(D, 'RVM.openluz.npy'), a)
json.dump({'ts': n, 'quadro': list(range(n)), 'ms_medio': float(np.mean(ms)), 'ms_p95': float(np.percentile(ms, 95)), 'ratio': RATIO}, open(os.path.join(D, 'RVM.openluz.json'), 'w'))
print('ok', a.shape, f'{np.mean(ms):.0f} ms medio')
