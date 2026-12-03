---
phase: 18-algodao-doce
plan: 02
subsystem: desempenho, interface
tags: [electron, memória, modo leve]
provides:
  - modo Algodão-doce (--algodao) no mesmo programa, atalho no instalador
  - recorte de fundo sob demanda também no modo normal
key-files:
  created: [tools/algodao-check.mjs]
  modified: [main.js, build/installer.nsh, app/preload.js, app/app.js, app/engine.js, app/effects.js, app/browser.js, app/panels.js, app/style.css, tools/algodao-medir.mjs]
completed: 2026-12-03
description: "Algodão-doce: 766 MB com 2 projetores (normal agora 799, era 1.348); avisos, 4 camadas, efeitos leves, Prévia desligada, Ctrl+Z 3, Reabrir no outro modo"
type: Summary
about: "OpenLuz"
---

# Phase 18 Plan 02: Modo Algodão-doce Summary

**O atalho "OpenLuz Algodão-doce" abre o mesmo programa no modo leve: 766 MB com os 2 projetores a 60 qps. O modo normal também caiu de 1.348 para 799 MB, porque o recorte de fundo só sobe quando alguém usa o Background Removal.**

## Acceptance Criteria Results

| Criterion | Status | Notes |
|-----------|--------|-------|
| AC-1: Entrar e sair | Pass | Selo rosa na barra; OpenLuz › Reabrir no modo normal / no Algodão-doce salva, reabre e reabre a mesma composição |
| AC-2: Leve | Pass | 766 MB (753 com câmera) ≤ 820; motor 30, saídas 60/60; recorte nunca sobe |
| AC-3: Avisos | Pass | Laser (menu e botão), Automape, malha, Conectar IA, ✦ IA, Webcam virtual, APC40; diálogo ao abrir composição; nada apagado |
| AC-4: Limites | Pass | 4 camadas (Nova, Duplicar, grupo), lista sem os 10 efeitos que guardam quadros, Prévia com a frase da maquete, Ctrl+Z 3 passos |
| AC-5: Normal intacto | Pass | Selftest 75/75, previa 16, monitores 23, mistura 39, grade ok |

## Deviations
| Type | Impact |
|------|--------|
| hist.max = 4 | O Ctrl+Z guarda o retrato de agora antes de desfazer; com 4 vagas sobram os 3 passos |
| Imports sob demanda | Não feitos: laser, Automape etc. custam < 30 MB cada (18-01); basta não ligar |
| Pedido no meio | Laser e Automape com selo "em desenvolvimento" nos dois modos (Felipe: "Marcar em teste") |
| Teste | Câmera falsa do Chromium na bateria: a do PC estava ocupada/desligada |
