# 12-34 (Tarefa 5): as mesmas cenas da estresse.mjs medidas no Resolume Arena, pelo número do quadro estampado nos clipes de
# prova (faixa de 12 bits no topo; a segunda fileira é o inverso da primeira, então a leitura se confere sozinha).
# Só usa a API REST pública (porta 8080) e a saída "Arena - Screen 1" pelo Spout. Nenhum código do Resolume entra no OpenLuz.
# Uso: py tools/estresse/resolume-mede.py [formato,formato,...]   (padrão: os quatro da comparação)
# Cenas: toca 12 s, emenda do loop (VOLTAS, padrão 20), de trás para frente 6 s, 2x 5 s, disparo de novo 8x, 4 e 8 camadas.
# Cada leitura vira uma linha no mesmo formato da estresse.mjs, reamostrada numa grade de 30 qps (como o motor do OpenLuz).
import array, json, os, sys, time, urllib.request

import SpoutGL

API = 'http://127.0.0.1:8080/api/v1'
NOME = 'Arena - Screen 1'
GL_RGBA = 0x1908
AQUI = os.path.dirname(os.path.abspath(__file__))
CLIPES = os.path.join(AQUI, 'clipes')
SAI = os.path.join(AQUI, 'saida')
BITS = 12
VOLTAS = int(os.environ.get('VOLTAS', '20'))


def req(metodo, url, corpo=None):
    dados = None; cab = {}
    if corpo is not None:
        if isinstance(corpo, str): dados = corpo.encode(); cab['Content-Type'] = 'text/plain'
        else: dados = json.dumps(corpo).encode(); cab['Content-Type'] = 'application/json'
    r = urllib.request.urlopen(urllib.request.Request(API + url, data=dados, method=metodo, headers=cab), timeout=10)
    t = r.read().decode() if r else ''
    return json.loads(t) if t else None


def casa(l, c=2): return f'/composition/layers/{l}/clips/{c}'


def abre(arquivo, l=1, c=2):
    a = os.path.abspath(arquivo).replace('\\', '/')
    req('POST', casa(l, c) + '/open', 'file:///' + urllib.parse.quote(a, safe='/:'))
    time.sleep(0.6)
    req('POST', casa(l, c) + '/connect')


def transporte(l=1, c=2): return req('GET', casa(l, c))['transport']


def poe(corpo, l=1, c=2): req('PUT', casa(l, c), corpo)


def controle(nome, valor, l=1, c=2): poe({'transport': {'controls': {nome: {'value': valor}}}}, l, c)


def posicao(ms, l=1, c=2): poe({'transport': {'position': {'value': ms}}}, l, c)


class Leitor:
    """Lê a faixa de bits de cada quadro novo do Spout, na resolução cheia (só duas linhas)."""
    def __init__(self):
        self.r = SpoutGL.SpoutReceiver(); self.r.createOpenGL()
        if NOME not in (self.r.getSenderList() or []):
            sys.exit(f'remetente Spout "{NOME}" não existe (Resolume: Saída avançada → Spout). Há: {self.r.getSenderList()}')
        self.r.setReceiverName(NOME); self.buf = None

    def grava(self, segundos):
        reg, t0 = [], time.time()
        while time.time() - t0 < segundos:
            ok = self.r.receiveImage(self.buf, GL_RGBA, False, 0)
            if self.r.isUpdated():
                self.W, self.H = self.r.getSenderWidth(), self.r.getSenderHeight()
                self.buf = array.array('B', bytes(self.W * self.H * 4)); continue
            if self.buf is not None and ok and self.r.isFrameNew():
                reg.append((time.time() - t0, self.numero()))
            self.r.waitFrameSync(NOME, 100)
        return reg

    def numero(self):
        W, H, b = self.W, self.H, self.buf; bh = H / 18
        y1, y2 = int(bh * 0.5), int(bh * 1.5); n = 0
        for k in range(BITS):
            x = int((BITS - 1 - k + 0.5) * W / BITS)
            v1, v2 = b[(y1 * W + x) * 4], b[(y2 * W + x) * 4]
            if (v1 > 128) == (v2 > 128) or abs(v1 - 128) < 50 or abs(v2 - 128) < 50: return -1
            if v1 > 128: n |= 1 << k
        return n


def grade(reg, qps=30):
    """O que estaria na tela em cada tique de 30 qps: o último quadro do Resolume chegado até ali."""
    if not reg: return []
    out, i, t = [], 0, reg[0][0]
    while t <= reg[-1][0]:
        while i + 1 < len(reg) and reg[i + 1][0] <= t: i += 1
        out.append((t, reg[i][1])); t += 1 / qps
    return out


def analisa(g, passo, N, dir=1):
    v = [x for x in g if x[1] >= 0]
    inval = len(g) - len(v)
    rep = pulo = tras = 0
    for a, b in zip(v, v[1:]):
        d = (b[1] - a[1]) * dir
        if d < -N / 2: d += N
        if d == 0: rep += 1
        elif d < 0: tras += 1
        elif d > passo + 0.5: pulo += 1
    return f'{len(g)} quadros a 30 qps; repetidos {rep}, pulados {pulo}, para trás {tras}, ilegíveis {inval}'


def taxa(reg):
    return round(len(reg) / max(0.001, reg[-1][0] - reg[0][0]), 1) if len(reg) > 1 else 0


