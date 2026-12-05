# De onde sai a cor de cada célula na vertical: na imagem "linhas" (cinza sorteado por linha), lê o brilho do platô de cada fileira
# numa fenda vermelha e compara com candidatos tirados da imagem (linha do centro da célula, média da célula, média 2x2 de mipmap...).
# Uso: py tools/compare/sondas/crt_amostra.py [rotulo]   (padrão: linhas__Columns_40_Rows_20)
import os, sys
import numpy as np
from PIL import Image
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
from crt_celula_casos import IM
SON = os.path.join(os.path.dirname(AQUI), 'saida', 'sonda_crt')
rot = sys.argv[1] if len(sys.argv) > 1 else 'linhas__Columns_40_Rows_20'
src = IM['linhas'][:, 0, 0].astype(float)          # um valor por linha da imagem
R = 20 if 'Rows_20' in rot else 115
cel = 1080 / R
for lado in ('', '.openluz'):
    a = np.asarray(Image.open(os.path.join(SON, rot + lado + '.png')).convert('RGB')).astype(float)[..., 0]
    H, W = a.shape
    perfil = a[H // 2 - 100:H // 2 + 100].mean(0)
    x = W // 2 - 60 + int(np.argmax(perfil[W // 2 - 60:W // 2 + 60]))
    print(('resolume' if not lado else 'openluz ') + f' x={x}')
    print('   coluna:', ' '.join(f'{int(v):3d}' for v in a[::6, x][:180]))
print('fonte (centro de cada célula):', ' '.join(f'{int(src[int((r + 0.5) * cel)]):3d}' for r in range(R)))
print('fonte (média de cada célula): ', ' '.join(f'{int(src[int(r * cel):int((r + 1) * cel)].mean()):3d}' for r in range(R)))
