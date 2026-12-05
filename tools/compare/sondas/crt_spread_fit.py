# Ajusta o sigma do feixe (em unidades do tubo) por Spread: perfil vertical de uma fenda na rampa (sonda da luz), sem o entalhe.
# modelo: v(y) = topo * exp(-(y - c)^2 / sigma^2), só nos pontos acima do entalhe. Uso: py tools/compare/sondas/crt_spread_fit.py
import os
import numpy as np
from PIL import Image
from scipy.optimize import least_squares
D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'saida', 'sonda_crt_luz', 'rampa__Columns_40_Rows_20_Brightness_25')
S = 5.4      # px por unidade (Columns 40, Rows 20)
for s, nome in ((0, '_Spread_0'), (25, '_Spread_25'), (50, ''), (75, '_Spread_75'), (100, '_Spread_100')):
    out = []
    for l in ('', '.openluz'):
        a = np.asarray(Image.open(D + nome + l + '.png').convert('RGB')).astype(float)[..., 0]
        x = 1400 + int(np.argmax(a[540, 1400:1440]))
        y = np.arange(472, 527); v = a[472:527, x]          # uma fileira: 54 px
        c0 = y[np.argmax(v)]
        ok = np.abs(y - c0) <= 4 * S                        # longe do entalhe (rampa de 1 unidade na borda)
        f = lambda p: p[0] * np.exp(-((y[ok] - p[1]) / S) ** 2 / max(p[2], 1e-3) ** 2) - v[ok]
        r = least_squares(f, [v.max(), c0, 3.0])
        out.append(f'{"res" if not l else "nosso"} topo {r.x[0]:6.1f} sigma {r.x[2]:7.2f} u')
    print(f'Spread {s:3d}:  ' + '   |   '.join(out))
