# Compara duas saídas do confere.mjs do CRT caso a caso (por pixel / de longe). Uso: py crt_dif.py antes.txt depois.txt [limiar]
import re, sys
def le(f):
    d = {}
    for l in open(f, encoding='utf-8-sig'):
        m = re.match(r'(\S+)\s+média\s+([\d.]+).*de longe\s+([\d.]+)', l)
        if m: d[m[1]] = (float(m[2]), float(m[3]))
    return d
a, b = le(sys.argv[1]), le(sys.argv[2]); lim = float(sys.argv[3]) if len(sys.argv) > 3 else 0.3
for k in a:
    if k in b and (abs(a[k][1] - b[k][1]) > lim or abs(a[k][0] - b[k][0]) > 2 * lim):
        print(f'{k:46s} {a[k][0]:6.2f}/{a[k][1]:6.2f} -> {b[k][0]:6.2f}/{b[k][1]:6.2f}  {"melhor" if sum(b[k]) < sum(a[k]) else "PIOR"}')
print('média', round(sum(v[0] for v in a.values()) / len(a), 2), round(sum(v[1] for v in a.values()) / len(a), 2), '->', round(sum(v[0] for v in b.values()) / len(b), 2), round(sum(v[1] for v in b.values()) / len(b), 2))
print('piores de longe:', [(k, v[1]) for k, v in sorted(b.items(), key=lambda x: -x[1][1])[:6]])
