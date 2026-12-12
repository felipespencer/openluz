# Prova do plano 21-01 (adesivos na câmera): mede, fora do programa, os pontos do rosto (YuNet, o mesmo do Seguir rosto,
# lendo também os 5 pontos que ele calcula) e da mão (palma + 21 pontos do MediaPipe em ONNX, OpenCV Zoo, Apache-2.0).
# Roda no onnxruntime com DirectML (a mesma placa que o app usa pelo onnxruntime-node) e no processador.
# Uso: python prova-pontos.py <video> <pasta dos modelos de mão> [quadros] [saida-png]
#   precisa de onnxruntime-directml, opencv-python-headless, numpy (venv da prova; nada disso vai para o app).
import sys, time, math, os
import numpy as np, cv2 as cv, onnxruntime as ort

VID, MOD = sys.argv[1], sys.argv[2]
NQ = int(sys.argv[3]) if len(sys.argv) > 3 else 600
PNG = sys.argv[4] if len(sys.argv) > 4 else None
YUNET = os.path.join(os.path.dirname(__file__), '..', '..', 'app', 'vendor', 'yunet', 'face_detection_yunet_2023mar.onnx')
W, H = 640, 360   # quadro da câmera do jeito que o Seguir rosto manda (lado maior 640)

def sess(path, ep):
    o = ort.SessionOptions(); o.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    if ep == 'cpu': o.intra_op_num_threads = 2
    return ort.InferenceSession(path, o, providers=['DmlExecutionProvider'] if ep == 'dml' else ['CPUExecutionProvider'])

# ---------- rosto: YuNet com os 5 pontos (olho dir., olho esq., nariz, boca dir., boca esq. — da pessoa) ----------
S = 640
def yunet(s, bgr):
    inp = np.zeros((1, 3, S, S), np.float32); inp[0, :, :H, :W] = bgr.transpose(2, 0, 1)
    out = dict(zip([o.name for o in s.get_outputs()], s.run(None, {'input': inp})))
    best = None
    for st in (8, 16, 32):
        cls, obj, bb, kp = out['cls_%d' % st][0, :, 0], out['obj_%d' % st][0, :, 0], out['bbox_%d' % st][0], out['kps_%d' % st][0]
        sc = np.sqrt(np.clip(cls, 0, 1) * np.clip(obj, 0, 1)); i = int(sc.argmax())
        if sc[i] < 0.6 or (best and best[0] >= sc[i]): continue
        cols = S // st; r, c = divmod(i, cols)
        bw, bh = math.exp(bb[i, 2]) * st, math.exp(bb[i, 3]) * st
        pts = [((c + kp[i, 2 * k]) * st, (r + kp[i, 2 * k + 1]) * st) for k in range(5)]
        best = (float(sc[i]), ((c + bb[i, 0]) * st - bw / 2, (r + bb[i, 1]) * st - bh / 2, bw, bh), pts)
    return best

# ---------- mão: palma (192) + 21 pontos (224), porte do mp_palmdet.py / mp_handpose.py do OpenCV Zoo ----------
def anchors():
    a = []
    for side, n in ((24, 2), (12, 6)):
        for y in range(side):
            for x in range(side):
                a += [((x + 0.5) / side, (y + 0.5) / side)] * n
    return np.array(a, np.float32)
ANC = anchors()
def palmas(s, bgr):
    h, w = bgr.shape[:2]; r = min(192 / h, 192 / w); nh, nw = int(h * r), int(w * r)
    img = cv.resize(bgr, (nw, nh)); pw, ph = 192 - nw, 192 - nh; l, t = pw // 2, ph // 2
    img = cv.copyMakeBorder(img, t, ph - t, l, pw - l, cv.BORDER_CONSTANT, value=(0, 0, 0))
    blob = (cv.cvtColor(img, cv.COLOR_BGR2RGB).astype(np.float32) / 255)[None]
    o = s.run(None, {s.get_inputs()[0].name: blob}); reg, score = (o[0], o[1]) if o[0].shape[-1] == 18 else (o[1], o[0])
    sc = 1 / (1 + np.exp(-score[0, :, 0].astype(np.float64))); bias = np.array([l, t]) / r; scale = max(w, h)
    d = reg[0, :, :4] / 192; xy1 = (d[:, :2] - d[:, 2:] / 2 + ANC) * scale - bias; xy2 = (d[:, :2] + d[:, 2:] / 2 + ANC) * scale - bias
    boxes = np.c_[xy1, xy2 - xy1]
    keep = cv.dnn.NMSBoxes(boxes.tolist(), sc.tolist(), 0.5, 0.3)
    res = []
    for k in np.array(keep).reshape(-1)[:2]:
        lm = (reg[0, k, 4:].reshape(7, 2) / 192 + ANC[k]) * scale - bias
        res.append(np.r_[xy1[k], xy2[k], lm.reshape(-1), sc[k]])
    return res
