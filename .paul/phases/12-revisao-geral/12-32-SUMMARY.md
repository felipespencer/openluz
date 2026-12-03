---
phase: 12-revisao-geral
plan: 32
status: complete
approved: 2026-12-03 ("continua")
---

# 12-32 — Destino do Autopilot igual no botão direito e no painel

## O que foi feito
- Botão direito do clipe: "Alvo (autopilot)" virou "Destino (autopilot)", com as opções na ordem do painel: Seguir a camada,
  Próximo, Anterior, Ao acaso, Casa específica…, Parar. "Casa específica…" marca o destino e abre o painel do clipe com Camada e Coluna.
- "Como a camada" virou "Seguir a camada" no Destino do clipe (select e dicas). O valor salvo continua 'layer'.
  Mistura e Transição do clipe mantêm "Como a camada" (outro sentido).
- Nova bateria `tools/destino-check.mjs` (botão direito e cliques reais por CDP).

## Resultados
| Bateria | Resultado |
|---|---|
| destino-check | 4/4 |
| autopilot-segundos | 13/13 |
| autopilot-varios | 12/12 |

## Aprovação
Felipe: "continua" (2026-12-03), depois de ver a versão de teste.
