# Bloom na forma do OpenLuz (máscara + g · gauss(máscara × cor da fonte; sx, sy)), ajustado caso a caso pela medida "de longe"
# (caixa de 13 px) contra o Resolume; M = foto do Resolume sem bloom, cor = carta. Uso: py tools/compare/sondas/crt_bloom_fit5.py
import json, os
import numpy as np
from PIL import Image
from scipy.optimize import minimize
from scipy.ndimage import gaussian_filter, uniform_filter
AQUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF = os.path.join(AQUI, 'saida', 'ref', 'CRT-cheia')
CX = (200, 880, 300, 1620); P = 60
def corta(a): return a[CX[0] - P:CX[1] + P, CX[2] - P:CX[3] + P]
def le(f): return corta(np.asarray(Image.open(os.path.join(REF, f)).convert('RGB')).astype(np.float32) / 255)
M = le('Bloom_Amount_0.png'); S = corta(np.asarray(Image.open(os.path.join(AQUI, 'clips', 'carta.png')).convert('RGB')).astype(np.float32) / 255)
F = M * S
def fl(a): return np.stack([uniform_filter(a[..., k], 13) for k in range(3)], -1)
casos = json.load(open(os.path.join(REF, 'casos.json'), encoding='utf-8'))['casos']
res = {}
for c in casos:
    v = c.get('valores', {}); arq = c.get('arquivo')
    if not arq or any(k not in ('Bloom Amount', 'Bloom Width', 'Bloom Height') for k in v) or v.get('Bloom Amount', 100) <= 25 or arq.startswith('x_'): continue
    R = le(arq)[P:-P, P:-P]; RL = fl(R)
    def out(p):
        g, sx, sy = p
        B = np.stack([gaussian_filter(F[..., k], (max(sy, 0.05), max(sx, 0.05))) for k in range(3)], -1)
        return np.clip(M + g * B, 0, 1)[P:-P, P:-P]
    e = lambda p: float(np.abs(fl(out(p)) - RL).mean() * 255)
    r = minimize(e, [3.0, 2.0, 2.0], method='Nelder-Mead', options={'maxiter': 300, 'xatol': 0.01, 'fatol': 0.005})
    o = out(r.x)
    res[arq] = dict(v=v, g=float(r.x[0]), sx=float(abs(r.x[1])), sy=float(abs(r.x[2])), longe=r.fun, pixel=float(np.abs(o - R).mean() * 255))
    print(f"{arq:24s} {json.dumps(v):40s} g {r.x[0]:6.3f} sx {abs(r.x[1]):6.2f} sy {abs(r.x[2]):6.2f}  longe {r.fun:5.2f} pixel {res[arq]['pixel']:5.2f}", flush=True)
json.dump(res, open(os.path.join(AQUI, 'saida', 'crt_bloom_fit5.json'), 'w'), indent=1)
