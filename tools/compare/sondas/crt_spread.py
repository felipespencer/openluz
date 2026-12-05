# Perfil vertical de uma fenda vermelha na rampa de cinza (sonda da luz), por Spread, Resolume e OpenLuz.
# Uso: py tools/compare/sondas/crt_spread.py [x0]
import os, sys
import numpy as np
from PIL import Image
D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'saida', 'sonda_crt_luz', 'rampa__Columns_40_Rows_20_Brightness_25')
x0 = int(sys.argv[1]) if len(sys.argv) > 1 else 1400
for s in ('_Spread_0', '_Spread_25', '', '_Spread_75', '_Spread_100'):
    for l in ('', '.openluz'):
        a = np.asarray(Image.open(D + s + l + '.png').convert('RGB')).astype(int)[..., 0]
        x = x0 + int(np.argmax(a[540, x0:x0 + 40]))
        print(f"{(s or '_50'):12s}{(l or '.res'):9s} x={x}", ' '.join('%3d' % v for v in a[486:546:2, x]))
