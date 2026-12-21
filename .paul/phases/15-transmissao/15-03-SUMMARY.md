---
phase: 15-transmissao
plan: 03
subsystem: saida
tags: [loopback, getDisplayMedia, preview, upload, instagram]
requires:
  - phase: 15-02
    provides: live funcionando
provides:
  - prévia na janela Transmitir, linha Sua internet com upload medido
  - Som do PC (loopback do Windows)
  - Instagram sem endereço falso, banda até 4 e 30 qps
key-files:
  modified: [app/live.js, app/app.js, app/preload.js, app/style.css, main.js, live-main.js]
key-decisions:
  - "Prévia usa a mesma função de encaixe da live, 15 qps, só com a janela aberta"
  - "Upload medido com 2 MB vazios para speed.cloudflare.com, uma vez por sessão"
  - "Som do PC por setDisplayMediaRequestHandler com audio loopback; o vídeo da captura é descartado"
completed: 2026-12-20
description: "Conserto depois do teste no Instagram: prévia, Sua internet, Som do PC e endereço do Instagram"
type: Summary
about: "OpenLuz"
---

# Phase 15 Plan 03: Conserto do Transmitir — Summary

**A janela ficou igual à maquete aprovada (prévia e Sua internet), a live passou a levar o som do PC, e o Instagram parou de vir com endereço que não existe.**

## Acceptance Criteria Results

| Criterion | Status | Notes |
|-----------|--------|-------|
| AC-1 Prévia | Pass | 15 qps medidos, tamanho no canto, fecha com a janela |
| AC-2 Som do PC | Pass | conferido pelo Felipe no celular (live do Instagram) |
| AC-3 Sua internet | Pass | 83 Mbps medidos; nota amarela acima de 75 % do upload |
| AC-4 Instagram | Pass | endereço vazio com dica; sem endereço não tenta |
| AC-5 Nada quebrou | Pass | live-check TUDO OK (37) em 2026-12-20 |
| AC-6 Felipe | Pass | "a princípio deu certo" (1h37) e "deu certo" na beta.20 |

## Deviations from Plan

- **Auto-fix:** a janela era refeita a cada segundo com a live no ar e fechava a lista aberta ("umas manhazinhas de abrir que ele fecha sozinho"); agora só o texto da saúde muda. Conferido por ele.
- **Não feito:** as conferências novas de prévia, upload e Som do PC no tools/live-check.mjs; a bateria antiga passou inteira.

---
*Built with PAUL Framework v1.4 · https://chrisai.cv/skool · https://youtube.com/@chris-ai-systems*
*Phase: 15-transmissao, Plan: 03*
*Completed: 2026-12-20*
