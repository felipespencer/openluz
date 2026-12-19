# 12-41 — RVM no DirectML (fechado em 2026-12-18; braços medidos à noite, ver o fim)

Script: `tools/compare/br-dml.mjs` (onnxruntime-node em DirectML, como o seg-native.js), análise `br-dml-mede.py` (régua do 12-39). RTX 2070 SUPER, nada mais aberto, RAM livre 21 GB. Vídeo: camera.mp4 (540 quadros, sem braços).

## AC-1 — DirectML calcula certo
RVM 960×544 ratio 0,5, DML × CPU (mesma entrada): diferença máxima 1/255, 0,0001% dos pixels diferem, nenhum quadro chapado. **DML correto, sem erro silencioso.**

## AC-2 — Velocidade (ms por quadro, só o modelo; média / p95, p95 inclui aquecimento)
| | DML | CPU |
|---|---|---|
| RVM 960×544 ratio 0,5 (como a Alta da beta.8) | 33,7 / 78 | 89,3 / 168 |
| RVM 640×384 ratio 0,5 (reserva WebGPU) | 23,2 / 74 | |
| PP-MattingV2 480×384 na caixa do YOLOX | 20,3 / 71 (+ YOLOX 15,9 a cada 4 quadros) | |

Média estável depois do aquecimento: RVM 960×544 cai para ≈22–25 ms. Cabe em 30 qps só se a composição couber nos ~8 ms que sobram; não medido com o OpenLuz rodando.

## Cadeira e piscar (camera.mp4, mesma régua do 12-39; modelo cru, sem a limpeza do programa)
| | cadeira média / pior | piscas/100 px/s na borda (parado / mexendo) |
|---|---|---|
| RVM 960×544 DML | 3,8% / 8% | 2,13 / 2,26 |
| RVM 640×384 DML | 9,6% / 35% | 2,27 / 2,45 |
| PP-MattingV2 cru na caixa (DML) | 41,9% / 71% | 21,7 / 25,8 |
| OpenLuz Média (programa inteiro, do 12-39) | 67,5% / 71% | 6,59 / 9,23 |

O PP-MattingV2 cru não é o que o programa entrega (a limpeza fecha buracos e suaviza); a linha do programa é a da Média. Ressalva: o vídeo não tem braços.

## AC-3 — Braços: NÃO MEDIDO
O Felipe preferiu fechar só com o camera.mp4 ("usa o camera.mp4 mesmo"). O vídeo tem cabeça e tronco, quase sem braço; nada aqui diz se o RVM pega braços e mãos perto da borda. A bancada de 2026-10-30 (8 quadros com braços levantados) o pôs atrás do PP-MattingV2 em distância do Resolume (11,3 contra 8,6/255), e a distância do Resolume não foi medida neste plano.

## AC-4 — Recomendação
**Vale só como opção, não como padrão.** O RVM roda certo no DirectML, sem erro, pega 4–10% da cadeira contra 67,5% da Média e pisca 3 a 4 vezes menos na borda, ao custo de ~14 ms a mais por quadro (960×544). Mas o projeto manda ficar igual ao Resolume, e o RVM já perdeu nessa régua; sem o teste dos braços não dá para trocar a Média/Alta. Se o Felipe quiser, o passo seguinte é uma opção "RVM" no Remove BG do Windows (o modelo e o código de WebGPU já estão no programa), com a gravação de braços feita depois. Nada foi mudado em app/.

## Correção do Felipe (2026-12-18)
"Não tem que ser igual ao Resolume, tem que ser melhor." A objeção "o RVM fica mais longe do Resolume" deixa de valer como critério. Com isso, a única pendência antes de propor o RVM como padrão da Média/Alta no Windows é o teste com braços (e o custo em qps com a composição rodando).

## AC-3 refeito — vídeo com braços (Felipe gravou, Câmera do Windows, 10,3 s, 1920×1080, 309 quadros)
Arquivo: Imagens\Camera Roll\WIN_20261218_22_39_46_Pro.mp4 (cópia em saida/br41/bracos.mp4). Mãos abertas bem perto da câmera, braços mexendo; a câmera NÃO é a mesma do camera.mp4 (cadeira.json não vale), então cadeira não foi medida aqui. Script: br-bracos.py.

| | RVM 960×544 | RVM 640×384 | PP-MattingV2 cru (caixa YOLOX) |
|---|---|---|---|
| ms/quadro DML (média / p95) | 40,3 / 102 | 29,7 / 86 | 24,9 / 89 |
| área média da máscara | 26,8% | 26,7% | 26,9% |
| pixels soltos fora do maior bloco, por quadro | 7 | | 123 |
| quadros sem pessoa | 0 | 0 | 0 |

IoU RVM × PP-MattingV2: média 0,947, pior 0,804 (quadros 152–157, mãos abertas encostando na borda direita). Olhando a folha desses 6 quadros: o RVM pega os cinco dedos de cada mão e o antebraço com borda suave; o PP-MattingV2 cru perde a borda direita da mão (corte reto na caixa do detector) e deixa pedaços soltos no fundo (canto superior direito e esquerdo). Ressalva: é o modelo cru; no programa a limpeza (filtrar pontinhos, fechar buracos) tira parte dos pedaços soltos, e o corte da caixa é a mesma lógica do programa (segment.js caixa()).

**Veredito com braços:** o RVM não perde braço nem dedo neste vídeo e é mais limpo; custo 40 ms (960×544) ou 30 ms (640×384) contra 25 ms. Piscar e cadeira com este vídeo não foram medidos. Com a meta "melhor que o Resolume" (2026-12-18), o RVM é candidato forte a padrão da Média/Alta no Windows, faltando só medir 30 qps com a composição rodando.
