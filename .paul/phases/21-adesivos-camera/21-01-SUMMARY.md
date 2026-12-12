---
phase: 21-adesivos-camera
plan: 01
completed: 2026-12-11
type: Summary
about: "OpenLuz"
---

# 21-01 — Prova dos detectores e maquete dos adesivos: FECHADO

**Aprovado pelo Felipe em 2026-12-11: "aprovado, como efeito".**

## Feito

| AC | resultado |
|---|---|
| AC-1 rosto | YuNet do Seguir rosto já calcula 5 pontos (olhos, nariz, cantos da boca): 2,9 ms na placa, 900/900 quadros, tremida 0,14 px com 1€ |
| AC-2 mão | palma + 21 pontos (OpenCV Zoo, MediaPipe em ONNX, Apache-2.0, 8 MB): 3,5 ms na placa; rosto + mãos 157/s na placa, 52/s no processador |
| AC-3 maquete | `adesivos-camera-mockup.html`: lista com arrastar, Exemplos, + PNG, preso em (8 lugares), tamanho/posição/giro/opacidade, gira junto, se perder o ponto; `tools/adesivos/maquete-check.mjs` 21/21 por CDP com mouse real |
| AC-4 aprovação | aprovado; **mora como efeito** (funciona em qualquer imagem: câmera, vídeo, celular) |

Detalhes em `21-01-PROVA.md`. Commit 9413926 (só local).

## Desvios

- Prova em Python (`tools/adesivos/prova-pontos.py`), não `.mjs`: os recortes girados da mão pedem OpenCV; o
  onnxruntime-directml do Python usa a mesma placa e caminho do onnxruntime-node. O código do programa será JS.
- Chapéu de exemplo baixado de 0,95 para 0,85 depois da foto da maquete (flutuava acima do cabelo).

## Para o 21-02

- Efeito "Adesivos": detecção na entrada do efeito (como o Background Removal lê o quadro), no processo nativo do rosto
  estendido com as mãos; desenho dos PNGs numa passada própria do motor (como a malha do Sphere); painel com linha própria
  (como a LUT).
- Palma só quando perde a mão; depois segue pelos 21 pontos do quadro anterior.
- "Esquerdo/direito" é da pessoa; imagem espelhada troca o lado.
