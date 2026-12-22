---
phase: 16-conector-ias
plan: 05
subsystem: conector
tags: [mcp, ia, grade, clipe]
provides:
  - 18 ferramentas novas do conector: camadas, colunas, decks, grupos, ajustar_clipe, mover/copiar/limpar casa
  - estado com decks, grupos e propriedades do clipe
key-files:
  modified: [app/mcp.js, app/app.js, tools/mcp-check.mjs]
started: 2026-12-22
completed: 2026-12-22
description: "Conector MCP com controle da grade e do clipe (parte 1 do controle total); aprovado pelo Felipe"
type: Summary
about: "OpenLuz"
---

# Fase 16 Plano 05: controle total, parte 1 (grade e clipe) — resumo

**Felipe: "aprovado" em 2026-12-22.**

| AC | Resultado |
|---|---|
| AC-1 camadas e colunas | criar, renomear, duplicar, apagar camada; criar, duplicar, apagar coluna; Ctrl+Z volta |
| AC-2 decks e grupos | criar, trocar, renomear, duplicar, apagar deck; criar grupo com várias camadas, tirar do grupo |
| AC-3 propriedades do clipe | ajustar_clipe: velocidade, loop (loop, vai_e_volta, ao_acaso, uma_vez, uma_vez_e_some), direção, pausa, entrada/saída, x, y, escala, giro, opacidade, volume, mudo; muda no ar |
| AC-4 casas | mover_clipe, copiar_clipe, limpar_casa |
| AC-5 nada quebra | mcp-check 36/36, ui-check 18/18; "só ver" recusa |

## Desvio

O servidor MCP não confere mínimo e máximo do esquema: velocidade 99 passou e quebrou o vídeo. A faixa agora é conferida dentro do ajustar_clipe.

## Observação

No modo vai e volta o próprio tocador inverte a direção, então `estado` pode mostrar "frente" logo depois de pedir "tras".
