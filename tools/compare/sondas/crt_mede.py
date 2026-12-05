# Mede a grade de fósforo numa foto do CRT (1920x1080): passo das colunas e das fileiras, onde fica cada fenda R/G/B dentro
# da coluna, a largura de cada fenda (meia altura) e o entalhe escuro entre fileiras. Serve para a foto do Resolume e para a do OpenLuz.
# Uso: py tools/compare/sondas/crt_mede.py foto.png [outra.png ...]
import sys
import numpy as np
from PIL import Image


def passo(sinal, minimo=2.0):
    # frequência mais forte do espectro (zero-padding fino); passo fracionário (5,65 px) vira batida na autocorrelação
    s = (sinal - sinal.mean()) * np.hanning(len(sinal))
    n = 1 << 17
    f = np.abs(np.fft.rfft(s, n))
    fr = np.fft.rfftfreq(n)
    ok = (fr > 1 / 300) & (fr < 1 / minimo)
    if not ok.any() or f[ok].max() <= 0: return None
    return round(float(1 / fr[ok][np.argmax(f[ok])]), 2)


def passo_ac(sinal, minimo=2.0):
    s = sinal - sinal.mean()
    ac = np.correlate(s, s, 'full')[len(s) - 1:]
    ac /= ac[0] if ac[0] else 1
    # primeiro pico depois do primeiro vale
    i = 1
    while i < len(ac) - 1 and ac[i] > ac[i + 1]: i += 1
    j = i + int(np.argmax(ac[i:len(ac) // 2]))
    if j < minimo: return None
    # refina pela parábola
    if 0 < j < len(ac) - 1:
        a, b, c = ac[j - 1], ac[j], ac[j + 1]
        d = (a - c) / (2 * (a - 2 * b + c)) if (a - 2 * b + c) else 0
        return round(j + d, 2)
    return float(j)


def largura(perfil, p):
    # largura a meia altura média de um ciclo, pela fração do ciclo acima da metade do pico
    if p is None or perfil.max() <= 0: return None
    alto = perfil > perfil.max() * 0.5
    return round(alto.mean() * p, 2)


def fase(perfil, p):
    # posição do pico dentro do ciclo (0..p), por média circular
    if p is None or perfil.sum() <= 0: return None
    x = np.arange(len(perfil))
    ang = 2 * np.pi * x / p
    z = (perfil * np.exp(1j * ang)).sum()
    return round(float((np.angle(z) % (2 * np.pi)) * p / (2 * np.pi)), 2)


def mede(arq):
    a = np.asarray(Image.open(arq).convert('RGB')).astype(float)
    H, W, _ = a.shape
    meio = a[H // 2 - 200:H // 2 + 200, W // 2 - 400:W // 2 + 400]
    hor = meio.mean(0)                      # perfil horizontal por canal
    ver = meio.mean(1)                      # perfil vertical por canal
    pc = passo(hor[:, 0])                   # só o vermelho: com os três somados o passo achado é o de uma fenda
    if pc is None or pc < 2: pc = passo(hor.sum(1))
    xr = int(np.argmax(hor[:, 0]))          # uma fenda vermelha só: com Shift as colunas vizinhas se deslocam e a média borra as fileiras
    faixa = meio[:, xr, 0]
    pr = passo(faixa)
    r = {'arquivo': arq.split('\\')[-1].split('/')[-1], 'brilho': round(float(a.mean()), 2), 'passo_col': pc, 'passo_fil': pr}
    for k, nome in enumerate('RGB'):
        r['fase_' + nome] = fase(hor[:, k], pc)
        r['larg_' + nome] = largura(hor[:, k], pc)
    if pr:
        v = faixa
        r['escuro_fil'] = round(float((v < v.max() * 0.25).mean() * pr), 2)   # altura do entalhe escuro entre fileiras
    return r


if __name__ == '__main__':
    for arq in sys.argv[1:]:
        print(mede(arq))
