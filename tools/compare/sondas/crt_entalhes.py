# Onde ficam os entalhes (escuro entre fileiras) em várias colunas seguidas, Resolume e OpenLuz: separa o Shift da origem da grade.
# Uso: py tools/compare/sondas/crt_entalhes.py <rotulo> [passo da coluna em px]
import os, sys
import numpy as np
from PIL import Image
SON = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'saida', 'sonda_crt')
rot = sys.argv[1]
for lado in ('', '.openluz'):
    a = np.asarray(Image.open(os.path.join(SON, rot + lado + '.png')).convert('RGB')).astype(float)[..., 0]
    H, W = a.shape
    perfil = a[H // 2 - 100:H // 2 + 100].mean(0)
    xs = [x for x in range(W // 2 - 150, W // 2 + 150) if perfil[x] >= perfil[x - 1] and perfil[x] > perfil[x + 1] and perfil[x] > perfil.max() * 0.6]
    linhas = []
    for x in xs[:6]:
        c = a[:, x]
        mins = [y for y in range(H // 2 - 60, H // 2 + 60) if c[y] < c.max() * 0.3 and (c[y] <= c[y - 1]) and c[y] < c[y + 1]]
        linhas.append(f'x={x} y={mins}')
    print(('resolume' if not lado else 'openluz '), ' | '.join(linhas))
