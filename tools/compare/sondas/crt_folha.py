# Folha lado a lado do CRT para o checkpoint do 02-11: Resolume | OpenLuz, a tela inteira reduzida e um recorte ampliado 3×.
# Uso: py tools/compare/sondas/crt_folha.py [saída.png]
import os, sys
from PIL import Image, ImageDraw, ImageFont
AQUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF = os.path.join(AQUI, 'saida', 'ref', 'CRT-cheia'); CONF = os.path.join(AQUI, 'saida', 'conf', 'CRT')
CASOS = ['padrao', 'Bloom_Amount_0', 'Bloom_Width_300', 'Bloom_Height_300', 'Spread_0', 'Brightness_100', 'Vignette_50', 'Columns_40_Rows_20' if os.path.exists(os.path.join(REF, 'Columns_40_Rows_20.png')) else 'x_Columns_40_Rows_20', 'Between_Slots_0', 'Fisheye_100']
LW, LH, Z, CW, CH = 480, 270, 3, 160, 90
try: F = ImageFont.truetype('arial.ttf', 18)
except Exception: F = ImageFont.load_default()
linhas = []
for c in CASOS:
    r, o = os.path.join(REF, c + '.png'), os.path.join(CONF, c + '.openluz.png')
    if not (os.path.exists(r) and os.path.exists(o)): print('falta', c); continue
    linhas.append((c, Image.open(r).convert('RGB'), Image.open(o).convert('RGB')))
W = 2 * LW + 2 * CW * Z + 50; H = len(linhas) * (max(LH, CH * Z) + 34) + 40
folha = Image.new('RGB', (W, H), (24, 24, 24)); d = ImageDraw.Draw(folha)
for i, t in enumerate(('Resolume', 'OpenLuz', 'Resolume (3×)', 'OpenLuz (3×)')):
    d.text(([0, LW + 10, 2 * LW + 20, 2 * LW + CW * Z + 30][i] + 6, 8), t, fill=(240, 240, 240), font=F)
y = 40
for c, r, o in linhas:
    d.text((6, y), c.replace('_', ' '), fill=(255, 210, 120), font=F); y += 26
    box = (900, 480, 900 + CW, 480 + CH)
    folha.paste(r.resize((LW, LH), Image.LANCZOS), (0, y)); folha.paste(o.resize((LW, LH), Image.LANCZOS), (LW + 10, y))
    folha.paste(r.crop(box).resize((CW * Z, CH * Z), Image.NEAREST), (2 * LW + 20, y)); folha.paste(o.crop(box).resize((CW * Z, CH * Z), Image.NEAREST), (2 * LW + CW * Z + 30, y))
    y += max(LH, CH * Z) + 8
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(AQUI, 'saida', 'crt-02-11-folha.png')
folha.save(out); print(out, folha.size)
