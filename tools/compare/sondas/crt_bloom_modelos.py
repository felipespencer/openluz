# Testa formas do bloom do CRT no caso padrão (e num segundo caso dado), contra a foto do Resolume. M = OpenLuz sem bloom.
# Uso: py tools/compare/sondas/crt_bloom_modelos.py [arquivo do caso]
import os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.optimize import minimize
AQUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF = os.path.join(AQUI, 'saida', 'ref', 'CRT-cheia'); CONF = os.path.join(AQUI, 'saida', 'conf', 'CRT')
K = 4
def le(p): return np.asarray(Image.open(p).convert('RGB')).astype(np.float32) / 255
def reduz(a):
    h, w, _ = a.shape; return a.reshape(h // K, K, w // K, K, 3).mean((1, 3))
M = reduz(le(os.path.join(CONF, 'Bloom_Amount_0.openluz.png')))
S = reduz(le(os.path.join(AQUI, 'carta.png'))) if os.path.exists(os.path.join(AQUI, 'carta.png')) else None
R = reduz(le(os.path.join(REF, sys.argv[1] if len(sys.argv) > 1 else 'padrao.png')))
def bl(a, sx, sy): return np.stack([gaussian_filter(a[..., k], (abs(sy) / K + 0.01, abs(sx) / K + 0.01)) for k in range(3)], -1)
MOD = {
    'soma':           (lambda p: M + p[0] * bl(M, p[1], p[2]), [2, 15, 15]),
    'mistura':        (lambda p: (1 - p[3]) * M + p[0] * bl(M, p[1], p[2]), [2, 15, 15, 0.5]),
    'limiar':         (lambda p: M + p[0] * bl(np.maximum(M - p[3], 0), p[1], p[2]), [2, 15, 15, 0.3]),
    'mistura+limiar': (lambda p: (1 - p[4]) * M + p[0] * bl(np.maximum(M - p[3], 0), p[1], p[2]), [2, 15, 15, 0.3, 0.5]),
    'tela':           (lambda p: 1 - (1 - M) * (1 - np.clip(p[0] * bl(M, p[1], p[2]), 0, 1)), [2, 15, 15]),
    'máximo':         (lambda p: np.maximum(M, p[0] * bl(M, p[1], p[2])), [2, 15, 15]),
}
if S is not None:
    MOD['fonte'] = (lambda p: M + p[0] * bl(S, p[1], p[2]), [1, 15, 15])
for nome, (f, p0) in MOD.items():
    e = lambda p: float(np.abs(np.clip(f(p), 0, 1) - R).mean() * 255)
    r = minimize(e, p0, method='Nelder-Mead', options={'maxiter': 800, 'xatol': 0.02, 'fatol': 0.01})
    print(f'{nome:16s} erro {r.fun:6.2f}  p {np.round(r.x, 3)}', flush=True)
