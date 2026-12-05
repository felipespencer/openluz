# A grade do CRT do OpenLuz (stage do app/effects2.js, 02-11) refeita em numpy, para testar o bloom fora do programa:
# render(img, larg_x, larg_y) devolve o campo do feixe com a fenda (tent de meia largura 1 unidade) e a fileira (trapézio) alargados por
# gaussianas de sigma larg_x, larg_y unidades — o "bloom no feixe" (sem serrilhado do pixel). larg 0 = a máscara normal.
import numpy as np
from scipy.special import erf


def _tent_gauss(d, s):
    # tent de meia largura 1 (área 1) convolvido com gaussiana de sigma s; s≈0 devolve o tent
    if s < 1e-3:
        return np.clip(1 - np.abs(d), 0, None)
    def F(x):   # integral de (1-|t|) * N(d-t) — por partes, com x = d
        return x
    # numérico: soma em 33 pontos do tent
    t = np.linspace(-1, 1, 33); w = 1 - np.abs(t); w /= w.sum()
    return sum(wi * np.exp(-0.5 * ((d - ti) / s) ** 2) / (s * np.sqrt(2 * np.pi)) for ti, wi in zip(t, w)) * 1.0


def _trap_gauss(d, hr, s):
    # trapézio: 1 em |d| <= hr, rampa até hr+1; convolvido com gaussiana sigma s (fecha a fórmula com erf da rampa por pontos)
    if s < 1e-3:
        return np.clip(hr + 1 - np.abs(d), 0, 1)
    t = np.linspace(-(hr + 1), hr + 1, 8 * int(hr + 1) + 1); w = np.clip(hr + 1 - np.abs(t), 0, 1); w *= (t[1] - t[0])
    return sum(wi * np.exp(-0.5 * ((d - ti) / s) ** 2) / (s * np.sqrt(2 * np.pi)) for ti, wi in zip(t, w))


def render(img, cols=340, rows=115, lr=1, bs=1, hr=4, tb=1, shift=100, spread=50, bright=50, larg_x=0.0, larg_y=0.0, W=1920, H=1080, caixa=None, teto=True):
    src = img.astype(np.float32) / 255
    cu, ru = lr + 2 * bs + 3, 2 * hr + tb + 1
    s = min(W / (cols * cu), H / (rows * ru))
    ox, oy = (W - cols * cu * s) / 2, (H - rows * ru * s) / 2
    y0, y1, x0, x1 = caixa or (0, H, 0, W)
    px = np.arange(x0, x1) + 0.5; py = np.arange(y0, y1) + 0.5
    X = ((px - ox) / s)[None, :].repeat(len(py), 0); Y = ((py - oy) / s)[:, None].repeat(len(px), 1)
    H, W = len(py), len(px)
    gain = 1.45 * (max(bright - 1, 0) / 49) ** 0.88
    sig = (1.75 + 0.136 * spread) / max(min(1, (100 - spread) / 25), 1e-4)
    xs = shift / 100 * ru * 0.5
    out = np.zeros((H, W, 3), np.float32)
    c0 = np.floor(X / cu)
    for dc in range(-2, 3):
        col = c0 + dc; okc = (col >= 0) & (col < cols)
        odd = np.mod(col, 2)
        YY = Y + 0.5 + np.where(odd < 0.5, np.floor(xs / 2), -np.ceil(xs / 2))
        r0 = np.floor(YY / ru)
        for dr in range(-2, 3):
            row = r0 + dr; ok = okc & (row >= 0) & (row < rows)
            ix = np.clip(((col + 0.5) / cols * src.shape[1]).astype(int), 0, src.shape[1] - 1)
            iy = np.clip(((row + 0.5) / rows * src.shape[0]).astype(int), 0, src.shape[0] - 1)
            t = src[iy, ix]
            dy = YY - (row + 0.5) * ru
            nt = _trap_gauss(dy, hr, larg_y)
            A = np.exp(-dy * dy / (sig * sig))
            for k in range(3):
                cx = col * cu + max(lr - 1, 0) + 0.5 + k * (1 + bs)
                tent = _tent_gauss(X - cx, larg_x)
                cor = t[..., k] * gain * A
                out[..., k] += np.where(ok, tent * nt * (np.minimum(1, cor) if teto else cor), 0)
    return out
