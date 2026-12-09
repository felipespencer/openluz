# 12-36: PP-MattingV2 (PaddleSeg, Apache 2.0) com entrada fixa 480x384 (largura x altura), o tamanho que o Medium do Resolume 7.29
# usa (o grafo do Resolume nao e usado: so o tamanho). Parte do nosso ppmattingv2-stdc1-human_512.onnx (paddle2onnx 1.3.1, no
# historico do git) e simplifica com onnxsim para um grafo estatico (tudo na placa pelo DirectML).
# O modulo de contexto do modelo faz media adaptativa (adaptive_avg_pool2d) do mapa de 1/64 para 2x2, 4x4 e 6x6; o paddle2onnx
# grava isso como AveragePool de janela fixa, calculada para 512 (mapa 8x8). Em 480x384 o mapa e 6x7 e a janela velha dava 1x1,
# 3x3 e 4x5 (a mascara mudava muito na camera). Aqui a janela e refeita pela mesma regra do paddle2onnx para o mapa novo:
# passo = floor(entrada / saida), janela = entrada - (saida - 1) * passo.
# Uso: py tools/modelos/ppmattingv2-fixo.py <ppmattingv2-stdc1-human_512.onnx> app/vendor/ppmattingv2/ppmattingv2-stdc1-human_480x384.onnx
import sys, onnx, collections
from onnx import shape_inference, helper
from onnxsim import simplify
src, dst = sys.argv[1], sys.argv[2]
W, H = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (480, 384)

def pools(model, shape):
    ms, ok = simplify(model, overwrite_input_shapes={'img': shape}); assert ok
    mi = shape_inference.infer_shapes(ms)
    vi = {v.name: [d.dim_value for d in v.type.tensor_type.shape.dim] for v in list(mi.graph.value_info) + list(mi.graph.input) + list(mi.graph.output)}
    return {n.name: (vi[n.input[0]], vi[n.output[0]]) for n in mi.graph.node if n.op_type == 'AveragePool'}

m = onnx.load(src)
p512, pnew = pools(m, [1, 3, 512, 512]), pools(m, [1, 3, H, W])
mudou = 0
for n in m.graph.node:
    if n.op_type != 'AveragePool' or n.name not in p512: continue
    at = {a.name: helper.get_attribute_value(a) for a in n.attribute}
    if 'pads' in at: continue                          # pooling comum (janela 3x3 passo 2 ou fixa): vale para qualquer tamanho
    (i5, o5), (iN, _) = p512[n.name], pnew[n.name]
    if i5[1] == 3: continue                            # reducao da imagem de entrada (1/2, 1/4): proporcional, fica
    alvo = o5[2:]                                      # quantas celulas a media adaptativa queria (2, 4 ou 6)
    st = [iN[2 + k] // alvo[k] for k in range(2)]; ks = [iN[2 + k] - (alvo[k] - 1) * st[k] for k in range(2)]
    for a in n.attribute:
        if a.name == 'kernel_shape': del a.ints[:]; a.ints.extend(ks)
        if a.name == 'strides': del a.ints[:]; a.ints.extend(st)
    print("media adaptativa", n.name, 'mapa', iN[2:], '->', alvo, 'janela', ks, 'passo', st); mudou += 1
assert mudou == 3, mudou
ms, ok = simplify(m, overwrite_input_shapes={'img': [1, 3, H, W]}); assert ok, 'simplify falhou'
for d, v in zip(ms.graph.output[0].type.tensor_type.shape.dim, [1, 1, H, W]): d.ClearField('dim_param'); d.dim_value = v
onnx.save(ms, dst)
print('ok', dst, 'nos', len(ms.graph.node), dict(collections.Counter(n.op_type for n in ms.graph.node).most_common(6)))
