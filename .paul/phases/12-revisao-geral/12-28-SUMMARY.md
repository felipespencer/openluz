---
phase: 12-revisao-geral
plan: 28
type: Summary
completed: 2026-11-30
about: "OpenLuz"
description: "Controle da câmera: resolução, quadros/s e ajustes do aparelho"
---

# 12-28: controle da câmera

Fechado em 2026-11-30 com "aprovado" do Felipe no programa (versão de teste). Só local, sem commit e sem beta.

## Causa
`cameraClip` pedia só o deviceId; a HDMI USB Camera (32e4:3415), que dá até 3840×2160 a 60 qps, abria em 640×480.

## Entregue
- `app/camera.js`: formato por `applyConstraints` (ideal, resizeMode none), leitura do que chega, ajustes do aparelho
  (brilho, contraste, saturação, nitidez, zoom, exposição e balanço de branco auto/manual, tempo, compensação, temperatura),
  padrão de fábrica, troca de aparelho sem refazer o clipe, lembrado por câmera (localStorage) e salvo na composição (`o.cam`)
- Câmera nova abre em 1920×1080 a 30 qps (ou o lembrado)
- Painel Clipe: Formato (Câmera, Resolução, Quadros/s, Chegando em amarelo se difere), Imagem com "padrão ↺", Exposição e cor;
  só o que o aparelho tem; celular continua como antes
- `tools/camera-check.mjs` 13/13; selftest 75 (expectativa do Add a 50 % ajustada à mistura do 12-27), rosto, webcam, ui,
  salvar, undo aprovadas

## Desvios
- A lista de resoluções é a dos tamanhos comuns até o máximo do aparelho (não sondada uma a uma: sondar trocaria a imagem no
  ar); "Chegando" mostra quando o aparelho não deu o pedido
- Exposição/balanço manual só pegam com o valor junto: o atual é mandado
- "Zoom" da câmera virou "Zoom da câmera" (conflito com o Zoom do Seguir rosto na bateria)

## Fica para o 12-29
- Formato das saídas (projetores, webcam virtual, REC; transmissão reservada): maquete feita, sem o aprovado