def info(arq):
    """Quadros e qps pelo ffmpeg embarcado (não há ffprobe): duração × qps do cabeçalho."""
    import re, subprocess
    ff = os.path.join(AQUI, '..', 'ffmpeg', 'ffmpeg.exe')
    e = subprocess.run([ff, '-hide_banner', '-i', arq], capture_output=True, text=True, encoding='utf-8', errors='replace').stderr
    d = re.search(r'Duration: (\d+):(\d+):([\d.]+)', e); q = re.search(r'([\d.]+) fps', e)
    fps = float(q.group(1)) if q else 30.0
    dur = int(d.group(1)) * 3600 + int(d.group(2)) * 60 + float(d.group(3)) if d else 20.0
    return round(dur * fps), fps


def main():
    formatos = (sys.argv[1] if len(sys.argv) > 1 else 'h264-1080p30,pesado-hevc-4k30,intra-1080p30.proj,dxv-1080p30').split(',')
    os.makedirs(SAI, exist_ok=True)
    stamp = time.strftime('%Y-%m-%d-%H-%M'); arq_sai = os.path.join(SAI, f'resolume-{stamp}.txt'); linhas = []
    def diz(s):
        print(s, flush=True); linhas.append(s); open(arq_sai, 'w', encoding='utf-8').write('\n'.join(linhas) + '\n')
    prod = req('GET', '/product'); diz(f'# Resolume {prod.get("name")} {prod.get("major")}.{prod.get("minor")}.{prod.get("micro")} — mesmas cenas da estresse.mjs (12-34), {stamp}')
    diz('| resultado | cena | formato | medida | nota |'); diz('|---|---|---|---|---|')
    L = Leitor()
    for f in formatos:
        arq = next((os.path.join(CLIPES, f + e) for e in ('.mp4', '.mov', '.webm', '') if os.path.exists(os.path.join(CLIPES, f + e))), None)
        if not arq: diz(f'| — | — | {f} | arquivo não existe | |'); continue
        N, fps = info(arq); passo = fps / 30
        abre(arq); controle('playdirection', '>'); time.sleep(1.5)
        tr = transporte(); diz(f'| — | controles | {f} | {", ".join(sorted(tr.get("controls", {}).keys()))} | {N} quadros a {fps:g} qps |')
        # toca 12 s
        posicao(500); time.sleep(0.5); reg = L.grava(12)
        diz(f'| medida | toca 12 s | {f} | {analisa(grade(reg), passo, N)} | Resolume rende {taxa(reg)} quadros/s |')
        # emenda do loop, VOLTAS vezes
        P = tr.get('position', {}); dur = P.get('out') or P.get('max') or N / fps * 1000
        for v in range(VOLTAS):
            posicao(max(0, dur - 1500)); time.sleep(0.2); g = [x for x in grade(L.grava(3.5)) if x[1] >= 0]
            i0 = next((i for i in range(1, len(g)) if g[i][1] < g[i - 1][1] - N / 2), -1)
            if i0 < 0: diz(f'| medida | emenda do loop | {f} | não vi a volta em 3,5 s | |'); continue
            ult, pri = g[i0 - 1][1], g[i0][1]; rep = sum(1 for i in range(max(1, i0 - 5), min(len(g), i0 + 6)) if i != i0 and g[i][1] == g[i - 1][1])
            diz(f'| medida | emenda do loop | {f} | último antes {ult} de {N - 1}, primeiro depois {pri}; {(N - 1 - ult) + pri} quadro(s) perdido(s), {rep} repetido(s) em volta | volta {v + 1} |')
        # de trás para frente 6 s
        posicao(dur * 0.8); controle('playdirection', '<'); time.sleep(0.5); reg = L.grava(6)
        diz(f'| medida | de trás para frente 6 s | {f} | {analisa(grade(reg), passo, N, -1)} | |'); controle('playdirection', '>')
        # 2x
        try:
            controle('speed', 2.0); posicao(500); time.sleep(0.5); reg = L.grava(5)
            diz(f'| medida | velocidade 2× | {f} | {analisa(grade(reg), passo * 2, N)} | |')
        except Exception as e: diz(f'| — | velocidade 2× | {f} | não deu: {e} | |')
        finally:
            try: controle('speed', 1.0)
            except Exception: pass
        # disparo de novo 8x: quadros de 30 qps até aparecer o começo (≤ 1)
        ts = []
        for _ in range(8):
            posicao(dur * 0.5); time.sleep(0.4); req('POST', casa(1) + '/connect'); g = grade(L.grava(0.6))
            k = next((i for i, x in enumerate(g) if 0 <= x[1] <= 1 + passo), None); ts.append(k if k is not None else 'nunca')
        diz(f'| medida | disparo de novo (8×) | {f} | quadros de 30 qps até mostrar o começo: {", ".join(map(str, ts))} | |')
    # camadas: o clipe medido na camada de cima, os outros embaixo
    for n in (4, 8):
        try:
            while len(req('GET', '/composition')['layers']) < n: req('POST', '/composition/layers/add'); time.sleep(0.3)
            mix = ['pesado-h264-1080p30', 'pesado-h264-4k30', 'pesado-hevc-4k30', 'pesado-intra-1080p30.proj', 'h264-1080p30', 'h264-4k30', 'hevc-4k30', 'h264-1080p30']
            for l in range(1, n): abre(os.path.join(CLIPES, mix[l - 1] + '.mp4'), l)
            abre(os.path.join(CLIPES, 'h264-1080p30.mp4'), n); time.sleep(2); reg = L.grava(15)
            diz(f'| medida | {n} camadas de vídeo | h264-1080p30 por cima de {", ".join(mix[:n - 1])} | {analisa(grade(reg), 1, 600)} | Resolume rende {taxa(reg)} quadros/s |')
            for l in range(1, n + 1): req('POST', f'/composition/layers/{l}/clear')
        except Exception as e: diz(f'| — | {n} camadas | — | não deu: {e} | |')
    diz(f'\nsaída em {arq_sai}')


if __name__ == '__main__':
    import urllib.parse
    main()
