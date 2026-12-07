# 12-35 — Resumo: a cena de efeitos não cai mais

**Fechado em 2026-12-07.** Commit `d93f011` no branch `trava-recorte`, sem push e sem release.

## O que era
- Não era uma linha nossa travada. O processo de GPU do Chromium saía (código 34, `RESULT_CODE_GPU_EXIT_ON_CONTEXT_LOST`), e o OpenLuz reabria o programa (main.js `child-process-gone`). Detalhes em 12-35-DIAG.md.
- Isso acontecia quando 2 vídeos do Lízu decodificavam na placa (regra do 0b14777) junto com o recorte (DirectML) e a composição.
  - Na placa: caiu 5 de 8 vezes, com 6,7 GB de memória de vídeo.
  - No processador: 0 de 3, com 3,9 GB.

## Como o Resolume 7.29 faz (12-35-RESOLUME.md)
Decodifica no processador e deixa a placa para a composição e a IA. A IA anda 1 quadro atrás e nunca segura o desenho. Copiamos só o comportamento, nenhum código.

## O conserto (decisão do Felipe: opção a, "igual ao resolume")
- `app/player.js`:
  - `FramePlayer.comIA`: com ela ligada, nenhum vídeo vai para a placa.
  - `FramePlayer.setIA()`: troca na hora quem já tocava na placa, pelo mesmo caminho de `newDecoder()` usado quando a placa falha.
  - `FramePlayer.vivos`: guarda os reprodutores abertos.
- `app/app.js`: `iaTiraDaPlaca` confere `temRecorte()` a cada segundo.
- Sem recorte, a regra do 0b14777 continua valendo.

## Critérios
| Critério | Resultado |
|---|---|
| AC-1 Resolume documentado | ✓ 12-35-RESOLUME.md |
| AC-2 causa achada | ✓ Não há pilha de chamadas: quem cai é o processo de GPU, não o JS. Provado por openluz.log, código 34 e as rodadas placa × processador. |
| AC-3 efeitos 3×, sem SOFT | ✓ 3/3 sem cair, 0 exceções, `naPlaca=0 prefer-software`. 4 camadas passa nas 3. 8 camadas: 29,2 / 29,8 / 29,2 qps, 0 camadas paradas, maior intervalo 144–175 ms, memória de vídeo ≤ 4,07 GB. Essa medida continua "REPROVA" pelo critério do teste (intervalos > 50 ms), como já era antes do 0b14777. |
| AC-4 reais e estresse | ✓ reais 53 reprovadas (antes 55). Lízu 1080p60 a 2× (drone-praia, rua-estocolmo): 0 repetidos e 0 pulados. estresse 19 (antes 23). Sem recorte o caminho do código é o mesmo, então as mudanças medida a medida são variação de rodada (ex.: emenda do pesado-intra-1080p30.proj já reprovava em 05/12). |
| Teste automático | ✓ APROVADO, 75 verificações |

## Relatórios
- `tools/estresse/saida/reais-2026-12-07-22-56.txt`
- `tools/estresse/saida/estresse-2026-12-07-23-19.txt`
- Rodadas de efeitos (`fix1..3-*`) no scratchpad da sessão

## Fica para depois
- Juntar o branch e sair numa beta: decisão do Felipe.
- A medida de 8 camadas com 24 efeitos ainda tem intervalos de 150 ms: é carga, não queda.
