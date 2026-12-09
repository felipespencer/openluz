# 12-37: protótipo fora do programa de "recortar só onde há pessoa". Um detector de pessoa (YOLOX, Apache 2.0) acha as
# caixas; o PP-MattingV2 480×384 (o nosso) roda só na caixa juntada, ampliada com margem até a proporção 480:384, e a
# máscara volta colada no quadro. Compara (IoU a 50%) com a máscara do Resolume da bancada 12-36 (saida/br36/v4-Medium).
# Só modelos públicos; o YOLO do ai-models do Resolume não é usado.
# Uso: py tools/compare/br-pessoa.py <yolox.onnx> [margem ...]     (fontes em saida/br37/fontes)
import sys, os, glob, time
import numpy as np, onnxruntime as ort
from PIL import Image

HERE = os.path.dirname(__file__); V = os.path.join(HERE, '..', '..', 'app', 'vendor')
DET = sys.argv[1]; MARGENS = [float(x) for x in sys.argv[2:]] or [1.3, 1.6, 2.0]
seg = ort.InferenceSession(os.path.join(V, 'ppmattingv2', 'ppmattingv2-stdc1-human_480x384.onnx'), providers=['CPUExecutionProvider'])
det = ort.InferenceSession(DET, providers=['CPUExecutionProvider'])
S = det.get_inputs()[0].shape[2]

def matting(img):   # o mesmo preparo do programa: estica para 480×384, (x/127,5 − 1)
    a = np.asarray(img.resize((480, 384), Image.BILINEAR)).astype(np.float32)
    y = seg.run(None, {seg.get_inputs()[0].name: (a / 127.5 - 1).transpose(2, 0, 1)[None]})[0]
    m = y[0, 0] if y.shape[1] == 1 else y[0, 1]
    return np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).resize(img.size, Image.BILINEAR)) / 255

def pessoas(img, lim=0.3):   # YOLOX: caixa 416 com sobra 114, BGR 0..255, saída decodificada pelas grades 8/16/32
    k = min(S / img.width, S / img.height); nw, nh = round(img.width * k), round(img.height * k)
    c = np.full((S, S, 3), 114, np.float32); c[:nh, :nw] = np.asarray(img.resize((nw, nh), Image.BILINEAR))[:, :, ::-1]
    o = det.run(None, {det.get_inputs()[0].name: c.transpose(2, 0, 1)[None]})[0][0]
    g, st = [], []
    for s in (8, 16, 32):
        n = S // s; yy, xx = np.meshgrid(np.arange(n), np.arange(n), indexing='ij'); g.append(np.stack([xx, yy], -1).reshape(-1, 2)); st.append(np.full((n * n, 1), s))
    g, st = np.concatenate(g), np.concatenate(st)
    xy = (o[:, :2] + g) * st; wh = np.exp(o[:, 2:4]) * st; sc = o[:, 4] * o[:, 5]   # classe 0 = pessoa
    ok = sc > lim
    b = np.concatenate([xy[ok] - wh[ok] / 2, xy[ok] + wh[ok] / 2], 1) / k
    return b, sc[ok]

def caixa(b, W, H, margem):   # junta as caixas, amplia, acerta a proporção 480:384 e prende dentro do quadro
    x0, y0, x1, y1 = b[:, 0].min(), b[:, 1].min(), b[:, 2].max(), b[:, 3].max()
    cx, cy, w, h = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) * margem, (y1 - y0) * margem
    if w / h < 1.25: w = h * 1.25
    else: h = w / 1.25
    if w >= W or h >= H: return None   # caixa maior que o quadro: quadro inteiro (o caminho de hoje)
    x0 = min(max(cx - w / 2, 0), W - w); y0 = min(max(cy - h / 2, 0), H - h)
    return int(x0), int(y0), int(x0 + w), int(y0 + h)

