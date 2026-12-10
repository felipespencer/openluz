# 12-39: análise das máscaras de br-camera.mjs (gravação da câmera do Felipe, cadeira atrás).
# - cadeira: dentro do polígono de saida/br39/cadeira.json E escuro naquele quadro da câmera (a camiseta e a pele são
#   claras, então o corpo passando na frente não conta); fração desses pixels com máscara > 50%, média e pior quadro.
# - piscar: por pixel, um "pisca" é a máscara cruzar 50% e voltar em até 2 quadros (movimento de verdade não volta);
#   piscas por pixel por segundo, por zona (borda do corpo = até 6 px do contorno de 50% em 384×216; cadeira; resto do
#   fundo; dentro do corpo), separado em quadros parados e mexendo (pela diferença entre quadros da câmera).
# - folha: mapa de calor do piscar e os 3 quadros que mais pegam a cadeira, por programa e qualidade.
# O Resolume não diz o quadro do vídeo: é alinhado ao OpenLuz da mesma qualidade pela máscara (deslocamento circular).
# Uso: py tools/compare/br-camera.py [Q ...]
import sys, os, json, subprocess
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(HERE, 'saida', 'br39'); W, H = 384, 216; FPS = 30
FF = os.path.join(HERE, '..', 'ffmpeg', 'ffmpeg.exe')
QS = sys.argv[1:] or ['Low', 'Medium', 'High']

