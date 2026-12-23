---
phase: 16-conector-ias
plan: 06
subsystem: conector
tags: [mcp, ia, saida, rec, live]
provides:
  - 10 ferramentas novas: gravar, saidas, test_card, webcam_virtual, transmissao, listar_cameras, colocar_camera, master, velocidade_composicao, volume_camada
  - estado com gravação, Test Card, webcam, transmissão, master, velocidade e volume por camada
key-files:
  modified: [app/mcp.js, app/app.js, tools/mcp-check.mjs]
started: 2026-12-22
completed: 2026-12-22
description: "Conector MCP, controle total parte 2 (saída, gravação e som); vai na 0.3.0-beta.24"
type: Summary
about: "OpenLuz"
---

# Fase 16 Plano 06: controle total, parte 2 — resumo

**Fechado em 2026-12-22 com o pedido "faz o final online pra eu mandar o instalador" e a escolha "Beta.24": a parte 2 conta como aprovada e sai na beta.24, sem teste dele na mão.**

| AC | Resultado |
|---|---|
| AC-1 REC | gravar comecar/parar igual ao botão |
| AC-2 saídas e Test Card | abrir/fechar todas ou uma tela; Test Card liga/desliga |
| AC-3 webcam e live | liga/desliga; erros explicados; chave e endereço da live nunca pelo conector |
| AC-4 câmera e som | listar e pôr câmera; master, velocidade da composição, volume e mudo da camada |
| AC-5 nada quebra | mcp-check 47/47, ui-check 18/18 |

## Desvios

- closeOutputs não estava no window.projecionista: numa rodada a saída abriu no projetor e não fechou; exposto em app/app.js e a janela fechada na hora.
- O registro do conector guarda 30 linhas: a conferência deixou de procurar "conectou", que sai da lista.
- O teste de gravação deixa dois .webm em Vídeos\OpenLuz (20261222-203956 e 204038); não apagados.
