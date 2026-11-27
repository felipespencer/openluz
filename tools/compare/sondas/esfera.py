# Sphere / Stingy Sphere no Resolume (plano 02-13; EFEITO=Stingy Sphere para o outro): abre uma imagem de prova na camada 1 (casa 2), põe os valores no
# efeito (que já tem de estar na camada: node tools/compare/resolume.mjs efeito Sphere), captura pelo Spout
# e guarda saida/esf/R-<rotulo>.png.
# Uso: py tools/compare/sondas/triangulate.py <rotulo> <imagem> [Controle=valor ...]
#      py tools/compare/sondas/triangulate.py --gera      cria as imagens de prova em saida/tri/prova/
import json, os, sys, time

import numpy as np
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(AQUI))
from strokes_lib import abrir, por, req  # noqa: E402  (mesma API REST)
from capture import capturar  # noqa: E402

SAIDA = os.path.join(os.path.dirname(AQUI), 'saida', 'esf'); PROVA = os.path.join(os.path.dirname(AQUI), 'saida', 'tri', 'prova')
os.makedirs(SAIDA, exist_ok=True)
EFEITO = os.environ.get('EFEITO', 'Sphere')
PADRAO = {k: v['value'] for k, v in json.load(open(os.path.join(os.path.dirname(AQUI), 'saida', 'ref', EFEITO, 'casos.json'), encoding='utf-8'))['params'].items()}
W, H = 1920, 1080


def gera():
    def salva(n, a): Image.fromarray(a.astype(np.uint8)).save(os.path.join(PROVA, n + '.png'))
    salva('cinza', np.full((H, W, 3), 128))
    # pontos brancos 3x3 sobre preto numa grade irregular: mostra de onde cada triângulo tira a cor
    a = np.zeros((H, W, 3)); rng = np.random.default_rng(1)
    for _ in range(400):
        x, y = rng.integers(2, W - 2), rng.integers(2, H - 2); a[y - 1:y + 2, x - 1:x + 2] = 255
    salva('pontos', a)
    # metade esquerda preta, direita branca (uma borda vertical no meio, fora do vértice central)
    a = np.zeros((H, W, 3)); a[:, W // 2 + 37:] = 255; salva('borda', a)
    # degraus de cinza em faixas verticais (diferença de 8, 16, 32, 64 entre vizinhas)
    a = np.zeros((H, W, 3))
    for i in range(16): a[:, i * W // 16:(i + 1) * W // 16] = [0, 8, 16, 24, 32, 48, 64, 80, 96, 128, 160, 192, 200, 216, 232, 255][i]
    salva('degraus', a)
    salva('rampa', np.tile(np.linspace(0, 255, W)[None, :, None], (H, 1, 3)))


def efeito():
    fx = req('GET', '/composition/layers/1')['video']['effects']
    e = [x for x in fx if x['name'].replace(' ', '') == EFEITO.replace(' ', '')]
    if not e: sys.exit('o ' + EFEITO + ' não está na camada 1 (node tools/compare/resolume.mjs efeito "' + EFEITO + '")')
    return e[0]


def main():
    rot, img = sys.argv[1], sys.argv[2]
    if not os.path.exists(img): img = os.path.join(PROVA, img + '.png')
    vals = dict(PADRAO)
    for kv in sys.argv[3:]:
        k, v = kv.split('=', 1); vals[k] = v
    abrir(img); por(efeito(), vals); time.sleep(0.6)
    # a marca d'água do demo (a cada ~61 s) escurece a tela: captura duas vezes e repete se mudou
    for _ in range(6):
        a = capturar(4); time.sleep(1.2); b = capturar(2)
        if abs(a.astype(int) - b.astype(int)).mean() < 1.0: break
        print("marca d'água? repetindo", file=sys.stderr); time.sleep(4)
    Image.fromarray(a).save(os.path.join(SAIDA, f'R-{rot}.png'))
    print(json.dumps({'rot': rot, 'media': round(float(a.mean()), 2), **{k: str(v) for k, v in vals.items()}}, ensure_ascii=False))


main()
