---
phase: 12-revisao-geral
plan: 22
status: complete
completed: 2026-11-25
commit: 16fbd3a
release: v0.3.0-beta.5
type: Summary
about: "OpenLuz"
---

# 12-22 — Divisórias da coluna da direita e Projetores na posição do Windows

## O que foi pedido
Felipe, 2026-11-24: "essas janelinhas da direita estão estranhas, preciso poder mexer nos tamanhos dessas janelinhas.
Outra: a janela Projetores na direita, eles não aparecem montados." Escolhas dele: divisórias "As três, entre si" e
projetores "Na posição do Windows".

## O que foi feito
- **Maquete** `janelas-direita-mockup.html`, com divisórias que se arrastam de verdade e três casos de monitores. Aprovada com
  "pronto, adiciona isso".
- **Divisórias** `splitPar` (vertical, entre Composição e Prévia; guarda a fração 0,2–0,8 como `--parL` em fr) e `splitProj`
  (horizontal, entre o par e Projetores; guarda a altura do par em px como `--parH` e liga `#mons.fixo`, que encaixa os
  quadros pela altura com `100cqh`). Mesmo `prefs.sizes`, o duplo clique volta ao padrão, e um `resize` refaz as miniaturas.
- **Vista Projetores montada:** caixa = união de todos os monitores, numa escala só. Cada tela vai no retângulo do seu
  monitor, na forma dela. O monitor sem tela aparece tracejado (`.ctlmon`) e as telas sem monitor ficam numa fila embaixo
  ("sem monitor"). O nome fica dentro da miniatura, a chave do cache inclui x, y, w, h, e o clique abre a Saída avançada.
- Gancho de teste `projecionista.setDisplaysTeste()`.

## Critérios
| AC | Resultado |
|----|-----------|
| AC-1 maquete aprovada | ✓ "pronto, adiciona isso" |
| AC-2 Composição/Prévia | ✓ direita-check: cresce e diminui, forma mantida, limite, duplo clique, reabertura |
| AC-3 par/Projetores | ✓ ±100 px, mínimos (par ≥ 90, Projetores ≥ 140 com a lista de telas embaixo), miniaturas refeitas, convive com splitMon |
| AC-4 posição do Windows | ✓ arranjo falso de 3 monitores e os monitores reais (SAMSUNG em cima, 23MP55 em pé, 24G50F tracejado) |
| AC-5 nada quebra | ◐ 30 baterias e 12 extras aprovadas; 9 extras não rodaram (falta de memória no PC) |

## Desvios
- O mínimo de Projetores ficou em 140 px, não em 90, por causa da lista de telas que fica embaixo.
- Os arquivos do app são LF (não CRLF como dizia a memória). Os fins de linha foram conferidos contra o HEAD.
- O checkpoint final virou: o Felipe pediu "faz a beta e publica" e depois mandou fechar o plano sem conferir
  ("Fechar agora"). O que ele achar na beta.5 vira plano de conserto.

## Não rodou
lotea, loteb, lotec --projetores, show-passada, acordado, testcard, clique, nova e direita no rodador de extras.

## Entrega
Commit 16fbd3a (com a versão 0.3.0-beta.5), pré-release https://github.com/felipespencer/openluz/releases/tag/v0.3.0-beta.5
(MSI de 287 MB), publicada em 2026-11-24.
