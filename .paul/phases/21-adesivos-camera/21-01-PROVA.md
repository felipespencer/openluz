# 21-01 — Prova dos pontos do rosto e da mão

Medido em 2026-12-11 no PC do Felipe (RTX 2070 SUPER), fora do programa, com `tools/adesivos/prova-pontos.py`.

**Vídeo de prova:** "Alphabets - Ghanaian Sign Language" (Wikimedia Commons, Uprising Man, **CC0**), 1920×1080 30 qps,
reduzido a 640×360 como o quadro que o Seguir rosto manda ao detector. 900 quadros (30 s): rosto o tempo todo,
mãos subindo, descendo, de frente, de lado e na frente da boca. Fica fora do git (pasta de rascunho).

**Modelos:**

| para | modelo | licença | tamanho | já no instalador? |
|---|---|---|---|---|
| rosto + 5 pontos | YuNet 2023mar (OpenCV Zoo) | MIT | 0,2 MB | sim (Seguir rosto); hoje só lemos a caixa |
| palma da mão | palm_detection_mediapipe_2023feb (OpenCV Zoo, do MediaPipe) | Apache-2.0 | 3,9 MB | não |
| 21 pontos da mão + esquerda/direita | handpose_estimation_mediapipe_2023feb (OpenCV Zoo) | Apache-2.0 | 4,1 MB | não |

Os três rodam no onnxruntime com DirectML, o mesmo caminho do `face-native.js` (processo separado, placa).

## Resultado

| | placa (DirectML) | processador (2 fios) |
|---|---|---|
| rosto + 5 pontos | 2,9 ms (95 %: 3,3) | 7,5 ms |
| detector de palma | 1,9 ms | 8,2 ms |
| 21 pontos de cada mão | 1,6 ms (95 %: 3,0) | 3,4 ms |
| **total por quadro (rosto + mãos)** | **6,4 ms → 157 por segundo** | **19,3 ms → 52 por segundo** |

| achou | |
|---|---|
| rosto | 900 de 900 quadros |
| alguma mão | 795 de 900 (as que faltam são quadros com a mão abaixada, fora da imagem ou passando de lado rápido) |
| duas mãos | 16 (o vídeo quase sempre tem uma mão só levantada) |

| tremida (desvio em relação à média de 5 quadros, px em 640×360) | |
|---|---|
| 5 pontos do rosto, crus | 0,46 px |
| 5 pontos do rosto com o filtro 1€ | 0,14 px |
| mão, pulso e ponta do indicador, crus | 3,2 px — inclui o movimento rápido da sinalização (letras a cada ~1 s), não só tremida; o 1€ entra também na mão |

Conferido a olho em 4 quadros (60, 300, 540, 750): olhos, nariz e cantos da boca no lugar; 21 pontos em cima dos dedos e
da palma, inclusive com a mão na frente da boca.

## Leitura

- **AC-1 aprovado:** o rosto já está pronto: o YuNet do Seguir rosto calcula os 5 pontos, é só passar a ler. 2,9 ms; com o
  1€ fica parado (0,14 px).
- **AC-2 aprovado:** mão a 3,5 ms por quadro na placa; rosto + mãos juntos a 157 por segundo na placa e 52 no processador:
  folga para a câmera a 30 ou 60 qps, mesmo sem placa.
- **Escolha:** os dois modelos de mão do OpenCV Zoo em ONNX, no mesmo processo nativo do rosto (onnxruntime-node que já vai
  no instalador). O MediaPipe "de verdade" (tasks-vision, WASM no navegador) foi descartado por: rodaria na página do
  programa, competindo com o motor; traria outro motor de IA; e o ONNX já dá os mesmos pontos (é o mesmo modelo convertido).
  Acrescenta 8 MB ao instalador.
- **Para o 21-02:** o detector de palma pode rodar só quando se perde a mão (depois se segue pelos 21 pontos do quadro
  anterior, como o MediaPipe faz), o que baixa ainda mais o custo. "Olho esquerdo/direito" e "mão esquerda/direita" são da
  pessoa; na câmera espelhada isso troca de lado, e a interface tem de mostrar do jeito que ele vê.

## Desvios do plano

- A prova é `prova-pontos.py` (Python), não `.mjs`: os recortes girados da mão precisam do OpenCV, e o onnxruntime com
  DirectML do Python usa a mesma placa e o mesmo caminho que o onnxruntime-node. O código do 21-02 vai ser em JS, no
  `face-native.js`.
- O ambiente Python da prova (onnxruntime-directml, opencv) ficou na pasta de rascunho, fora do projeto.
