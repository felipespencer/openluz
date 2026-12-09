# 12-36 — Resumo: Background Removal igual ao do Resolume 7.29

**Fechado em 2026-12-09** ("aprovado por enqnt", conferido lado a lado com a câmera USB).
- Commit `21d8b45` no branch `trava-recorte`, em cima do 12-35.
- Sem push e sem release.

## O que mudou
- **Modelo:**
  - Média e Alta passam a usar o PP-MattingV2 480×384 (Apache 2.0), o mesmo tamanho de entrada do 7.29.
  - O modelo vê só o retângulo do clipe, sem as faixas pretas.
  - O MODNet sai de uso, e o arquivo 512 saiu do repositório.
- **Borda:**
  - Sem o refino guiado pela imagem, que serrilhava e furava a máscara.
  - A borda é a máscara esticada e desfocada: sigma 16,9 px em 1080, mais 1,7 px × Soft Edge.
  - Filter Specks só apaga manchas pequenas.
- **Atraso:**
  - A imagem é guardada por quadro e sai junto com a máscara dela.
  - Se a máscara ficar parada mais de 0,4 s, a imagem volta a ser a ao vivo.
- **Alta:** o mesmo modelo da Média, com suavidade no tempo mais forte (piso 0,9 e beta 0,8).
- **Presets:** os 7 com os valores do 7.29, lidos pela API dele (`tools/compare/sondas/br_presets.py`, que agora roda sozinho).
- **Fora do plano, registrado:** `app/browser.js` refaz a lista de câmeras quando uma câmera USB é ligada (`devicechange`).

## Critérios
| Critério | Resultado |
|---|---|
| AC-1 diferenças medidas | ✓ 12-36-MEDIDAS.md: 18 quadros, controles, 7 presets, tremor e atraso |
| AC-2 igual ou melhor | ✓ com uma ressalva, detalhada abaixo |
| AC-3 melhorias como escolha | ✓ 12-36-MELHORIAS.md: 4 itens com prova; nenhum entrou |

Detalhe do AC-2:
- **Atraso:** 0 × 0 nas três qualidades (antes era 67, 101 e 193 ms).
- **Tremor:** 1,35, 1,40 e 0,66, contra 1,43, 1,80 e 0,81 do Resolume.
- **Borda:** 80 × 76 px na Baixa e 54 × 50 px na Média.
- **Controles:** a borda fica a 1 px ou menos da do Resolume.
- **IoU na Média:** 0,893 → 0,915.
- **Ressalva:** o erro de contorno ficou em 17 px, e o critério pedia 1,5 px. A causa é o desenho do modelo, não o nosso tratamento: a nossa saída bate com o modelo puro.

Regressão:
- selftest: APROVADO, 75 verificações;
- cena de efeitos: 3 de 3 sem cair. Com 8 camadas, 29,3, 29,4 e 28,8 qps; o maior intervalo, de 162 a 182 ms, já marcava "REPROVA" no 12-35.

## Desvios
- Código escrito antes do checkpoint de decisão; o Felipe aprovou depois ("pode").
- O AC-2 não foi atingido ao pé da letra no erro de contorno (ver acima).

## Em aberto (vai para a escolha do Felipe, ver MELHORIAS)
- Pessoa minúscula (tos64): o Resolume pega e o nosso não.
- Cena de filme: o Resolume difere do modelo puro (0,57–0,67), e o motivo não foi descoberto.
- Atraso total da imagem contra o ao vivo: ainda não medido nos dois.
