---
phase: 15-transmissao
plan: 01
type: Summary
about: "OpenLuz"
---

# 15-01 — Maquete do OUTPUT › Transmitir… (FECHADO)

**Aprovada pelo Felipe em 2026-12-02** ("aprovado a maquete").

Maquete: transmitir-mockup.html — https://claude.ai/artifact/PiuoEcT3AdoVmtJMg8HL3o (versão 4)

## Mudanças pedidas antes da aprovação (2026-12-02)
- Prévia do formato pulava ao trocar 16:9 ↔ 9:16: agora fica numa moldura fixa (300×200), centralizada, nítida.
- Serviço novo: **Restream (várias redes de uma vez)**, rtmp://live.restream.io/live — uma banda só, o Restream (pago)
  repassa para as redes ligadas no site dele.
- "O que sai" virou **Imagem da live**: Igual à Composição / Igual a um projetor (já mapeado) / Recorte do meio da
  Composição; nota embaixo explica cada uma; em pé a prévia mostra faixas pretas (Composição) ou recorte.

## Próximo
15-02: construir de verdade (quadro do motor → ffmpeg h264_nvenc/libx264 + AAC → RTMP/RTMPS), começando pelo envio
RTMP com uma chave de teste do Felipe.
