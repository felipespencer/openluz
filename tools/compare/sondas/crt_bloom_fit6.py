# Bloom na forma do shader com o peso da máscara livre: saída = limite(w · M + g · gauss(M × cor; sx, sy)), M = foto do Resolume sem bloom.
# Ajusta g, sx, sy, w caso a caso pela soma "por pixel + de longe". Uso: py tools/compare/sondas/crt_bloom_fit6.py
import json, os
import numpy as np
from PIL import Image
from scipy.optimize import minimize
from scipy.ndimage import gaussian_filter, uniform_filter
AQUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF = os.path.join(AQUI, 'saida', 'ref', 'CRT-cheia')
CX = (300, 760, 500, 1400); P = 60
def corta(a): return a[CX[0] - P:CX[1] + P, CX[2] - P:CX[3] + P]
def le(f): return corta(np.asarray(Image.open(os.path.join(REF, f)).convert('RGB')).astype(np.float32) / 255)
M = le('Bloom_Amount_0.png'); S = corta(np.asarray(Image.open(os.path.join(AQUI, 'clips', 'carta.png')).convert('RGB')).astype(np.float32) / 255)
F = M * S; Mi = M[P:-P, P:-P]
def fl(a): return np.stack([uniform_filter(a[..., k], 13) for k in range(3)], -1)
casos = json.load(open(os.path.join(REF, 'casos.json'), encoding='utf-8'))['casos']
res = {}
for c in casos:
    v = c.get('valores', {}); arq = c.get('arquivo')
    if not arq or any(k not in ('Bloom Amount', 'Bloom Width', 'Bloom Height') for k in v) or v.get('Bloom Amount', 100) <= 25 or arq.startswith('x_'): continue
    R = le(arq)[P:-P, P:-P]; RL = fl(R)
    def out(p):
        g, sx, sy, w = p
        B = np.stack([gaussian_filter(F[..., k], (max(abs(sy), 0.05), max(abs(sx), 0.05))) for k in range(3)], -1)[P:-P, P:-P]
        return np.clip(w * Mi + g * B, 0, 1)
    def e(p):
        o = out(p); return float(np.abs(o - R).mean() * 255 + np.abs(fl(o) - RL).mean() * 255)
    r = minimize(e, [3.5, 1.5, 1.5, 0.3], method='Nelder-Mead', options={'maxiter': 400, 'xatol': 0.01, 'fatol': 0.01})
    o = out(r.x); px = float(np.abs(o - R).mean() * 255); lg = float(np.abs(fl(o) - RL).mean() * 255)
    res[arq] = dict(v=v, g=float(r.x[0]), sx=float(abs(r.x[1])), sy=float(abs(r.x[2])), w=float(r.x[3]), pixel=px, longe=lg)
    print(f"{arq:24s} {json.dumps(v):34s} g {r.x[0]:6.3f} sx {abs(r.x[1]):5.2f} sy {abs(r.x[2]):5.2f} w {r.x[3]:6.3f}  pixel {px:5.2f} longe {lg:5.2f}", flush=True)
json.dump(res, open(os.path.join(AQUI, 'saida', 'crt_bloom_fit6.json'), 'w'), indent=1)
