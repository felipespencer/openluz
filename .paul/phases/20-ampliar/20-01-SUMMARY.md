---
phase: 20-ampliar
plan: 01
subsystem: ui
tags: [composicao, previa, ampliar]
provides:
  - "⤢ no canto inferior direito da Composição e da Prévia, que amplia a imagem ao vivo no meio do programa"
key-files:
  created: [tools/ampliar-check.mjs]
  modified: [app/app.js, app/style.css]
key-decisions:
  - "O próprio canvas muda de lugar e volta: nada é desenhado a mais"
  - "Aprovado sem ver no programa: o Felipe estava fora do PC e respondeu 'ok' (leitura minha: aprovação)"
completed: 2026-12-04
description: "Botão ⤢ amplia a Composição e a Prévia no meio do programa; ✕, Esc ou clique fora voltam"
type: Summary
about: "OpenLuz"
---

# Fase 20 Plano 01: Ampliar a Composição e a Prévia

**Pedido do Felipe em 2026-12-03: o botão ⤢ no canto inferior direito da Composição e da Prévia abre a imagem grande,
ao vivo, no meio do programa; ✕, Esc ou clique fora voltam.**

## Critérios de aceite

| Critério | Status | Notas |
|---|---|---|
| AC-1: Ampliar | Pass | 324×182 → 1252×704, com o nome e o ✕; o motor segue desenhando (21 quadros em 0,7 s) |
| AC-2: Sair | Pass | ✕, Esc e clique fora; volta ao lugar com o mesmo tamanho; o ⤢ fica depois de trocar o clipe da Prévia |
| AC-3: Nada quebra | Pass | O ⤢ não está na saída; com o conta-gotas ligado não pega cor; no Algodão-doce só a Composição; selftest 75/75 |

## Verificação

- `node tools/ampliar-check.mjs`: 14/14, com cliques e teclas reais por CDP (inclui o conta-gotas e o Algodão-doce)
- selftest 75/75, ui 18, undo 11, keymap (baterias.mjs com ISOLADO=1), algodao-check 30/30

## Arquivos

| Arquivo | Mudança |
|---|---|
| `app/app.js` | ampliar/desampliar/botaoAmpliar; Esc na captura; o ⤢ é posto de novo quando a Prévia troca de clipe |
| `app/style.css` | botão, fundo escuro, janela ampliada de 88vw × 86vh, ✕ |
| `tools/ampliar-check.mjs` | bateria nova |

## Desvios

- A bateria ganhou duas verificações além do plano: o conta-gotas e o Algodão-doce (os dois estavam no AC-3).
- O Windows limpou `%TEMP%\proj-test`: recriei va.mp4, vb.mp4 e anim.gif para o selftest rodar.
- O Felipe não viu o ⤢ no programa: aprovou fora do PC.

## Próximo

Nada depende deste plano. Itens dele em aberto: ver o ⤢ na próxima vez que abrir o programa.

---
*Phase: 20-ampliar, Plan: 01 · Completed: 2026-12-04*
