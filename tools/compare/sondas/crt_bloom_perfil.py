# Perfil do bloom em volta do quadrado branco (sonda da luz): média de uma faixa horizontal e uma vertical pelo centro, Resolume e OpenLuz.
# Uso: py tools/compare/sondas/crt_bloom_perfil.py [rotulo ...]
import os, sys
import numpy as np
from PIL import Image
D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'saida', 'sonda_crt_luz')
rots = sys.argv[1:] or ['ponto__padrao', 'ponto__BloomAmount_50', 'ponto__BloomWidth_0', 'ponto__BloomWidth_100', 'ponto__BloomWidth_300',
                        'ponto__BloomHeight_0', 'ponto__BloomHeight_300', 'ponto__Brightness_100', 'ponto__Spread_0']
pos = [0, 25, 30, 40, 50, 60, 80, 100, 130, 160, 200, 250]   # distância do centro em px
for r in rots:
    for l in ('', '.openluz'):
        a = np.asarray(Image.open(os.path.join(D, r + l + '.png')).convert('RGB')).astype(float).sum(2) / 3
        H, W = a.shape; cy, cx = H // 2, W // 2
        h = a[cy - 3:cy + 3].mean(0); v = a[:, cx - 3:cx + 3].mean(1)
        print(f"{r:26s}{(l or '.res'):9s} hor " + ' '.join(f'{h[cx + d]:5.1f}' for d in pos) + '  | ver ' + ' '.join(f'{v[cy + d]:5.1f}' for d in pos))
