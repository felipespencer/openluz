---
phase: 12-revisao-geral
plan: 29
type: Summary
about: "OpenLuz"
---

# 12-29 — Segundos e Loops do clipe no Autopilot (APLICADO, falta o olhar do Felipe)

Pedido 2026-12-02: "eu sinto falta de botar qnts segundos no clipe" + "bota no botão direito tb e inclui o loops".

## Feito (só local, sem commit nem beta)
- app/panels.js: Autopilot do clipe tem sempre Duração (Do clipe / Segundos) e, em vídeo "Do clipe", Loops (1–99);
  vale com qualquer Destino, inclusive "Como a camada". O campo Segundos tem data-ap-secs.
- app/app.js tickAutopilot: clip.ap.dur 'fixed' manda em qualquer modo; "Do clipe" de vídeo = comprimento × loops.
- app/app.js menu do clipe (botão direito e menu Clipe): "Duração (autopilot)" (Do clipe, 1–60 s, Outro… que foca o
  campo no painel) e "Loops" (1, 2, 3, 4, 8, 16; apagado em imagem ou com Segundos).
- Salvar/abrir e copiar/colar já levavam o objeto ap inteiro: nada mudou em clips.js.

## Conferido
- tools/autopilot-segundos-check.mjs (nova, CDP com cliques de verdade): 13/13. Tempos medidos: foto 2,03 s,
  vídeo de 10 s cortado em 4 s (6,04), vídeo de 3 s inteiro (9,06); Loops 3 em 9,03 s.
- mistura-check 39/0, grade-check APROVADO. Dev fechado no fim.
- As duas primeiras rodadas falharam por defeito da bateria (clique de seleção punha a foto no ar; leitura do campo
  errado; sobra da coluna 4), não do código.

## Desvio
- Nenhum no código. clips.js listado no plano não precisou de mudança.
