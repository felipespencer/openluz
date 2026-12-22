---
phase: 22-visual-proprio
plan: 01
subsystem: interface
tags: [tema, cores, aqua, css]
provides:
  - tema próprio do OpenLuz (preto, amarelo bandeira, magenta, ciano) no lugar das cores do Resolume
  - cantos arredondados só na interface
  - gel no estilo Aqua (desenho próprio) em botões, cabeçalhos, menus, faixas da grade e barras de rolagem
key-files:
  modified: [app/style.css, app/app.js]
started: 2026-12-22
completed: 2026-12-22
description: "Visual próprio do OpenLuz: tema preto/amarelo bandeira/magenta/ciano, cantos arredondados na interface e gel no estilo Aqua; aprovado pelo Felipe"
type: Summary
about: "OpenLuz"
---

# Fase 22 Plano 01: Visual próprio — resumo

**O OpenLuz deixou as cores do Resolume. Felipe olhou a versão de desenvolvimento e disse "gostei" em 2026-12-22.**

## Critérios de aceite

| AC | Resultado |
|---|---|
| AC-1 paleta | Feito. Fundo preto neutro, amarelo bandeira `#ffdf00` no lugar do verde, magenta `#ff2d95` na seleção, ciano `#00c2d1` em menus e controles, laranja nos avisos. |
| AC-2 REC magenta | Feito: parado, gravando e piscando. |
| AC-3 cantos só na interface | Feito: 6px nas peças e 8px em menus e diálogos. Vídeo, miniaturas e saída continuam retos. |
| AC-4 nada quebrado | ui-check 18/18 nas duas rodadas; fotos da janela pelo CDP. |

## Fora do plano, a pedido do Felipe

- "o rec tem que ser aquele magenta!": REC magenta.
- "quero um amarelo bandeira brasil": amarelo `#ffd400` virou `#ffdf00`. A lei da bandeira não fixa um código; `#FFDF00` é o mais usado (o manual do governo usa Amarelo-Sol `#FFD000`).
- "amarelo sujo": os amarelos escuros e apagados que vieram da troca automática do verde viraram cinza de mesma luz.
- "o máximo de Aqua possível": a Apple nunca liberou o Aqua; o gel é desenho próprio em CSS (variáveis `--brilho` e `--brilho-fraco` no fim de style.css).

## Não conferido na tela

Menu aberto e clipe tocando na grade com o brilho novo; só pelo código.

## Pendente

- Design system no Claude Design (https://claude.ai/artifact/PY9xjNfSVi11rFKPQCTgYA) ainda mostra REC vermelho e o amarelo antigo.
- Sair numa beta (não pedido).
