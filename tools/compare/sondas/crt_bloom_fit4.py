# Bloom no feixe contínuo: saída = limite(w·M + g·B(lx, ly)), M = máscara (crt_numpy), B = a mesma grade com a fenda e a fileira
# alargadas por gaussianas de sigma lx, ly unidades. Ajusta g, w, lx, ly por caso, num recorte, contra o Resolume (por pixel).
# Uso: py tools/compare/sondas/crt_bloom_fit4.py [arquivo ...]
import json, os, sys
import numpy as np
from PIL import Image
from scipy.optimize import minimize
from scipy.ndimage import uniform_filter
AQUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(AQUI, 'sondas'))
import crt_numpy as C
REF = os.path.join(AQUI, 'saida', 'ref', 'CRT-cheia')
CX = (380, 620, 700, 1100)
img = np.asarray(Image.open(os.path.join(AQUI, 'clips', 'carta.png')).convert('RGB'))
M = C.render(img, caixa=CX)
cache = {}
def B(lx, ly):
    k = (round(lx, 2), round(ly, 2))
    if k not in cache: cache[k] = C.render(img, larg_x=k[0], larg_y=k[1], caixa=CX)
    return cache[k]
def longe(a): return np.stack([uniform_filter(a[..., k], 13) for k in range(3)], -1)
casos = json.load(open(os.path.join(REF, 'casos.json'), encoding='utf-8'))['casos']
quer = sys.argv[1:]
for c in casos:
    v = c.get('valores', {}); arq = c.get('arquivo')
    if not arq or (quer and arq not in quer) or any(k not in ('Bloom Amount', 'Bloom Width', 'Bloom Height') for k in v) or v.get('Bloom Amount', 100) <= 25: continue
    R = np.asarray(Image.open(os.path.join(REF, arq)).convert('RGB')).astype(np.float32)[CX[0]:CX[1], CX[2]:CX[3]] / 255
    def erro(p):
        g, w, lx, ly = p
        if lx < 0.05 or ly < 0.05: return 1e3
        return float(np.abs(np.clip(w * M + g * B(lx, ly), 0, 1) - R).mean() * 255)
    r = minimize(erro, [1.5, 0.3, 1.5, 1.5], method='Nelder-Mead', options={'maxiter': 120, 'xatol': 0.02, 'fatol': 0.02})
    g, w, lx, ly = r.x
    o = np.clip(w * M + g * B(lx, ly), 0, 1)
    print(f"{arq:24s} {json.dumps(v):40s} g {g:6.3f} w {w:6.3f} lx {lx:5.2f} ly {ly:5.2f}  pixel {r.fun:5.2f}  longe {np.abs(longe(o) - longe(R)).mean() * 255:5.2f}", flush=True)
