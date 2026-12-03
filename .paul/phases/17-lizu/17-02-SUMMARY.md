---
phase: 17-lizu
plan: 02
status: fechado
closed: 2026-12-03
type: Summary
about: "OpenLuz"
---

# 17-02: OpenLuz Lízu — conversor à parte para vídeo liso indo e voltando

**Aprovado pelo Felipe em 2026-12-03 ("aprovado os três"), na versão de teste em %TEMP%\openluz-lizu-instalador.**

## Feito
- `lizu-main.js`: sonda pelo `ffmpeg -i` (não há ffprobe no instalador), H.264 todo intra (`INTRA_V`, o mesmo do "Preparar"
  do clipe), entrelaçado (bwdif), HDR PQ/HLG para SDR, rotação, pixel não quadrado, limite 4096 / 4096×2304, quadros/s
  constantes, fila com substituir/pular, mesmo nome com extensões diferentes não se atropela.
- Janela estilo Windows 95 (`app/lizu/`) copiada da maquete aprovada no 17-01, com "Escolher vídeos..." e "Abrir pasta...".
- Mesmo programa com `--lizu`: atalho "OpenLuz Lízu" na área de trabalho e no Iniciar (build/installer.nsh); segunda
  cópia só traz a janela; fechar o OpenLuz deixa o Lízu convertendo.
- Arquivo pronto troca os clipes que apontam para o original no OpenLuz aberto (`trocarPorPreparado`), com efeitos e no ar.

## Provas
- `tools/lizu-check.mjs` motor 36/36, janela 12/12, tocar 33/33 (≤ 5 % de quadros atrasados, pulos ≤ 250 ms).
- Instalador de teste construído; `--lizu` empacotado converte.

## Desvio
- A transparência ficou para o 17-03 (fechado em seguida, no mesmo commit dos arquivos do Lízu).
- Bug de "fmt is not defined" na troca corrigido durante o apply.

## Arquivos
lizu-main.js, app/lizu/*, main.js, ia-main.js, app/preload.js, app/app.js, package.json, build/installer.nsh,
tools/lizu-check.mjs, tools/lizu-gerar-amostras.mjs