def crop_pad(img, bb, rot):
    wh = bb[1] - bb[0]; bb = bb + (np.array([0, 0]) if rot else np.array([0, -0.4])) * wh
    c = bb.sum(0) / 2; half = (bb[1] - bb[0]) * (4 if rot else 3) / 2
    bb = np.array([c - half, c + half]).astype(np.int32); bb[:, 0] = np.clip(bb[:, 0], 0, img.shape[1]); bb[:, 1] = np.clip(bb[:, 1], 0, img.shape[0])
    im = img[bb[0][1]:bb[1][1], bb[0][0]:bb[1][0]]
    side = int(np.linalg.norm(im.shape[:2]) if rot else max(im.shape[:2])); ph, pw = side - im.shape[0], side - im.shape[1]
    im = cv.copyMakeBorder(im, ph // 2, ph - ph // 2, pw // 2, pw - pw // 2, cv.BORDER_CONSTANT, value=(0, 0, 0))
    return im, bb, bb[0] - [pw // 2, ph // 2]
def mao(s, bgr, palm):
    img, pbb, bias = crop_pad(bgr, palm[0:4].reshape(2, 2), True); img = cv.cvtColor(img, cv.COLOR_BGR2RGB)
    lm7 = palm[4:18].reshape(7, 2) - bias; p1, p2 = lm7[0], lm7[2]
    rad = np.pi / 2 - np.arctan2(-(p2[1] - p1[1]), p2[0] - p1[0]); rad -= 2 * np.pi * np.floor((rad + np.pi) / (2 * np.pi)); ang = np.rad2deg(rad)
    pbb = pbb - bias; M = cv.getRotationMatrix2D(tuple((pbb.sum(0) / 2).tolist()), ang, 1.0)
    rimg = cv.warpAffine(img, M, (img.shape[1], img.shape[0]))
    rl = (np.c_[lm7, np.ones(7)] @ M.T); rbb = np.array([rl.min(0), rl.max(0)])
    cr, rbb, _ = crop_pad(rimg, rbb, False)
    blob = (cv.resize(cr, (224, 224), interpolation=cv.INTER_AREA).astype(np.float32) / 255)[None]
    lms, conf, hand, _ = s.run(None, {s.get_inputs()[0].name: blob})
    if conf[0][0] < 0.8: return None
    lm = lms[0].reshape(-1, 3)[:, :2]; sf = max((rbb[1] - rbb[0]) / 224); lm = (lm - 112) * sf
    R = cv.getRotationMatrix2D((0, 0), ang, 1.0); lm = lm @ R[:, :2]
    rc, tc = np.array([[M[0][0], M[1][0]], [M[0][1], M[1][1]]]), np.array([M[0][2], M[1][2]])
    inv = np.c_[rc, [-rc[0] @ tc, -rc[1] @ tc]]; c = np.append(rbb.sum(0) / 2, 1)
    return lm + np.array([c @ inv[0], c @ inv[1]]) + bias, float(hand[0][0]), float(conf[0][0])

# ---------- filtro 1€ (o mesmo tipo que o face.js usa para o recorte) ----------
class Um:
    def __init__(s, mc=1.0, beta=0.05, dc=1.0): s.mc, s.beta, s.dc, s.x, s.dx = mc, beta, dc, None, 0
    def __call__(s, x, dt):
        if s.x is None: s.x = x; return x
        a = lambda fc: 1 / (1 + 1 / (2 * math.pi * fc * dt))
        dx = (x - s.x) / dt; s.dx = s.dx + a(s.dc) * (dx - s.dx)
        s.x = s.x + a(s.mc + s.beta * np.abs(s.dx)) * (x - s.x); return s.x
def tremida(seq):
    # desvio de cada ponto em relação à média de 5 quadros em volta (o que treme, não o que anda), px do quadro 640×360
    a = np.array(seq); out = []
    for i in range(2, len(a) - 2): out.append(np.linalg.norm(a[i] - a[i - 2:i + 3].mean(0), axis=-1).mean())
    return float(np.mean(out)) if out else float('nan')

cap = cv.VideoCapture(VID); fps = cap.get(cv.CAP_PROP_FPS) or 30; quadros = []
while len(quadros) < NQ:
    ok, f = cap.read()
    if not ok: break
    quadros.append(cv.resize(f, (W, H), interpolation=cv.INTER_AREA))
print('vídeo:', os.path.basename(VID), len(quadros), 'quadros a', fps, 'qps, reduzidos a', W, 'x', H)

for ep in ('dml', 'cpu'):
    sy, sp, sh = sess(YUNET, ep), sess(os.path.join(MOD, 'palm_detection_mediapipe_2023feb.onnx'), ep), sess(os.path.join(MOD, 'handpose_estimation_mediapipe_2023feb.onnx'), ep)
    for q in quadros[:5]: yunet(sy, q); [mao(sh, q, p) for p in palmas(sp, q)]   # aquece
    ty, tp, th, rostos, maos, seqR, seqRf, seqM, nmaos = [], [], [], 0, 0, [], [], [], []
    um = Um(); ultimo = None
    for i, q in enumerate(quadros):
        t0 = time.perf_counter(); f = yunet(sy, q); t1 = time.perf_counter()
        ps = palmas(sp, q); t2 = time.perf_counter()
        hs = [m for m in (mao(sh, q, p) for p in ps) if m is not None]; t3 = time.perf_counter()
        ty.append((t1 - t0) * 1e3); tp.append((t2 - t1) * 1e3); th.append((t3 - t2) * 1e3); nmaos.append(len(hs))
        if f: rostos += 1; pts = np.array(f[2]); seqR.append(pts); seqRf.append(um(pts, 1 / fps))
        if hs: maos += 1; seqM.append(hs[0][0][[0, 8]])   # pulso e ponta do indicador da primeira mão
        if PNG and ep == 'dml' and i in (60, 300, 540, 750):
            d = q.copy()
            if f:
                for (x, y) in f[2]: cv.circle(d, (int(x), int(y)), 3, (0, 255, 0), -1)
            for h in hs:
                for (x, y) in h[0]: cv.circle(d, (int(x), int(y)), 2, (0, 0, 255) if h[1] > 0.5 else (255, 128, 0), -1)
            cv.imwrite(PNG.replace('.png', '-%d.png' % i), d)
    m = lambda v: '%.1f ms (mediana) / %.1f (95%%)' % (np.median(v), np.percentile(v, 95))
    print('\n[%s]' % ('placa (DirectML)' if ep == 'dml' else 'processador, 2 fios'))
    print('  rosto (YuNet + 5 pontos):', m(ty), '| achou em %d de %d quadros' % (rostos, len(quadros)))
    print('  palma (detector):        ', m(tp))
    print('  pontos da mão (por quadro, todas as mãos):', m(th), '| alguma mão em %d de %d; duas mãos em %d' % (maos, len(quadros), sum(1 for n in nmaos if n >= 2)))
    print('  total por quadro:', m(np.array(ty) + np.array(tp) + np.array(th)), '→ %.0f por segundo' % (1000 / np.median(np.array(ty) + np.array(tp) + np.array(th))))
    if ep == 'dml':
        print('  tremida do rosto (px em 640×360): crua %.2f, com 1€ %.2f' % (tremida(seqR), tremida(seqRf)))
        print('  tremida da mão (pulso e indicador, crua): %.2f px' % tremida(seqM))
