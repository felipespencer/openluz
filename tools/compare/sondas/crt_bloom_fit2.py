# Bloom do CRT em resolução cheia num recorte: M = foto do Resolume com Bloom Amount 0 (alinhada pixel a pixel);
# para cada caso de bloom ajusta R ≈ limite(M + g * filtro(M)) com filtro gaussiano (sx, sy) ou caixa (bx, by). Uso: py tools/compare/sondas/crt_bloom_fit2.py
import json, os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, uniform_filter
from scipy.optimize import minimize
AQUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF = os.path.join(AQUI, 'saida', 'ref', 'CRT-cheia')
Y0, Y1, X0, X1 = 300, 700, 500, 1300
def le(p): return np.asarray(Image.open(p).convert('RGB')).astype(np.float32)[Y0 - 60:Y1 + 60, X0 - 60:X1 + 60] / 255
def miolo(a): return a[60:-60, 60:-60]
M = le(os.path.join(REF, 'Bloom_Amount_0.png'))
def gauss(a, sx, sy): return np.stack([gaussian_filter(a[..., k], (abs(sy) + 0.01, abs(sx) + 0.01)) for k in range(3)], -1)
casos = json.load(open(os.path.join(REF, 'casos.json'), encoding='utf-8'))['casos']
for c in casos:
    v = c.get('valores', {})
    if not c.get('arquivo') or any(k not in ('Bloom Amount', 'Bloom Width', 'Bloom Height') for k in v) or v.get('Bloom Amount') == 0: continue
    R = miolo(le(os.path.join(REF, c['arquivo'])))
    e = lambda p: float(np.abs(np.clip(miolo(p[3] * M + p[0] * gauss(M, p[1], p[2])), 0, 1) - R).mean() * 255)
    r = minimize(e, [2.0, 1.3, 1.0, 0.3], method='Nelder-Mead', options={'maxiter': 1500, 'xatol': 0.005, 'fatol': 0.002})
    print(f"{c['arquivo']:24s} {json.dumps(v):45s} g {r.x[0]:6.3f} sx {abs(r.x[1]):6.2f} sy {abs(r.x[2]):6.2f} w {r.x[3]:6.3f}  erro {r.fun:5.2f}", flush=True)
