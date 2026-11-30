# Modos de mistura entre camadas no Resolume (plano 02-14): a camada 1 (embaixo) recebe mixA.png, a camada 2 (por cima)
# recebe mixB.png; a camada 2 ganha o Blend Mode e a opacidade pedidos; captura pelo Spout e guarda saida/mix/R-<modo>-<op>.png.
# Só usa a API REST pública do Resolume.
# Uso: py tools/compare/sondas/mistura.py --gera                cria mixA.png e mixB.png em clips/
#      py tools/compare/sondas/mistura.py <modo> <op> [<op> ...]  ex.: Add 1 0.5
#      py tools/compare/sondas/mistura.py --todos 1 0.5            todos os modos da lista do Resolume
import os, sys, time, urllib.parse

import numpy as np
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI); sys.path.insert(0, os.path.dirname(AQUI))
from strokes_lib import req  # noqa: E402
from capture import capturar  # noqa: E402

CLIPS = os.path.join(os.path.dirname(AQUI), 'clips')
SAIDA = os.path.join(os.path.dirname(AQUI), 'saida', 'mix'); os.makedirs(SAIDA, exist_ok=True)
W, H = 1920, 1080
# fora da medida: transições geométricas e as que andam sozinhas (o quadro depende do tempo)
FORA = {'Depth', 'PiP', 'Video Bumper', 'LoRez', 'Tile'}


def gera():
    # A: 16 faixas verticais de cores (cinzas, primárias, misturas)
    cores = [(0, 0, 0), (32, 32, 32), (64, 64, 64), (128, 128, 128), (192, 192, 192), (255, 255, 255), (255, 0, 0), (0, 255, 0),
             (0, 0, 255), (255, 255, 0), (0, 255, 255), (255, 0, 255), (200, 100, 50), (50, 120, 200), (90, 200, 90), (230, 60, 140)]
    a = np.zeros((H, W, 4), np.uint8)
    for i, c in enumerate(cores): a[:, i * W // 16:(i + 1) * W // 16] = (*c, 255)
    Image.fromarray(a, 'RGBA').save(os.path.join(CLIPS, 'mixA.png'))
    # B: 9 faixas horizontais; a última metade de cada faixa sai com transparência (0 e 50 %) para ver onde um lado falta
    linhas = [(0, 0, 0), (64, 64, 64), (128, 128, 128), (192, 192, 192), (255, 255, 255), (255, 0, 0), (0, 200, 0), (40, 40, 220), (240, 200, 60)]
    b = np.zeros((H, W, 4), np.uint8)
    for j, c in enumerate(linhas): b[j * H // 9:(j + 1) * H // 9] = (*c, 255)
    b[:, W * 3 // 4:, 3] = 0; b[:, W * 3 // 4:, :3] = 0          # quarto da direita: transparente
    b[:, W // 2:W * 3 // 4, 3] = 128                              # terceiro quarto: meio transparente
    Image.fromarray(b, 'RGBA').save(os.path.join(CLIPS, 'mixB.png'))
    print('ok')


def abrir(camada, arq):
    cam = os.path.abspath(arq).replace(os.sep, '/'); u = 'file:///' + cam[:2] + '/'.join(urllib.parse.quote(x) for x in cam[2:].split('/'))
    req('POST', f'/composition/layers/{camada}/clips/2/open', u.encode(), texto=True)
    time.sleep(0.8); req('POST', f'/composition/layers/{camada}/clips/2/connect'); time.sleep(0.6)


def prepara():
    # camadas 1 e 2 sem efeito nenhum (sobra de outra sonda estragou a primeira rodada) e as outras desligadas
    comp = req('GET', '/composition')
    for i, L in enumerate(comp['layers'], 1):
        fx = L['video']['effects']
        for j in range(len(fx) - 1, -1, -1):
            if fx[j].get('is_user_removable', True) is not False and fx[j]['name'] != 'Transform':
                req('DELETE', f'/composition/layers/{i}/effects/video/{j}')
        req('PUT', f"/parameter/by-id/{L['bypassed']['id']}", {'value': i > 2})
    for e in comp['video']['effects']:
        if e['name'] != 'Transform': sys.exit('a composição tem efeito: ' + e['name'])
    abrir(1, os.path.join(CLIPS, 'mixA.png')); abrir(2, os.path.join(CLIPS, 'mixB.png'))
    l1 = req('GET', '/composition/layers/1')['video']
    req('PUT', f"/parameter/by-id/{l1['mixer']['Blend Mode']['id']}", {'value': 'Alpha'})
    req('PUT', f"/parameter/by-id/{l1['opacity']['id']}", {'value': 1.0})


def mede(modo, op):
    v = req('GET', '/composition/layers/2')['video']
    req('PUT', f"/parameter/by-id/{v['mixer']['Blend Mode']['id']}", {'value': modo})
    req('PUT', f"/parameter/by-id/{v['opacity']['id']}", {'value': float(op)})
    time.sleep(0.5)
    for _ in range(6):   # a marca d'água do demo (a cada ~61 s) muda a tela: captura duas vezes e repete se mudou
        a = capturar(4); time.sleep(1.0); b = capturar(2)
        if abs(a.astype(int) - b.astype(int)).mean() < 1.0: break
        print("marca d'água? repetindo", file=sys.stderr); time.sleep(4)
    nome = f"R-{modo.replace(' ', '_').replace('&', 'and')}-{op}.png"
    Image.fromarray(a).save(os.path.join(SAIDA, nome)); print(nome, round(float(a.mean()), 2), flush=True)


def main():
    if sys.argv[1] == '--gera': return gera()
    prepara()
    if sys.argv[1] == '--todos':
        modos = [m for m in req('GET', '/composition/layers/2')['video']['mixer']['Blend Mode']['options'] if m not in FORA]
        ops = sys.argv[2:]
    else:
        modos, ops = [sys.argv[1]], sys.argv[2:]
    for m in modos:
        for op in ops: mede(m, op)


main()
