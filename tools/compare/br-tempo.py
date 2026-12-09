# 12-36: análise das rajadas de br-tempo.mjs.
# tremor (modo Mask, foto parada com ruído): reamostra a 30 Hz e mede quanto a máscara muda de um quadro para o outro
#   (diferença média /255) e quantos pixels cruzam 50% por quadro (pisca%).
# troca (modo Alpha, braços abaixados ↔ levantados a cada 20 quadros): em cada quadro, diz qual imagem está na tela (cor
#   do tronco, desfazendo o premultiplicado) e qual máscara (alfa, mais perto da máscara firme de A ou de B); o atraso é o
#   tempo entre a imagem trocar e a máscara trocar, mediana das trocas.
# Uso: py tools/compare/br-tempo.py <Q>
import sys, os, json
import numpy as np
from PIL import Image

HERE = os.path.dirname(__file__); D = os.path.join(HERE, 'saida', 'br36', 'tempo'); Q = sys.argv[1] if len(sys.argv) > 1 else 'Medium'

def le(teste, prog):
    a = np.load(os.path.join(D, f'{teste}-{Q}.{prog}.npy')).astype(np.float32) / 255
    ts = np.array(json.load(open(os.path.join(D, f'{teste}-{Q}.{prog}.json'))))
    return a, ts

def a30(a, ts):   # quadro mais recente em cada instante de 30 Hz
    t = np.arange(ts[0], ts[-1], 1000 / 30); i = np.searchsorted(ts, t, side='right') - 1
    return a[np.clip(i, 0, len(a) - 1)], t

src = {k: np.asarray(Image.open(os.path.join(HERE, 'saida', 'pessoa2', f)).convert('RGB').resize((192, 108), Image.BILINEAR)).astype(np.float32) / 255 for k, f in (('A', 'f03.png'), ('B', 'f05.png'))}
print(f'== {Q}')
for prog in ('resolume', 'openluz'):
    try: a, ts = le('tremor', prog)
    except FileNotFoundError: continue
    m, _ = a30(a[..., 1], ts)   # modo Mask: máscara em cinza
    d = np.abs(np.diff(m, axis=0)); pis = ((m[1:] > 0.5) != (m[:-1] > 0.5)).mean() * 100
    print(f'tremor {prog:9s} {len(ts):4d} quadros  {len(ts) / ((ts[-1] - ts[0]) / 1000):5.1f}/s   muda/quadro {d.mean() * 255:5.2f}/255   pisca {pis:5.2f}% dos pixels')
dif = np.abs(src['A'] - src['B']).max(-1)
for prog in ('resolume', 'openluz'):
    try: a, ts = le('troca', prog)
    except FileNotFoundError: continue
    rgb = a[..., :3]; m = rgb.max(-1) > 0.04          # o que aparece (sobre preto) = imagem × máscara
    imB = []
    for i in range(len(a)):                            # qual imagem: a cor onde A e B diferem e há máscara
        sel = m[i] & (dif > 0.15)
        eA = np.abs(rgb[i] - src['A'])[sel].mean() if sel.any() else 9; eB = np.abs(rgb[i] - src['B'])[sel].mean() if sel.any() else 9
        imB.append(eB < eA)
    imB = np.array(imB); area = m.mean((1, 2))
    aA, aB = np.median(area[~imB]), np.median(area[imB])   # qual máscara: a área perto da firme de A ou de B
    mkB = np.abs(area - aB) < np.abs(area - aA)
    at = []
    for j in range(1, len(a)):
        if imB[j] != imB[j - 1]:
            k = j
            while k < len(a) and mkB[k] != imB[j]: k += 1
            if k < len(a) and k - j < 30: at.append(ts[k] - ts[j])
    print(f'troca  {prog:9s} {len(ts):4d} quadros  {len(ts) / ((ts[-1] - ts[0]) / 1000):5.1f}/s   trocas {len(at):2d}   atraso mediana {np.median(at) if at else -1:6.1f} ms   {np.round(at).astype(int).tolist()[:10]}')
