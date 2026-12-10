# 12-36: rajada RGBA da saída do Resolume pelo Spout (192×108, os 4 canais; o A é a máscara no modo Alpha).
# Igual ao capture-burst.py, mas guarda cor e alfa: [N,108,192,4] em .npy e os instantes (ms) num .json ao lado.
# Uso: py tools/compare/capture-rgba.py <saida.npy> <segundos>
import array, json, os, sys, time
import numpy as np
import SpoutGL
from PIL import Image

GL_RGBA = 0x1908
NOME = 'Arena - Screen 1'
ABS = os.environ.get('ABS') == '1'
TW, TH = (int(v) for v in os.environ.get('TAM', '192x108').split('x'))   # 12-39: TAM=384x216 para ver detalhe (padrão 192×108)   # 12-37: instantes absolutos (ms desde 1970), para comparar rajadas diferentes

def rajada(segundos, nome=NOME):
    with SpoutGL.SpoutReceiver() as r:
        r.createOpenGL()
        if nome not in (r.getSenderList() or []): sys.exit(f'sem o remetente Spout "{nome}"')
        r.setReceiverName(nome)
        buf, quadros, ts, t0 = None, [], [], None; fim = time.time() + segundos + 10
        while time.time() < fim:
            ok = r.receiveImage(buf, GL_RGBA, False, 0)
            if r.isUpdated():
                buf = array.array('B', bytes(r.getSenderWidth() * r.getSenderHeight() * 4)); continue
            if buf is not None and ok and r.isFrameNew():
                if t0 is None: t0 = time.time()
                if time.time() - t0 > segundos: break
                img = np.frombuffer(buf, np.uint8).reshape(r.getSenderHeight(), r.getSenderWidth(), 4)
                quadros.append(np.asarray(Image.fromarray(np.ascontiguousarray(img)).resize((TW, TH), Image.BILINEAR), dtype=np.uint8))
                ts.append(round((time.time() if ABS else time.time() - t0) * 1000, 1))
            r.waitFrameSync(nome, 100)
        return np.stack(quadros), ts

if __name__ == '__main__':
    out, seg = sys.argv[1], float(sys.argv[2])
    q, ts = rajada(seg)
    np.save(out, q); json.dump(ts, open(out.replace('.npy', '.json'), 'w'))
    print(q.shape, round(len(ts) / max(0.001, (ts[-1] - ts[0]) / 1000), 1), 'quadros/s')
