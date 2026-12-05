# Lado do OpenLuz da sonda crt_celula.py: os mesmos casos, fotografados no OpenLuz de desenvolvimento (porta 9333) pelo strokes_o.mjs,
# e a tabela com o medidor crt_mede.py dos dois lados.
# Uso: py tools/compare/sondas/crt_celula_o.py [filtro] [--so-mede]
import os, shutil, subprocess, sys
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI); sys.path.insert(0, os.path.dirname(AQUI))
import crt_celula_casos as C
import crt_mede as M
LUZ = '--luz' in sys.argv
SON = os.path.join(os.path.dirname(AQUI), 'saida', 'sonda_crt_luz' if LUZ else 'sonda_crt')
STK = os.path.join(os.path.dirname(AQUI), 'saida', 'stk')
CASOS = C.CASOS_LUZ if LUZ else C.CASOS
args = [a for a in sys.argv[1:] if not a.startswith('--')]
filtro = args[0] if args else ''
so_mede = '--so-mede' in sys.argv
CAMPOS = ('passo_col', 'passo_fil', 'fase_R', 'fase_G', 'fase_B', 'larg_R', 'larg_G', 'larg_B', 'escuro_fil', 'brilho')
for nome, caso in CASOS:
    rot = C.rotulo(nome, caso)
    if filtro and filtro not in rot: continue
    ref = os.path.join(SON, rot + '.png'); nosso = os.path.join(SON, rot + '.openluz.png')
    if not os.path.exists(ref): continue
    if not so_mede:
        vals = [f'{k}={v}' for k, v in caso.items()]
        subprocess.run(['node', os.path.join(AQUI, 'strokes_o.mjs'), 'crt_' + rot, os.path.join(SON, nome + '.png'), *vals, '--efeito', 'CRT', '--n', '1', '--espera', '20'], check=True, capture_output=True)
        shutil.copy(os.path.join(STK, f'O-crt_{rot}-0.png'), nosso)
    a, b = M.mede(ref), M.mede(nosso)
    print(rot)
    print('   ' + '  '.join(f'{k}={a[k]}/{b.get(k)}' for k in CAMPOS if k in a))
