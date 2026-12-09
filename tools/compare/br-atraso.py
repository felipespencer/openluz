# 12-37: análise das rajadas de br-atraso.mjs. Em cada rajada acha os instantes em que a IMAGEM troca (A↔B, pela cor
# onde as duas diferem) e tira a fase pelo período do troca.mp4 (20 quadros a 30 qps = 666,7 ms), com média circular.
# Atraso que o recorte põe = fase(ligado) − média das fases(bypass) vizinhas. Controle: bypass 0 × bypass 2 ≈ 0.
# Uso: py tools/compare/br-atraso.py [Q ...]
import sys, os, json, glob
import numpy as np
from PIL import Image

HERE = os.path.dirname(__file__); D = os.path.join(HERE, 'saida', 'br37', 'atraso')
P = 20 / 30 * 1000
src = {k: np.asarray(Image.open(os.path.join(HERE, 'saida', 'pessoa2', f)).convert('RGB').resize((192, 108), Image.BILINEAR)).astype(np.float32) / 255 for k, f in (('A', 'f03.png'), ('B', 'f05.png'))}
dif = np.abs(src['A'] - src['B']).max(-1) > 0.15

def trocas(arq):
    a = np.load(arq).astype(np.float32) / 255; ts = np.array(json.load(open(arq.replace('.npy', '.json'))))
    rgb = a[..., :3]; imB = []
    # onde o clipe está na saída (a composição do Resolume pode ser 4K com o clipe num canto): a caixa do que acende em algum quadro
    vivo = rgb.max(-1).max(0) > 0.04; ys, xs = np.where(vivo); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    rgb = rgb[:, y0:y1, x0:x1]; sA, sB = (np.asarray(Image.fromarray((src[k] * 255).astype(np.uint8)).resize((x1 - x0, y1 - y0), Image.BILINEAR)).astype(np.float32) / 255 for k in 'AB')
    df = np.abs(sA - sB).max(-1) > 0.15
    for i in range(len(a)):
        sel = df & (rgb[i].max(-1) > 0.04)
        if not sel.any(): imB.append(None); continue
        eA = np.abs(rgb[i] - sA)[sel].mean(); eB = np.abs(rgb[i] - sB)[sel].mean(); imB.append(eB < eA)
    t = [ts[j] for j in range(1, len(a)) if imB[j] is not None and imB[j - 1] is not None and imB[j] != imB[j - 1]]
    fps = len(ts) / ((ts[-1] - ts[0]) / 1000)
    return np.array(t), fps

def fase(t):   # média circular do resto por P, em ms
    ang = (t % P) / P * 2 * np.pi; z = np.exp(1j * ang).mean()
    return (np.angle(z) % (2 * np.pi)) / (2 * np.pi) * P, abs(z)

def dfase(a, b):   # a − b no círculo, em (−P/2, P/2]
    d = (a - b) % P
    return d - P if d > P / 2 else d

def ajuste(lista):   # t = a + b·k + d·ligado (mínimos quadrados): b = período real do vídeo, d = atraso; resíduo em ms
    t0 = lista[0][1][0]; T, K, L = [], [], []
    for lig, t in lista:
        for x in t: T.append(x); K.append(round((x - t0) / P)); L.append(1.0 if lig else 0.0)
    T, K, L = map(np.array, (T, K, L)); A = np.stack([np.ones_like(K, dtype=float), K, L], 1)
    c, *_ = np.linalg.lstsq(A, T, rcond=None); res = T - A @ c
    return c[1], c[2], res.std()

QS = sys.argv[1:] or ['Low', 'Medium', 'High']
for q in QS:
    for prog in ('resolume', 'openluz'):
        arqs = sorted(glob.glob(os.path.join(D, f'{q}.{prog}.*.npy')), key=lambda f: int(os.path.basename(f).split('.')[2]))
        if not arqs: continue
        lista = [(os.path.basename(f).split('.')[3] == 'ligado', trocas(f)[0]) for f in arqs]
        per, d, r = ajuste(lista)
        ctl = ajuste([(i % 2 == 1, t) for i, (lig, t) in enumerate(lista) if not lig])[1] if sum(not l for l, _ in lista) >= 2 else float('nan')
        print(f'{q:6s} {prog:8s} atraso que o recorte põe na imagem {d:6.1f} ms   (período {per:6.1f} ms, resíduo {r:4.1f} ms, controle bypass×bypass {ctl:5.1f} ms, {sum(len(t) for _, t in lista)} trocas)')
