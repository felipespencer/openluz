# 12-36: lê os presets do Background Removal pela API REST do Resolume (mesmo jeito do strokes_presets.py): põe o efeito com
# cada preset numa posição a mais da camada 1, copia os valores e tira de novo. Sai em tools/compare/saida/br36/presets-729.json.
# Uso: py tools/compare/sondas/br_presets.py
import json, os, time, urllib.parse

from strokes_lib import req

SAIDA = os.path.join(os.path.dirname(__file__), '..', 'saida', 'br36')
NOME = 'Background Removal'
INTERNO = 'BackgroundRemoval'   # nome que o efeito ganha na camada; pelo idstring a API responde 412, pelo nome com %20 entra
E = [e for e in req('GET', '/effects')['video'] if e['name'] == NOME][0]
nomes = [p['name'] for p in E['presets']]
out = {}
for n in nomes:
    antes = len(req('GET', '/composition/layers/1')['video']['effects'])
    req('POST', '/composition/layers/1/effects/video/add', ('effect:///video/' + urllib.parse.quote(NOME) + '/' + urllib.parse.quote(n)).encode(), texto=True)
    time.sleep(0.8)
    fx = req('GET', '/composition/layers/1')['video']['effects']
    if len(fx) != antes + 1 or fx[-1]['name'] not in (NOME, INTERNO): print('não entrou:', n); continue
    out[n] = {k: v.get('value') for k, v in fx[-1]['params'].items() if 'value' in v}
    req('DELETE', f'/composition/layers/1/effects/video/{len(fx) - 1}')
    time.sleep(0.4)
json.dump(out, open(os.path.join(SAIDA, 'presets-729.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
for n, v in out.items(): print(n, {k: (round(x, 3) if isinstance(x, float) else x) for k, x in v.items() if k != 'Opacity'})