def nms(b, sc, lim=0.45):
    o = np.argsort(-sc); keep = []
    while len(o):
        i = o[0]; keep.append(i)
        xx0 = np.maximum(b[i, 0], b[o[1:], 0]); yy0 = np.maximum(b[i, 1], b[o[1:], 1]); xx1 = np.minimum(b[i, 2], b[o[1:], 2]); yy1 = np.minimum(b[i, 3], b[o[1:], 3])
        inter = np.clip(xx1 - xx0, 0, None) * np.clip(yy1 - yy0, 0, None); ar = lambda j: (b[j, 2] - b[j, 0]) * (b[j, 3] - b[j, 1])
        o = o[1:][(inter / (ar(i) + ar(o[1:]) - inter) < lim) & (inter / ar(o[1:]) < DENTRO)]   # some também a caixa que fica quase toda dentro de outra (mão, rosto)
    return b[keep]

DENTRO = float(os.environ.get('DENTRO', '0.5'))

def por_pessoa(img, sem_full, b, sc, margem):   # uma caixa por pessoa; cada uma recortada à parte e juntada pelo máximo
    W, H = img.size; full = sem_full.copy() if MODO == 'max' else np.zeros((H, W), np.float32); n = 0
    for bb in nms(b, sc):
        cx = caixa(bb[None], W, H, margem)
        if cx is None: continue
        x0, y0, x1, y1 = cx; full[y0:y1, x0:x1] = np.maximum(full[y0:y1, x0:x1], matting(img.crop(cx))); n += 1
    return full if n else sem_full

MODO = os.environ.get('MODO', 'max')

def encaixa(m, W, H):   # máscara do clipe no quadro 1920×1080 da composição (faixas = 0), como a foto do Resolume
    k = min(1920 / W, 1080 / H); nw, nh = round(W * k), round(H * k)
    c = np.zeros((1080, 1920), np.float32); c[(1080 - nh) // 2:(1080 - nh) // 2 + nh, (1920 - nw) // 2:(1920 - nw) // 2 + nw] = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize((nw, nh), Image.BILINEAR)) / 255
    return c

print(f'{"quadro":8s} {"pessoas":>7s} {"sem":>6s}' + ''.join(f'{"m" + str(m):>7s}' for m in MARGENS) + ''.join(f'{"pp" + str(m):>7s}' for m in MARGENS) + '   área R%  área sem%')
tot = {m: [] for m in ['sem'] + MARGENS + ['pp' + str(m) for m in MARGENS]}; tdet = []
for f in sorted(glob.glob(os.path.join(HERE, 'saida', 'br37', 'fontes', '*.png'))):
    nome = os.path.basename(f)[:-4]; img = Image.open(f).convert('RGB'); W, H = img.size
    R = np.asarray(Image.open(os.path.join(HERE, 'saida', 'br36', 'v4-Medium', nome + '.resolume.png')).convert('L')) / 255 > 0.5
    iou = lambda m: ((m > 0.5) & R).sum() / max(1, ((m > 0.5) | R).sum())
    sem = encaixa(matting(img), W, H); linha = [iou(sem)]; tot['sem'].append(linha[0])
    t = time.perf_counter(); b, sc = pessoas(img); tdet.append((time.perf_counter() - t) * 1000)
    for mg in MARGENS:
        cx = caixa(b, W, H, mg) if len(b) else None
        if cx is None: m = sem
        else:
            x0, y0, x1, y1 = cx; full = np.zeros((H, W), np.float32); full[y0:y1, x0:x1] = matting(img.crop(cx)); m = encaixa(full, W, H)
        linha.append(iou(m)); tot[mg].append(linha[-1])
    semf = matting(img)
    for mg in MARGENS:
        m = encaixa(por_pessoa(img, semf, b, sc, mg), W, H) if len(b) else sem
        linha.append(iou(m)); tot['pp' + str(mg)].append(linha[-1])
    print(f'{nome:8s} {len(nms(b, sc)) if len(b) else 0:7d} ' + ''.join(f'{v:7.3f}' for v in linha) + f'   {R.mean() * 100:6.2f}   {(sem > 0.5).mean() * 100:6.2f}')
print(f'{"média":8s} {"":7s} ' + ''.join(f'{np.mean(tot[k]):7.3f}' for k in tot) + f'      detector {np.median(tdet):.0f} ms/quadro na CPU')
