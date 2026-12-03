---
phase: 13-porta-de-entrada
plan: 07
completed: 2026-12-03
description: "Reiniciar e atualizar mostra o instalador com a barra de progresso"
type: Summary
about: "OpenLuz"
---

# Phase 13 Plan 07 Summary

`quitAndInstall(false, true)`: o "Reiniciar e atualizar" abre a janela "Instalação do OpenLuz" com a barra; as páginas do instalador assistido pulam por ser atualização, termina sem clique e reabre. Fechar o programa continua instalando quieto.

| AC | Status | Notas |
|----|--------|-------|
| AC-1 Barra | Pass | atualizar-check: janela do processo do instalador visível ("Instalação do OpenLuz Teste Atualizar"), .91 instalada e reaberta |
| AC-2 Resto | Pass | atualizar-check 12/12 |

Aprovado pelo Felipe ("faz a barrinha" → "gera a beta nova"). Saiu na beta.17; quem está na beta.16 só vê a barra a partir da atualização seguinte.
