# Casos e imagens da sonda da grade do CRT, usados pelos dois lados (crt_celula.py no Resolume, crt_celula_o.py no OpenLuz).
import numpy as np
W, H = 1920, 1080
X, Y = np.meshgrid(np.arange(W), np.arange(H))
def rgba(r, g, b): return np.dstack([r, g, b, np.full((H, W), 255)]).astype(np.uint8)
IM = {}
um = np.full((H, W), 255)
IM['branco'] = rgba(um, um, um)
c = np.zeros((H, W, 3)); c[:270] = (255, 0, 0); c[270:540] = (0, 255, 0); c[540:810] = (0, 0, 255); c[810:] = (255, 255, 255)
IM['cores'] = rgba(c[..., 0], c[..., 1], c[..., 2])
rs = np.random.RandomState(11); v = np.tile(rs.randint(0, 256, W), (H, 1)); IM['colunas'] = rgba(v, v, v)   # cinza sorteado por coluna
v = np.tile(rs.randint(0, 256, H)[:, None], (1, W)); IM['linhas'] = rgba(v, v, v)                           # cinza sorteado por linha
v = np.round(X * 255 / (W - 1)); IM['rampa'] = rgba(v, v, v)                                                # brilho conhecido: 0 a 255 da esquerda à direita
B = {'Bloom Amount': 0}
G4 = dict(B, Columns=40, Rows=20)
CASOS = [('branco', dict(B))]
CASOS += [('branco', dict(B, Columns=v)) for v in (20, 40, 100, 200, 500, 720)] + [('branco', dict(B, Rows=v)) for v in (10, 20, 60, 240)]
CASOS += [('branco', dict(G4))]
CASOS += [('branco', dict(G4, **{k: v})) for k, vs in (('Between Slots', (0, 0.5, 1.5, 2)), ('Left/Right', (0, 1.25, 2.5, 5)), ('Top/Bottom', (0, 1.25, 2.5, 5)),
                                                       ('Height Scale', (1, 3.25, 5.5, 10)), ('Shift', (0, 25, 50, 75))) for v in vs]
CASOS += [('branco', dict(B, **{'Display Mode': 'Native'})), ('branco', dict(G4, **{'Display Mode': 'Native'}))]
CASOS += [('cores', dict(G4))] + [('cores', dict(G4, **{k: v})) for k, v in (('Color Left', 'G'), ('Color Middle', 'R'), ('Color Right', 'R'), ('Power Left', 0.5), ('Power Middle', 0.25),
                                                                               ('Tilt Left', 1), ('Tilt Middle', -0.5), ('Tilt Right', 0.5))]
CASOS += [('colunas', dict(G4)), ('colunas', dict(B)), ('linhas', dict(G4)), ('linhas', dict(B)), ('rampa', dict(G4)), ('rampa', dict(B))]


# Sonda da luz (--luz): rampa de cinza com brilho baixo, para a conta não bater no teto, e um quadrado branco pequeno para o bloom
p = np.zeros((H, W)); p[H // 2 - 20:H // 2 + 20, W // 2 - 20:W // 2 + 20] = 255
IM['ponto'] = rgba(p, p, p)
B25 = dict(G4, Brightness=25)
CASOS_LUZ = [('rampa', dict(B25))]
CASOS_LUZ += [('rampa', dict(B25, **{k: v})) for k, vs in (('Power Middle', (0, 0.25, 0.5, 0.75)), ('Tilt Middle', (-1, -0.5, 0.5, 1)), ('Tilt Left', (1,)),
                                                          ('Spread', (0, 25, 75, 100))) for v in vs]
CASOS_LUZ += [('rampa', dict(G4, Brightness=v)) for v in (1, 10, 50, 75, 100)]
CASOS_LUZ += [('ponto', {})] + [('ponto', {k: v}) for k, vs in (('Bloom Amount', (25, 50, 100)), ('Bloom Width', (0, 25, 100, 200, 300)), ('Bloom Height', (0, 25, 100, 200, 300)),
                                                                 ('Brightness', (25, 100)), ('Spread', (0, 100))) for v in vs]
CASOS_LUZ += [('ponto', dict(Columns=40, Rows=20)), ('branco', {}), ('branco', {'Vignette': 100}), ('branco', {'Vignette': 50})]


def rotulo(nome, caso):
    tira = 'Bloom Amount' if caso.get('Bloom Amount') == 0 else None   # Bloom 0 é o fundo da sonda da grade; na da luz o Bloom entra no nome
    return nome + '__' + ('_'.join(f"{k.replace('/', '-').replace(' ', '')}_{v}" for k, v in caso.items() if k != tira) or 'padrao')
