---
phase: 12-revisao-geral
plan: 42
completed: 2026-12-18
---
# 12-42 SUMMARY
Média e Alta do Remove BG no Windows (DirectML) agora usam o RVM, 640×384, ratio 0,5, quadro inteiro, memória recorrente por efeito (segment.js kindOf/nat; seg-native.js aquecimento e memória por tamanho). 30 qps, atraso 2 quadros, modelo 17 ms; nativos-check 9/9. Felipe aprovou ("muito bom") e usou em 4K. Tamanhos maiores caem num degrau de ~60 ms (causa não achada, pendência). Só local, sem commit. PP-MattingV2 e YOLOX seguem no código para voltar atrás. 12-42-MEDIDAS.md.