cam = np.frombuffer(subprocess.run([FF, '-v', 'error', '-i', os.path.join(D, 'camera.mp4'), '-vf', f'scale={W}:{H}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                                   capture_output=True, check=True).stdout, np.uint8).reshape(-1, H, W, 3)
NV = len(cam)
cad = json.load(open(os.path.join(D, 'cadeira.json')))
poli = Image.new('L', (W, H), 0); dr = ImageDraw.Draw(poli)
for p in cad['poligonos']: dr.polygon([(x * W / cad['largura'], y * W / cad['largura']) for x, y in p], fill=1)
poli = np.asarray(poli) > 0
lum = cam.astype(np.float32) @ np.array([0.299, 0.587, 0.114], np.float32)
sat = cam.max(-1).astype(np.int16) - cam.min(-1)
cadeira = poli[None] & (lum < cad.get('escuro', 70)) & (sat < 45)          # [NV,H,W]: a cadeira que aparece em cada quadro
mov = np.r_[0, np.abs(np.diff(lum, axis=0)).mean((1, 2))]                   # quanto a câmera muda de um quadro para o outro
parado = mov < np.percentile(mov, 40)

def carrega(q, prog):
    f = os.path.join(D, f'{q}.{prog}.npy')
    if not os.path.exists(f): return None, None
    a = np.load(f); m = json.load(open(f.replace('.npy', '.json')))
    return a, (np.array(m['quadro']) % NV if 'quadro' in m else None)

def alinha(a, ref, idx_ref):   # deslocamento circular que melhor casa a sequência a com a ref (mesma qualidade)
    sa = (a > 127).mean((1, 2)); sr = np.zeros(NV); n = np.zeros(NV)
    for v, i in zip((ref > 127).mean((1, 2)), idx_ref): sr[i] += v; n[i] += 1
    sr = np.where(n > 0, sr / np.maximum(n, 1), np.nan); sr = np.where(np.isnan(sr), np.nanmean(sr), sr)
    best = min(range(NV), key=lambda k: np.mean((sa - sr[(np.arange(len(a)) + k) % NV]) ** 2))
    return (np.arange(len(a)) + best) % NV

def borda(b):   # até 6 px do contorno de 50%
    e = np.zeros_like(b)
    for dy in range(-6, 7):
        for dx in range(-6, 7):
            if dy * dy + dx * dx <= 36: e |= np.roll(np.roll(b, dy, 0), dx, 1) != b
    return e

def mede(a, idx):
    b = a > 127; T = len(b)
    pis = np.zeros_like(b)
    for k in (1, 2):   # cruzou e voltou em até 2 quadros
        if T > k + 1: pis[1:T - k] |= (b[1:T - k] != b[:T - k - 1]) & (b[1 + k:] == b[:T - k - 1])
    z = {'borda': [], 'cadeira': [], 'fundo': [], 'corpo': []}; zp = {k: [0, 0, 0, 0] for k in z}   # [piscas parado, px·quadro parado, mexendo, ...]
    frac = []
    for t in range(T):
        i = idx[t]; c = cadeira[i]; e = borda(b[t])
        zonas = {'borda': e, 'cadeira': c & ~e, 'fundo': ~b[t] & ~e & ~c, 'corpo': b[t] & ~e & ~c}
        o = 0 if parado[i] else 2
        for k, m in zonas.items(): zp[k][o] += int((pis[t] & m).sum()); zp[k][o + 1] += int(m.sum())
        frac.append((b[t] & c).sum() / max(1, c.sum()) if c.sum() > 30 else np.nan)
    frac = np.array(frac)
    taxa = {k: (v[0] / max(1, v[1]) * FPS * 100, v[2] / max(1, v[3]) * FPS * 100) for k, v in zp.items()}   # piscas por 100 px por segundo
    return frac, taxa, pis.mean(0)

linhas = []; folhas = []
for q in QS:
    nos, idn = carrega(q, 'openluz'); dl, _ = carrega(q, 'resolume')
    res = {}
    if nos is not None: res['OpenLuz'] = (nos, idn)
    if dl is not None and nos is not None: res['Resolume'] = (dl, alinha(dl, nos, idn))
    for prog, (a, idx) in res.items():
        frac, taxa, calor = mede(a, idx)
        pior = np.argsort(np.nan_to_num(frac, nan=-1))[::-1][:3]
        linhas.append((q, prog, np.nanmean(frac) * 100, np.nanmax(frac) * 100, taxa, len(a)))
        # folha: calor do piscar + os 3 quadros que mais pegam a cadeira (câmera com a máscara em vermelho e a cadeira em ciano)
        cal = Image.fromarray((np.clip(calor * 8, 0, 1) * 255).astype(np.uint8)).convert('RGB')
        quadros = [cal]
        for t in pior:
            i = idx[t]; im = cam[i].astype(np.float32).copy(); m = a[t] > 127
            im[m] = im[m] * 0.45 + np.array([255, 40, 40]) * 0.55; im[cadeira[i]] = im[cadeira[i]] * 0.4 + np.array([0, 220, 255]) * 0.6
            quadros.append(Image.fromarray(im.astype(np.uint8)))
        tira = Image.new('RGB', (W * 4, H + 18), (20, 20, 20)); d = ImageDraw.Draw(tira)
        for k, im in enumerate(quadros): tira.paste(im, (k * W, 18))
        d.text((4, 3), f'{prog} {q}: piscar (claro = pisca mais) | 3 quadros que mais pegam a cadeira (vermelho = máscara, ciano = cadeira): ' + ', '.join(f'{frac[t]*100:.0f}%' for t in pior), fill=(255, 255, 255))
        folhas.append(tira)

print(f"{'Q':7s} {'programa':9s} {'cadeira média':>13s} {'pior':>6s}   piscas por 100 px por s (parado / mexendo): borda, cadeira, fundo, corpo")
for q, prog, fm, fx, taxa, n in linhas:
    print(f"{q:7s} {prog:9s} {fm:12.1f}% {fx:5.0f}%   " + '   '.join(f"{k} {taxa[k][0]:.2f}/{taxa[k][1]:.2f}" for k in ('borda', 'cadeira', 'fundo', 'corpo')) + f"   ({n} quadros)")
if folhas:
    F = Image.new('RGB', (W * 4, sum(f.height for f in folhas)), (0, 0, 0)); y = 0
    for f in folhas: F.paste(f, (0, y)); y += f.height
    F.save(os.path.join(D, 'folha.png')); print('folha:', os.path.join(D, 'folha.png'))
json.dump([{'q': q, 'programa': p, 'cadeira_media': fm, 'cadeira_pior': fx, 'piscas': t, 'quadros': n} for q, p, fm, fx, t, n in linhas], open(os.path.join(D, 'medidas.json'), 'w'), indent=1)
