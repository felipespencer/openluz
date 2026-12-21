---
phase: 15-transmissao
plan: 04
subsystem: audio
tags: [webaudio, analyser, loopbackWithoutChrome, mixer]
requires:
  - phase: 15-03
    provides: Som do PC
provides:
  - mesinha de som da live com chave, volume e medidor por entrada
key-files:
  created: [transmitir-som-mockup.html]
  modified: [app/live.js, app/style.css, main.js]
key-decisions:
  - "Som do PC capturado sem o próprio OpenLuz (loopbackWithoutChrome, Windows build 20348+), para Som do PC, Clipes e Microfone ligarem juntos sem dobrar"
  - "Captura do PC sem echoCancellation, noiseSuppression e autoGainControl, em estéreo (o Chromium tratava como voz de chamada)"
  - "Medidor de −45 a +6 dB: amarelo em −9, vermelho em 0 dB; analisador de 8192 amostras para não perder pico"
  - "o.som continua sendo o valor guardado (novos tudo e tudomic); opções antigas pc/pcmic migram uma vez"
completed: 2026-12-20
description: "Som da live virou mesinha: Som do PC, Clipes e Microfone juntos, com volume e medidor verde/amarelo/vermelho"
type: Summary
about: "OpenLuz"
---

# Phase 15 Plan 04: Mesinha de som da live — Summary

**Os seis botões de som viraram três entradas que ligam juntas, cada uma com volume e luzinhas, valendo na hora com a live no ar.**

## Acceptance Criteria Results

| Criterion | Status | Notes |
|-----------|--------|-------|
| AC-1 Mesinha na janela | Pass | fotos da janela pelo CDP; seletor de microfone; avisos mudo/baixo/alto |
| AC-2 Vale na hora | Pass | ganhos mudam sem parar a live |
| AC-3 Opções antigas | Pass | pc → tudo, pcmic → tudomic na primeira leitura |
| AC-4 Nada quebrou | Pass | live-check TUDO OK (37) |
| AC-5 Felipe | Pass | "legal" e "deu certo" na live da beta.20 |

## Deviations from Plan

- **Mudança pedida:** a maquete travava Som do PC e Clipes juntos; ele pediu "quero poder ligar clipe som e tudo ao mesmo tempo" → captura sem o próprio OpenLuz.
- **Auto-fix:** medidores com 2 px de largura e linhas de altura fixa cortando texto ("tá tudo meio, as palavras cortadas") → estilo da janela refeito e conferido por foto.
- **Achado:** "não chega no vermelho" era o OpenLuz de desenvolvimento a 16 % no Misturador de volume do Windows; subido para 100 % com o aceite dele.

## Next Phase Readiness

**Ready:** Fase 15 completa, publicada na 0.3.0-beta.20 (commits 23d6a99 e 1fe0f26).
**Concerns:** em Windows antes do build 20348 o som do PC já traz os clipes, e a entrada Clipes cala sozinha (não testado num Windows antigo).
**Blockers:** None

---
*Built with PAUL Framework v1.4 · https://chrisai.cv/skool · https://youtube.com/@chris-ai-systems*
*Phase: 15-transmissao, Plan: 04*
*Completed: 2026-12-20*
