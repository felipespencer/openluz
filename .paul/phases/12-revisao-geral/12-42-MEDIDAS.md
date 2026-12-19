# 12-42 — RVM como padrão da Média e Alta no Windows (medido em 2026-12-18)

Versão dev (porta 9333), nativo DirectML, projetores ligados, Felipe presente com o monitor coberto (autorizou). Clipe: saida/br41/bracos.mp4 (vídeo de arquivo, 1080p), `br-etapas.mjs`.

## Resultado com o que ficou no código (Média e Alta = RVM 640×384, ratio 0,5, quadro inteiro)
| | máscaras em 6 s | qps de saída | modelo | limpeza | atraso da imagem (le→tela) |
|---|---|---|---|---|---|
| Média | 172 | 30,0 | 17,0 ms | 15,0 ms | 66,7 ms (2 quadros) |
| Alta | 169 | 30,0 | 17,3 ms | 14,7 ms | 66,7 ms (2 quadros) |
Antes (PP-MattingV2, 12-38, arquivo): 30,0 qps, atraso 33–67 ms conforme a abertura. Igual ou quase.

## O que NÃO coube: tamanho maior na Alta
Mesma bancada, só mudando o tamanho da Alta (`seg.nat.rvm[2]`):
| tamanho | modelo | limpeza | atraso | máscaras/6 s |
|---|---|---|---|---|
| 640×384 | 17 ms | 15 ms | 67 ms | 170 |
| 672×384, 640×416, 704×384, 768×448, 800×448 | 58–64 ms | 60–66 ms | 167–200 ms | 88–97 |
| 960×544 | 69 ms | 72 ms | 232 ms | 79 |
Qualquer tamanho diferente de 640×384 cai num degrau de ~4× em modelo E limpeza (não é o limite de 1 MiB: 672×384 tem 1,03 MB e também caiu). Fora do programa (12-41) o RVM roda 960×544 em ~22–25 ms, igual ao 640×384. `enableMemPattern:false` não resolveu (revertido). Causa não achada; o tamanho 640×384 ficou nas duas qualidades e o degrau fica como pendência (Alta maior).
Custo de ficar em 640×384 (offline, vídeo com braços): IoU 0,967 contra 960×544, mesmos 7 px soltos por quadro; em 3 quadros uma franja escura da cadeira junto ao braço direito que o 960×544 não tem.

## Baterias
`tools/nativos-check.mjs`: 9 verificações, 0 falha (máscaras com o nativo, só com a reserva WebGPU, nativo morto e refeito, webcam, sem exceção).
Não rodadas: as baterias que mostram imagem em tela cheia nos monitores (epilepsia) e a medida com a câmera USB real (CAM=1).

## Falta
AC-5: o Felipe ver na câmera dele, com a cadeira e os braços.
