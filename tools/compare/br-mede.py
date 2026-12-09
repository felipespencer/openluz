# 12-36: números das máscaras lado a lado (saida/br36/<rotulo>/<quadro>.<resolume|openluz>.png).
# Por quadro: IoU (limiar 50%), diferença média (/255), largura da borda macia (px de 5% a 95% medidos ao longo do contorno)
# e erro de contorno (distância média, em px, entre os contornos de 50% dos dois).
# Uso: py tools/compare/br-mede.py <rotulo> [<rotulo>...]   -> tabela e uma folha lado a lado por rótulo
import sys, os, glob
import numpy as np
from PIL import Image
from scipy import ndimage as nd

BASE = os.path.join(os.path.dirname(__file__), 'saida', 'br36')

def le(p): return np.asarray(Image.open(p).convert('L')).astype(np.float32) / 255

def contorno(m):
    b = m > 0.5
    return b & ~nd.binary_erosion(b)

def mede(a, b):
    A, B = a > 0.5, b > 0.5
    iou = (A & B).sum() / max(1, (A | B).sum())
    dif = np.abs(a - b).mean() * 255
    ca, cb = contorno(a), contorno(b)
    da, db = nd.distance_transform_edt(~ca), nd.distance_transform_edt(~cb)
    erro = (da[cb].mean() + db[ca].mean()) / 2 if ca.any() and cb.any() else 99
    macia = lambda m: ((m > 0.05) & (m < 0.95)).sum() / max(1, contorno(m).sum())   # pixels de meio-tom por pixel de contorno = largura da borda
    return iou, dif, erro, macia(a), macia(b)

for rot in sys.argv[1:]:
    d = os.path.join(BASE, rot)
    qs = sorted(glob.glob(os.path.join(d, '*.resolume.png')))
    print(f'\n## {rot}  ({len(qs)} quadros)')
    print(f'{"quadro":10s} {"IoU":>6s} {"dif":>6s} {"contorno px":>11s} {"borda R":>8s} {"borda O":>8s}')
    tot = []; tiras = []
    for qa in qs:
        nome = os.path.basename(qa).split('.')[0]
        a, b = le(qa), le(qa.replace('.resolume.', '.openluz.'))
        r = mede(a, b); tot.append(r)
        print(f'{nome:10s} {r[0]:6.3f} {r[1]:6.1f} {r[2]:11.1f} {r[3]:8.1f} {r[4]:8.1f}')
        t = np.concatenate([a, b], 1); tiras.append(np.asarray(Image.fromarray((t * 255).astype(np.uint8)).resize((768, 216))))
    m = np.array(tot).mean(0)
    print(f'{"MÉDIA":10s} {m[0]:6.3f} {m[1]:6.1f} {m[2]:11.1f} {m[3]:8.1f} {m[4]:8.1f}')
    Image.fromarray(np.concatenate(tiras, 0)).save(os.path.join(d, 'folha.png'))
