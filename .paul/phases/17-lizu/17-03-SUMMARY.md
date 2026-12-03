---
phase: 17-lizu
plan: 03
status: complete
approved: 2026-12-03 ("aprovado")
commit: nenhum (só local, junto do trabalho não commitado de 12-29, 12-30, 12-31 e 17-02)
---

# 17-03 — Vídeo transparente do Lízu ao OpenLuz

## O que foi feito
- **Lízu (lizu-main.js)**: `sondar` confirma a transparência de verdade (`temTransparencia`: alfa de até 30 quadros, algum ponto < 250),
  então ProRes 4444 / GIF opacos saem comuns. WebM VP8/VP9 com `alpha_mode: 1` é lido pelo libvpx (`info.vpx`).
  Com Transparência "Manter": `-filter_complex` cor (yuv420p, faixa de vídeo) em cima + `alphaextract` embaixo, `vstack`,
  `-metadata comment=openluz-alfa`, saída `nome.alfa.proj.mp4`. `tamanhoSaida(..., alfa)` cabe o quadro dobrado na placa
  (1080p → 1920×2160; 4K → 2896×3256, arredondado para baixo). "Tirar": premultiplica, fundo preto, `.proj.mp4` comum.
- **Janela do Lízu**: Manter/Tirar ligados, nota explicando, "+ alfa" na tabela, estimativa com altura dobrada.
- **OpenLuz**: `clips.js` marca `clip.alfaEmpilhado`, `clip.h` = metade, miniatura PNG com alfa; `engine.texAlfa` sobe o quadro
  inteiro e um passe (FS_ALFA) junta cor de cima + alfa de baixo num FBO da metade, só quando o quadro muda; o resto do caminho
  vê alfa reto como antes. `trocarPorPreparado` nomeia `.alfa.proj.mp4`.
- **Amostras/baterias**: 6 transparentes + 1 ProRes 4444 opaco em lizu-gerar-amostras; lizu-check motor (metade de baixo × alfa
  original), tocar (sobre Solid Color vermelho × original sobre vermelho; `LIZU_SO=trecho` filtra), janela (clique real em Tirar/Manter).

## Resultados
| Bateria | Resultado |
|---|---|
| lizu-check motor | 53/53 (alfa ±0,26–0,45/255) |
| lizu-check tocar | 54 com 1 oscilação no prores422 comum (3/3 ao repetir); transparentes 12/12, sobre vermelho ±0,5/255, borda ±2,8 |
| lizu-check janela | 13/13 |
| grade, mistura 39, autopilot-segundos 13, autopilot-varios 12, qps-barra 7, gravar 8 | aprovados |

## Desvios
- Alfa gravado em faixa de vídeo (16–235), não cheia como dizia o plano: o navegador devolve 0–255 na leitura; medido ±0,3/255.
- Detecção de transparência real acrescentada (não estava no plano) para não dobrar a altura de vídeo opaco.

## Aprovação
Felipe: "aprovado" (2026-12-03).
