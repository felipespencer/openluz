# Perfil vertical de uma fenda vermelha (Resolume e OpenLuz) na foto da sonda da grade, em 0..255, uma fileira e meia.
# Uso: py tools/compare/sondas/crt_perfil_v.py <rotulo> [canal 0..2]
import os, sys
import numpy as np
from PIL import Image
SON = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'saida', 'sonda_crt')
rot = sys.argv[1]; k = int(sys.argv[2]) if len(sys.argv) > 2 else 0
for lado in ('', '.openluz'):
    a = np.asarray(Image.open(os.path.join(SON, rot + lado + '.png')).convert('RGB')).astype(int)
    H, W, _ = a.shape
    linha = a[H // 2, W // 2 - 60:W // 2 + 60, k]
    x = W // 2 - 60 + int(np.argmax(linha))
    col = a[H // 2 - 40:H // 2 + 40, x, k]
    print(('resolume' if not lado else 'openluz ') + f' x={x}: ' + ' '.join(f'{v:3d}' for v in col))
