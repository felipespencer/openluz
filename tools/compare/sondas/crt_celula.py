# Sonda do CRT em resolução cheia: a grade de fósforo (passo de colunas e fileiras, fendas, deslocamento), de onde sai a cor de
# cada célula e qual fenda acende com cada cor. Tudo com Bloom Amount 0, para ver só a máscara.
# Uso: py tools/compare/sondas/crt_celula.py [filtro]   -> saida/sonda_crt/<imagem>__<caso>.png
import array, os, sys, time
import numpy as np
from PIL import Image
AQUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, AQUI)
import gabarito as G
LUZ = '--luz' in sys.argv; sys.argv = [a for a in sys.argv if a != '--luz']   # --luz: a sonda da luz (Power, Tilt, Spread, Brightness, Bloom, Vignette)
OUT = os.path.join(AQUI, 'saida', 'sonda_crt_luz' if LUZ else 'sonda_crt'); os.makedirs(OUT, exist_ok=True)
sys.path.insert(0, os.path.join(AQUI, 'sondas'))
from crt_celula_casos import IM, CASOS, CASOS_LUZ, rotulo
if LUZ: CASOS = CASOS_LUZ
sp = G.Spout()
def cru():
    r, fim, novos = sp.r, time.time() + 6, 0
    while time.time() < fim:
        ok = r.receiveImage(sp.buf, G.GL_RGBA, False, 0)
        if r.isUpdated():
            sp.buf = array.array('B', bytes(r.getSenderWidth() * r.getSenderHeight() * 4)); continue
        if sp.buf is not None and ok and r.isFrameNew():
            novos += 1
            if novos > 3:
                return np.frombuffer(sp.buf, np.uint8).reshape(r.getSenderHeight(), r.getSenderWidth(), 4).copy()
        r.waitFrameSync(G.NOME, 100)
def poe(pid, val):
    # o Resolume às vezes perde um PUT dado logo depois de outro: confere pelo GET e manda de novo
    for _ in range(8):
        G.req('PUT', f"/parameter/by-id/{pid}", {'value': val})
        time.sleep(0.15)
        v = G.req('GET', f"/parameter/by-id/{pid}").get('value')
        if v == val or (isinstance(val, (int, float)) and isinstance(v, (int, float)) and abs(v - val) < 1e-3): return
    raise RuntimeError(f'o Resolume não aceitou {val} no parâmetro {pid} (ficou {v})')
filtro = sys.argv[1] if len(sys.argv) > 1 else ''
atual = None
for nome, caso in CASOS:
    rot = rotulo(nome, caso)
    if filtro and filtro not in rot: continue
    if nome != atual:
        arq = os.path.join(OUT, nome + '.png'); Image.fromarray(IM[nome]).save(arq)
        G.limpar(); G.abrir(arq); time.sleep(1.0); ps = G.por('CRT')['params']; time.sleep(0.8); atual = nome
    for k, val in caso.items(): poe(ps[k]['id'], val)
    time.sleep(1.0)
    qs = []
    for _ in range(5): qs.append(cru()); time.sleep(2.6)
    Image.fromarray(np.median(np.stack(qs), 0).astype(np.uint8)).save(os.path.join(OUT, rot + '.png')); print(rot, flush=True)
    for k in caso: poe(ps[k]['id'], ps[k]['value'])
G.limpar(); G.abrir(G.CARTA)
