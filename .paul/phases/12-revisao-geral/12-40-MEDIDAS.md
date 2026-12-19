# 12-40 — RVM no camera.mp4 do 12-39 (medido em 2026-12-18)

Mesmo vídeo (540 quadros, 1280×720, só cabeça e tronco, cadeira atrás) e mesma régua do `br-camera.py` (cópia `br-rvm-mede.py` apontando para `saida/br40`). Os números do OpenLuz batem com os do 12-39.

| | cadeira média | pior quadro | piscas/100 px/s na borda (parado / mexendo) | meio-tom |
|---|---|---|---|---|
| **RVM** (mobilenetv3 fp32, ratio 0,25) | **7,3%** | **23%** | **2,64 / 2,94** | 1,1% |
| OpenLuz Baixa | 85,0% | 91% | 33,12 / 30,79 | |
| OpenLuz Média | 67,5% | 71% | 6,59 / 9,23 | 4,0% |
| OpenLuz Alta | 67,6% | 71% | 0,86 / 4,50 | |

Conferência de que o RVM não ganha cortando a pessoa: área de máscara 6,8% do quadro contra 7,9% (Média/Alta); IoU com a Média 0,82; só o RVM tem 0,2% do quadro, só o OpenLuz tem 1,2% (a cadeira).

- Custo: 49 ms/quadro em CPU (≈20 qps) a 1280×720, ratio 0,25, sem GPU. 540 quadros em 35 s.
- Licença: código e modelo no repositório PeterL1n/RobustVideoMatting são GPL-3.0 (LICENSE lido), a mesma do OpenLuz.
- Modelo: rvm_mobilenetv3_fp32.onnx, 15 MB; entradas src, r1i–r4i (estado recorrente), downsample_ratio; saídas fgr, pha, r1o–r4o.
- Limites: vídeo com poucos braços (só cabeça e tronco) e fundo parado; não prova nada sobre braços, projetor em pé nem Resolume. Não testado em onnxruntime-web/WebGPU (WebGPU já calculou errado em silêncio com outros modelos: se portar, comparar GPU×CPU quadro a quadro).
- Folha: `tools/compare/saida/br40/folha-rvm.png` (não aberta em tela).

## Veredito
Neste vídeo o RVM é muito melhor que o PP-MattingV2 do OpenLuz nas duas queixas: pega 7% da cadeira (contra 68–85%) e pisca 2,6–2,9 na borda (Média 6,6–9,2; Alta 0,9–4,5, mas a Alta pisca mais mexendo). Próxima ação sugerida, se o Felipe quiser retomar o recorte: gravar 8–10 s de câmera com braços e poses (como na bancada de poses) e rodar RVM × PP-MattingV2 × MODNet nela, antes de qualquer porte.
