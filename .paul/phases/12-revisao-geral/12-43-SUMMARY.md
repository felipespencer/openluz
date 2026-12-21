---
phase: 12-revisao-geral
plan: 43
description: "Projetores volta a abrir toda vez que o programa abre"
type: Summary
about: "OpenLuz"
---

# 12-43: Projetores ao abrir

Pedido do Felipe em 2026-12-20: "qnd ele abre, tem que comecar no pop-up dos projetores".

- `app/app.js`: preferência nova `projAoAbrir` (padrão ligado) no lugar do `noWizard` (gravado no cb36a72, que fazia o assistente aparecer só uma vez). Com projetor ligado e fora do modo de teste, o assistente abre sempre; "Ao abrir o programa: Perguntar" vem marcado e, desmarcado com Montar, desliga.
- AC-1: conferido na dev (porta 9333) com `noWizard:true` gravado: o diálogo Projetores abriu sozinho com SAMSUNG e 23MP55, caixa em "perguntar sempre" (foto pelo CDP). Desmarcar e Montar não foi testado na mão.
- Só local, sem commit; ainda fora da beta instalada (beta.20).
