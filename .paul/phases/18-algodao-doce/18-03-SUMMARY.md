---
phase: 18-algodao-doce
plan: 03
subsystem: interface, câmera
provides:
  - botões T Texto e ◉ Câmera (clique e arrasto)
  - Espelhar e Cortar da câmera (nos dois modos)
key-files:
  modified: [app/index.html, app/app.js, app/panels.js, app/engine.js, app/clips.js, app/style.css, tools/algodao-check.mjs]
completed: 2026-12-03
description: "T Texto e ◉ Câmera na barra; Espelhar e Cortar no painel do clipe da câmera"
type: Summary
about: "OpenLuz"
---

# Phase 18 Plan 03: Texto, Câmera, Espelhar e Cortar Summary

**Na barra, T Texto e ◉ Câmera põem o clipe na 1ª casa vazia da camada selecionada, já no ar (ou na casa onde o botão é solto). A câmera ganhou Espelhar e Cortar, salvos na composição e no Ctrl+Z.**

| Criterion | Status | Notes |
|-----------|--------|-------|
| AC-1: Clique | Pass | Texto abre o ✎ Editar texto; Câmera pergunta qual (do PC e Celular) e abre o painel Clipe |
| AC-2: Arrasto | Pass | Arrasto real do botão até a casa |
| AC-3: Espelhar e Cortar | Pass | cropOf com corte e espelho (uSrc de trás para a frente); salvos na composição |
| AC-4: Regressão | Pass | algodao-check 30/30, selftest 75/75; camera-check não rodou (HDMI USB Camera desligada) |

Decisão: os controles do texto são os do ✎ Editar texto que já existe, e os da câmera e o Transformar são os do painel Clipe, em vez de um painel paralelo.
Aprovado pelo Felipe em 2026-12-03 ("ok").
