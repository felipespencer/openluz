# 12-36: qual preparo da imagem faz o modelo dar a máscara que o Resolume dá? Roda o modelo puro (CPU) em várias formas
# de pôr o quadro na entrada e compara (IoU a 50%) com a máscara capturada do Resolume em saida/br36/padrao-<Q>.
# Só mede comportamento: modelos públicos (PaddleSeg/MODNet, Apache 2.0) e a imagem de saída do Resolume.
# Uso: py tools/compare/br-preparo.py <Medium|High> <quadro.png>...
import sys, os
import numpy as np, onnxruntime as ort
from PIL import Image

HERE = os.path.dirname(__file__); V = os.path.join(HERE, '..', '..', 'app', 'vendor')
Q = sys.argv[1]
if Q == 'High': arq, W, H, nchw_out = os.path.join(V, 'modnet-hrnet', 'modnet-hrnet_w18-640.onnx'), 640, 640, False
else: arq, W, H, nchw_out = os.path.join(V, 'ppmattingv2', 'ppmattingv2-stdc1-human_480x384.onnx'), 480, 384, True
RES = r'C:\Program Files\Resolume Arena\ai-models\human-segmentation\onnx'
s = ort.InferenceSession(arq, providers=['CPUExecutionProvider'])
s480 = ort.InferenceSession(os.path.join(RES, 'ppmattingv2_stdc1_human.onnx'), providers=['CPUExecutionProvider']) if Q == 'Medium' else None
iname = s.get_inputs()[0].name

def roda(sess, img, w, h, bgr=False, modo='estica'):
    im = img
    if modo == 'caixa':   # mantém a proporção, completa com preto
        k = min(w / img.width, h / img.height); nw, nh = round(img.width * k), round(img.height * k)
        c = Image.new('RGB', (w, h)); c.paste(img.resize((nw, nh), Image.BILINEAR), ((w - nw) // 2, (h - nh) // 2)); im = c
    else: im = img.resize((w, h), Image.BILINEAR)
    a = np.asarray(im).astype(np.float32)
    if bgr: a = a[:, :, ::-1]
    x = (a / 127.5 - 1).transpose(2, 0, 1)[None]
    y = sess.run(None, {sess.get_inputs()[0].name: x})[0]
    m = y[0, 0] if y.shape[1] == 1 else (y[0, :, :, 0] if y.shape[-1] == 1 else y[0, 1])
    if modo == 'caixa':
        m = m[(h - nh) // 2:(h - nh) // 2 + nh, (w - nw) // 2:(w - nw) // 2 + nw]
    return np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).resize(img.size, Image.BILINEAR)) / 255

print(f'{"quadro":10s}', end='')
vars_ = [('estica', False, 'estica'), ('caixa', False, 'caixa'), ('estica-BGR', True, 'estica')]
for v in vars_: print(f'{v[0]:>12s}', end='')
if s480: print(f'{"480x384":>12s}{"480x384-cx":>12s}', end='')
print()
for f in sys.argv[2:]:
    img = Image.open(f).convert('RGB')
    if img.size != (1920, 1080):   # como na composição: encaixa com faixas pretas
        k = min(1920 / img.width, 1080 / img.height); c = Image.new('RGB', (1920, 1080)); r = img.resize((round(img.width * k), round(img.height * k))); c.paste(r, ((1920 - r.width) // 2, (1080 - r.height) // 2)); img = c
    nome = os.path.basename(f).split('.')[0]
    R = np.asarray(Image.open(os.path.join(HERE, 'saida', 'br36', 'padrao-' + Q, nome + '.resolume.png')).convert('L')) / 255 > 0.5
    iou = lambda m: ((m > 0.5) & R).sum() / max(1, ((m > 0.5) | R).sum())
    print(f'{nome:10s}', end='')
    for _, bgr, modo in vars_: print(f'{iou(roda(s, img, W, H, bgr, modo)):12.3f}', end='')
    if s480: print(f'{iou(roda(s480, img, 480, 384)):12.3f}{iou(roda(s480, img, 480, 384, modo="caixa")):12.3f}', end='')
    print()
