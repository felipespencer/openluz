---
phase: 15-transmissao
plan: 02
subsystem: saida
tags: [rtmp, rtmps, ffmpeg, mediarecorder, h264, safestorage]
requires:
  - phase: 15-01
    provides: maquete transmitir-mockup.html aprovada
provides:
  - OUTPUT › Transmitir: live por RTMP/RTMPS para YouTube, Instagram, Twitch, Facebook, Restream e outro
  - AO VIVO na barra, saúde da live, volta sozinha quando a internet cai
key-files:
  created: [app/live.js, live-main.js, tools/live-check.mjs, tools/live/envio-check.mjs]
  modified: [app/app.js, app/audio.js, app/index.html, app/preload.js, app/style.css, main.js, package.json]
key-decisions:
  - "A página grava H.264 + Opus (MediaRecorder, placa de vídeo) e o ffmpeg só converte o som para AAC e copia o vídeo"
  - "A live anda junto com o motor (requestFrame por quadro), e a banda é compensada a 60 qps"
  - "Chave cifrada com safeStorage em live.json e mascarada •••• no registro"
completed: 2026-12-20
description: "Live ao vivo por RTMP/RTMPS pelo ffmpeg embarcado, com destino, formato, banda e chave cifrada"
type: Summary
about: "OpenLuz"
---

# Phase 15 Plan 02: Transmitir no programa — Summary

**A composição ou um projetor sai ao vivo por RTMP/RTMPS, deitado ou em pé, só na live ou junto com os projetores.**

## Acceptance Criteria Results

| Criterion | Status | Notes |
|-----------|--------|-------|
| Janela da maquete, destino, serviço, formato, banda | Pass | live-check: janela abre pelo menu, Instagram põe em pé, chave em campo de senha |
| Imagem e som chegam ao servidor | Pass | live-check basico, formatos e NVENC; sem som vai faixa AAC muda |
| Queda e volta | Pass | live-check: percebe, mostra "voltando…" e volta sozinha |
| Chave guardada só no PC | Pass | cifrada em live.json, fora da composição, •••• no registro |
| Projetores não sofrem | Pass | carga 60 s: saídas 61/61 com e sem live, motor 30,4 qps igual |
| AC-6 com a chave real do Felipe | Pass | Instagram em 2026-12-19 (1h37 no ar) e de novo na beta.20 instalada em 2026-12-20 |

## Deviations from Plan

O teste real no Instagram mostrou o que faltava (endereço fixo do Instagram que não existia, live muda, prévia e Sua internet da maquete ausentes): virou o 15-03. A mesinha de som veio depois, no 15-04.

## Next Phase Readiness

**Ready:** transmissão pronta e publicada na 0.3.0-beta.20.
**Concerns:** só testada com o Instagram de verdade; YouTube, Twitch e Facebook só pela bateria contra servidor local.
**Blockers:** None

---
*Built with PAUL Framework v1.4 · https://chrisai.cv/skool · https://youtube.com/@chris-ai-systems*
*Phase: 15-transmissao, Plan: 02*
*Completed: 2026-12-20*
