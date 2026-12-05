# Bloom do CRT com o desfoque fixo pela lei medida (sx = 1,16 px × (A−25)/75 × W/50; sy = 1,41 px × (A−25)/75 × H/50, na escala padrão)
# e ganho g e peso w da máscara ajustados pela medida "de longe" (caixa de 13 px), com a por pixel ao lado.
# Uso: py tools/compare/sondas/crt_bloom_fit3.py
import json, os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, uniform_filter
from scipy.optimize import minimize
AQUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF = os.path.join(AQUI, 'saida', 'ref', 'CRT-cheia')
Y0, Y1, X0, X1 = 200, 900, 300, 1600
def le(p): return np.asarray(Image.open(p).convert('RGB')).astype(np.float32)[Y0 - 60:Y1 + 60, X0 - 60:X1 + 60] / 255
def miolo(a): return a[60:-60, 60:-60]
def longe(a): return np.stack([uniform_filter(a[..., k], 13) for k in range(3)], -1)
M = le(os.path.join(REF, 'Bloom_Amount_0.png'))
def gauss(a, sx, sy): return np.stack([gaussian_filter(a[..., k], (sy + 1e-3, sx + 1e-3)) for k in range(3)], -1)
casos = json.load(open(os.path.join(REF, 'casos.json'), encoding='utf-8'))['casos']
for c in casos:
    v = c.get('valores', {})
    if not c.get('arquivo') or any(k not in ('Bloom Amount', 'Bloom Width', 'Bloom Height') for k in v): continue
    A, W, H = v.get('Bloom Amount', 100), v.get('Bloom Width', 50), v.get('Bloom Height', 50)
    f = max(A - 25, 0) / 75; sx, sy = 1.16 * f * W / 50, 1.41 * f * H / 50
    R = miolo(le(os.path.join(REF, c['arquivo']))); RL = longe(R)
    G = gauss(M, sx, sy)
    def out(p): return np.clip(miolo(p[1] * M + p[0] * G), 0, 1)
    e = lambda p: float(np.abs(longe(out(p)) - RL).mean() * 255)
    r = minimize(e, [2.0, 0.5], method='Nelder-Mead', options={'maxiter': 400, 'xatol': 0.002, 'fatol': 0.002})
    pp = float(np.abs(out(r.x) - R).mean() * 255)
    print(f"{c['arquivo']:24s} A {A:5.0f} W {W:5.0f} H {H:5.0f}  sx {sx:5.2f} sy {sy:5.2f}  g {r.x[0]:6.3f} w {r.x[1]:6.3f}  longe {r.fun:5.2f}  pixel {pp:5.2f}", flush=True)
