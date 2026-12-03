---
phase: 12-revisao-geral
plan: 30
status: fechado
closed: 2026-12-03
type: Summary
about: "OpenLuz"
---

# 12-30: qps medido e slider dos quadros/s na barra da Composição

**Aprovado pelo Felipe em 2026-12-03 ("slider funcionando"), na versão de teste em %TEMP%\openluz-lizu-instalador. Só local, sem commit nem beta.**

## Feito
- Barra da Composição: número verde com os qps medidos (amarelo quando fica 2+ abaixo do pedido) e slider com paradas
  15, 20, 24, 25, 30, 50, 60, limitado à taxa do monitor (medida pelo requestAnimationFrame).
- O slider muda `state.settings.fps` (o mesmo "Quadros/s" de OUTPUT › Projetores), com Ctrl+Z; abrir composição sincroniza.

## Provas
- `tools/qps-barra-check.mjs` 7/7 com mouse real: 25 → 26 medido, 60 → 61, diálogo igual, Ctrl+Z, 24 de composição aberta.
- Arrastado à mão por CDP: 15 → 16 (15 com saída aberta), 60 → 60.
- Regressão: grade, mistura, autopilot-segundos, gravar.

## Desvio / achado
- O primeiro "não muda" do Felipe era a janela errada: a versão de teste antiga (sem o slider) aberta junto com o dev, as duas
  chamadas "OpenLuz". Um registro no slider do dev mostrou zero mexidas. Resolvido gerando uma versão de teste com tudo.

## Arquivos
app/index.html, app/app.js, app/style.css, tools/qps-barra-check.mjs
