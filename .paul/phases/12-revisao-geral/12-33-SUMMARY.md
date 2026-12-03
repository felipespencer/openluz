---
phase: 12-revisao-geral
plan: 33
status: complete
approved: 2026-12-03 ("continua")
---

# 12-33 — Composição retinha; deformação só na Prévia

## O que foi feito
- `app/app.js`: a Composição não monta mais os projetores; mostra o quadro do motor, reto (como fica na parede). Clique e conta-gotas pegam a imagem reta.
- Prévia: com clipe, o clipe pelos slices (como no 12-25); vazia, o que está no ar montado e deformado nos projetores
  (`montNoAr`, ex-`montComposicao`), nomes "no ar"/"fechada", molduras clicáveis abrindo a Saída avançada. Decisão do Felipe: "prévia vazia mostra o que tá no ar".
- Prévia vazia atualiza a cada 3 quadros com saídas abertas (~10/s), como a Prévia com clipe.
- Baterias `previa-projetores-check` e `monitores-check` atualizadas para Composição reta + montagem na Prévia.

## Resultados
| Bateria | Resultado |
|---|---|
| previa-projetores | 16/16 (Composição × Prévia vazia: diferença 0,00; em pé 0,00) |
| monitores | 23/23 (com os 2 projetores; 30 qps) |
| transicao-contagotas | 17/17 |
| mistura | 39/39 |
| selftest | 75/75 |

## Desvios
- As baterias precisam do programa recém-aberto: rodadas em sequência no mesmo programa falharam por estado sobrando; reabrindo, passaram.
- O selftest precisa de `anim.gif` (160×90, 20 quadros, 2 s) na pasta do PROJ_TEST, além de va.mp4/vb.mp4 (não está no cabeçalho do selftest-main.js).

## Aprovação
Felipe: "continua" (2026-12-03). Pedido junto, depois dispensado: degradê redondo na Saída avançada ("não faz").
