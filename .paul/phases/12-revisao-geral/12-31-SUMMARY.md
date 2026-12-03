---
phase: 12-revisao-geral
plan: 31
status: fechado
closed: 2026-12-03
type: Summary
about: "OpenLuz"
---

# 12-31: Autopilot com Casa específica e "Começar do"; vários clipes selecionados

**Aprovado pelo Felipe em 2026-12-03 ("aprovado os três"), na versão de teste em %TEMP%\openluz-lizu-instalador.**

## Feito
- Autopilot da camada e da composição: Direção ganha CASA (Camada — "A própria" — e Coluna), como o Destino do clipe.
- Linha "Começar do": Onde está / Primeiro clipe; ligar o Autopilot com "Primeiro clipe" põe no ar a primeira casa cheia
  da camada (ou de todas, na composição). Composições antigas ficam em "Onde está".
- Seleção de vários clipes: Ctrl+clique soma/tira, Shift+clique pega a faixa na mesma camada, clique simples volta a um.
  O painel do clipe diz "N clipes selecionados"; o que muda no principal (ap, speed, opacity, blend, fit, trig, ignoreColumn,
  trans, tr.mode, tr.dir) vai só no campo mudado para os outros. Delete e Limpar apagam todos os selecionados.

## Provas
- `tools/autopilot-varios-check.mjs` 12/12 com Ctrl/Shift+clique reais por CDP.
- Regressão: grade, mistura, autopilot-segundos, qps-barra, gravar (programa recém-aberto).

## Desvio
- "Começar do: Primeiro clipe" age ao ligar o Autopilot, não no ▶ da coluna (o ▶ da coluna já escolhe a coluna).
- Ctrl+A na camada ficou fora.

## Arquivos
app/app.js, app/panels.js, app/style.css, tools/autopilot-varios-check.mjs
