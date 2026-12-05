# Ajuste do bloom do CRT fora do programa: M = OpenLuz com Bloom Amount 0 (a máscara, que já bate com a do Resolume);
# para cada foto de bloom do Resolume acha ganho g e desfoque (sx, sy em px) tal que limite(M + g * gauss(M; sx, sy)) ≈ foto.
# A vinheta e o olho de peixe ficam no padrão (0), então não entram. Uso: py tools/compare/sondas/crt_bloom_fit.py
import json, os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.optimize import minimize
AQUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF = os.path.join(AQUI, 'saida', 'ref', 'CRT-cheia'); CONF = os.path.join(AQUI, 'saida', 'conf', 'CRT')
K = 4    # trabalha em 480x270 depois de desfocar em resolução cheia seria caro: desfoca já reduzido (sigma / K)


def le(p):
    return np.asarray(Image.open(p).convert('RGB')).astype(np.float32) / 255


def reduz(a):
    h, w, _ = a.shape
    return a.reshape(h // K, K, w // K, K, 3).mean((1, 3))


M = reduz(le(os.path.join(CONF, 'Bloom_Amount_0.openluz.png')))
casos = json.load(open(os.path.join(REF, 'casos.json'), encoding='utf-8'))['casos']
res = {}
for c in casos:
    v = c.get('valores', {})
    if not c.get('arquivo') or any(k not in ('Bloom Amount', 'Bloom Width', 'Bloom Height') for k in v): continue
    if v.get('Bloom Amount') == 0: continue
    R = reduz(le(os.path.join(REF, c['arquivo'])))

    def erro(p):
        g, sx, sy = p
        B = np.stack([gaussian_filter(M[..., k], (max(sy, 0.05) / K, max(sx, 0.05) / K)) for k in range(3)], -1)
        return float(np.abs(np.clip(M + g * B, 0, 1) - R).mean() * 255)

    r = minimize(erro, [2.0, 15.0, 15.0], method='Nelder-Mead', options={'xatol': 0.05, 'fatol': 0.01, 'maxiter': 400})
    res[c['arquivo']] = dict(valores=v, g=round(float(r.x[0]), 3), sx=round(float(r.x[1]), 2), sy=round(float(r.x[2]), 2), erro=round(r.fun, 2))
    print(f"{c['arquivo']:28s} g {r.x[0]:6.3f}  sx {r.x[1]:7.2f}  sy {r.x[2]:7.2f}  erro {r.fun:5.2f}", flush=True)
json.dump(res, open(os.path.join(AQUI, 'saida', 'crt_bloom_fit.json'), 'w'), indent=1)
