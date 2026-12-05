# Perfil horizontal e vertical, pixel a pixel, de um trecho da foto do CRT do Resolume em vários casos de bloom.
# Uso: py tools/compare/sondas/crt_bloom_linha.py [x] [y]
import os, sys
import numpy as np
from PIL import Image
REF = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'saida', 'ref', 'CRT-cheia')
x0 = int(sys.argv[1]) if len(sys.argv) > 1 else 700; y0 = int(sys.argv[2]) if len(sys.argv) > 2 else 500
casos = ['Bloom_Amount_0', 'Bloom_Amount_50', 'Bloom_Amount_75', 'padrao', 'Bloom_Width_300', 'Bloom_Height_300']
a0 = np.asarray(Image.open(os.path.join(REF, 'Bloom_Amount_0.png')).convert('RGB')).astype(int)
y = y0 + int(np.argmax(a0[y0:y0 + 10, x0:x0 + 30].sum((1, 2))))      # linha mais clara (meio da fileira)
print('linha', y)
for c in casos:
    a = np.asarray(Image.open(os.path.join(REF, c + '.png')).convert('RGB')).astype(int)
    for k, n in enumerate('RGB'):
        print(f'{c:18s} {n} hor', ' '.join(f'{v:3d}' for v in a[y, x0:x0 + 34, k]))
for c in casos:
    a = np.asarray(Image.open(os.path.join(REF, c + '.png')).convert('RGB')).astype(int)
    xx = x0 + int(np.argmax(a0[y, x0:x0 + 6].sum(1)))
    print(f'{c:18s} ver x={xx}', ' '.join(f'{v:3d}' for v in a[y - 12:y + 12, xx].sum(1) // 3))
