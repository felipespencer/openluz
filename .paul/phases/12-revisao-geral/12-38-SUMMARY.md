---
phase: 12-revisao-geral
plan: 38
subsystem: recorte (Background Removal)
tags: [latencia, webgl, pbo, fence, directml, chromium-video]
requires:
  - phase: 12-37
    provides: atraso total medido nos dois programas (Resolume 14 / 12 / 44 ms)
provides:
  - atraso do recorte medido etapa por etapa (br-etapas.mjs, CAM=1 para a câmera)
  - prova de que com câmera o recorte já fica em 1 quadro nas três qualidades
affects: [12-39 recorte: cadeira e piscar]
key-files:
  created: [tools/compare/br-etapas.mjs, .paul/phases/12-revisao-geral/12-38-ATRASO.md]
  modified: [app/engine.js, app/segment.js, app/segment-worker.js, app/seg-native.js]
key-decisions:
  - "Nenhum corte no caminho do quadro: com câmera nenhum ganharia 5 ms"
  - "Adiamento do desenho (feito antes da aprovação, sem commit) saiu: sem ganho medido"
  - "Régua do plano passa a ser o br-etapas; o br-atraso escorrega até ±17 ms entre aberturas"
started: 2026-12-09T20:00:00-03:00
completed: 2026-12-09T23:10:00-03:00
duration: ~3h
description: "Atraso do Background Removal medido etapa por etapa: com câmera USB já fica em 1 quadro (33,4 ms) em Baixa/Média/Alta; com vídeo de arquivo 1 ou 2 quadros pela fase do <video> do Chromium"
type: Summary
about: "OpenLuz"
---

# Fase 12 Plano 38: cortar o atraso do Background Removal — Resumo

**Com câmera USB o recorte já fica em 1 quadro (33,4 ms) nas três qualidades, dentro da meta; com vídeo de arquivo fica em
1 ou 2 quadros conforme a abertura, por causa da leitura da placa que o Chromium segura até a batida do monitor.**

Aprovado pelo Felipe no checkpoint em 2026-12-09 ("tá legal"), com a câmera USB em Média. Ele apontou duas coisas que não
são de atraso e não mudaram neste plano (a máscara saiu idêntica à do 12-37): **ainda pisca em algumas partes** e
**pega a cadeira atrás dele** (encosto colado ao corpo na máscara). Vão para o 12-39.

## Resultados dos critérios

| Critério | Resultado | Notas |
|---|---|---|
| AC-1: cada milissegundo tem dono | Passa | Tabela por etapa nas três qualidades, câmera e arquivo; soma das etapas bate com o atraso em ±1,4 ms. A comparação com o br-atraso ficou fora da folga (±17 ms de escorregão da própria régua; ver Desvios) |
| AC-2: atraso menor | Passa com câmera / parcial com arquivo | Câmera 33,4 / 33,4 / 33,4 ms (meta ≤ 47 / 45 / 77). Arquivo: 33 ou 67 ms por qualidade conforme a abertura; Média em 67 passa da meta de 45 |
| AC-3: nada piora | Passa | Bancada v5 idêntica pixel a pixel (54 máscaras); 30 qps e ~30 máscaras/s; PROJ_TEST 75 aprovado; efeitos como antes (8 camadas já reprovava); reserva WebGPU funcionando |

## O que foi feito

- Carimbos de tempo em cada etapa (pede, lê, olha, placa, envia, worker, nativo, modelo, limpeza, volta, janela, tela), só
  com `engine.segMedidas` ligado.
- `tools/compare/br-etapas.mjs`: medianas por etapa, média, distribuição em quadros; `CAM=1` usa a câmera USB.
- Varreduras da leitura da placa: com `<video>` de arquivo tocando ela só termina ~3,5 ms depois da batida seguinte do
  monitor (16–20 ms); pausado 1,3 ms; câmera 1,5–1,9 ms em qualquer momento.

## Commits

| Commit | Descrição |
|---|---|
| `591e4ed` | carimbos, br-etapas.mjs, plano e 12-38-ATRASO.md (trava-recorte, sem push) |

## Desvios

| Desvio | Por quê |
|---|---|
| Código de medição e um adiamento do desenho já estavam no disco, sem commit e sem registro, antes da aprovação | Uma sessão anterior começou o plano. Tratado como não verificado e medido do zero; o adiamento saiu |
| AC-1 contra o br-atraso não fechou em ±8 ms | Com vídeo e desenho a 30 qps a fase fica parada em cada rajada e o br-atraso escorrega até ±17 ms entre aberturas (12-37: 47 na Baixa; hoje 24,6, com o mesmo 1 quadro). Tentativa de girar a fase com o vídeo a 0,9× quebrou a análise (resíduo 210 ms) e foi desfeita |
| Tarefa 2 sem corte no código | A tabela com câmera não tem etapa que ganhe 5 ms; com arquivo, a etapa grande é do Chromium |

## Fica em aberto

- **12-39 (pedido do Felipe):** o recorte pisca em algumas partes e pega o encosto da cadeira. Medir primeiro com a câmera
  dele, nos dois programas, se o Resolume também pega a cadeira.
- Vídeo de arquivo em 2 quadros numa parte das aberturas: o único remédio visto (desenhar perto da batida) atrasaria toda
  a imagem em 16 ms. Só se o Felipe disser que incomoda no show.

---
*Fase: 12-revisao-geral, Plano: 38 · Concluído: 2026-12-09*
