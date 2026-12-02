---
phase: 17-lizu
plan: 01
type: Summary
about: "OpenLuz"
---

# 17-01 — Maquete do OpenLuz Lízu (FECHADO)

**Aprovada pelo Felipe em 2026-12-02** ("aprovado").

Maquete: lizu-mockup.html — https://claude.ai/artifact/EQFqbZoXNCMXBxTjDNagTJ (versão 8)

## Decidido
- Nome: **OpenLuz Lízu** (passou por Decoder, Leezu; ficou Lízu com acento).
- Programa à parte, no mesmo instalador, atalho próprio; abre sem o OpenLuz aberto.
- Visual **Windows 95**: janela cinza em relevo, barra de título azul (nome em 15 px), botões \_ □ × desenhados em
  pixels, menu Arquivo/Editar/Fila/Ajuda, barra de progresso de blocos azuis, barra de status com total e disco livre.
- Fila com "Remover da fila" (não apaga o arquivo); Resolução Manter/1080p/720p; Transparência Manter/Tirar;
  Som Manter/Tirar; Salvar ao lado do original (nome.proj.mp4) ou numa pasta; trocar clipes no OpenLuz aberto.
- **Vídeo transparente no OpenLuz e no Lízu**: cor em cima + alfa embaixo num H.264 todo intra de altura dobrada,
  o player junta no shader (~2 clipes de peso, ~40 % maior, até 1440p).
- Testar tudo: todos os recipientes, codecs e casos difíceis listados no 17-01-PLAN.

## Notas técnicas para o 17-02
- ffmpeg embarcado (tools/ffmpeg, build 2026-07-31) tem zscale, tonemap, bwdif, alphaextract, vstack, libdav1d e
  decodifica hap, dxv, prores, dnxhd, hevc, vc1, wmv3, qtrle. Só o ffmpeg.exe vai no instalador (sem ffprobe).
- main.js tem requestSingleInstanceLock: o atalho do Lízu (argumento --lizu) tem de ser tratado no second-instance
  (OpenLuz aberto abre a janela do Lízu) e no início (sem OpenLuz, abre só o Lízu).
- prepareMedia em main.js:126 já faz o H.264 todo intra; o Lízu deve reaproveitar.

## Próximo
17-02: construir o Lízu (conversão, janela Win95, atalho), a transparência no player e a bateria de formatos.
