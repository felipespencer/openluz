---
phase: 19-banco
plan: 02
subsystem: ui
tags: [banco, github, democracia, download]
requires:
  - phase: 19-banco
    provides: maquete democracia-mockup.html aprovada (19-01)
provides:
  - "Aba Democracia: banco de imagens no GitHub listado no programa, baixa ao pôr na grade, guarda no PC, funciona sem internet"
key-files:
  created: [tools/democracia-check.mjs]
  modified: [main.js, app/preload.js, app/browser.js, app/app.js, app/style.css, app/index.html, tools/selftest-main.js]
key-decisions:
  - "Miniaturas servidas pelo app://projecionista/banco-mini/ (a CSP só deixa imagem do app://) e guardadas em banco/.mini"
  - "Item baixado continua em Novos e só perde o selo (como na maquete)"
  - "Aprovado sem ver no programa: o Felipe estava fora do PC e respondeu 'ok' (leitura minha: aprovação da aba, não do repositório)"
completed: 2026-12-04
description: "Aba Democracia ao lado de Arquivos: lista o banco do GitHub, baixa ao arrastar para a grade com a barrinha, funciona sem internet"
type: Summary
about: "OpenLuz"
---

# Fase 19 Plano 02: Aba Democracia

**A aba Democracia lista o que está em `felipespencer/openluz-banco` (árvore do repositório + anexos das releases), separa em
Novos, GIFs, Vídeos e Imagens, baixa o arquivo só quando ele vai para a grade e guarda no PC; sem internet mostra a lista
guardada e só o que já está no PC funciona.**

## Critérios de aceite

| Critério | Status | Notas |
|---|---|---|
| AC-1: A aba e a lista | Pass | 4 botões em halftone magenta, Novos aberto com a contagem, miniatura de verdade (320 px decodificada), ▶ nos vídeos, busca, "em dia · 5 arquivos"; README e .txt ficam fora; arquivo em subpasta entra pelo tipo |
| AC-2: Novos | Pass | Tudo novo na primeira vez; baixar tira o selo; ao reabrir, Novos conta só o que chegou depois (1) |
| AC-3: Baixar ao pôr na grade | Pass | Arrasto real: barrinha sobre a casa certa (36 % no meio), vídeo 640×360 na casa, arquivo inteiro e sem .part; clicar no item e depois na casa põe sem disparar a camada; pôr de novo não baixa; download que cai não deixa arquivo nem clipe |
| AC-4: Sem internet e 404 | Pass | Lista guardada com "sem internet · só o que já está no PC"; ☁ apagado não arrasta; ✓ entra; 404 → "o banco ainda não está no ar" |
| AC-5: Nada quebra | Pass | selftest 75/75, ui, undo, keymap, grade, transport, salvar, algodao-check 30/30, ampliar-check 14/14; no Algodão-doce a aba baixa e põe na grade |

## Verificação

- `node tools/democracia-check.mjs`: 32/32 (servidor local no papel do GitHub; `FOTO=arquivo.png` grava a foto do painel)
- Foto do painel conferida a olho: as 7 abas inteiras, botões e miniaturas como na maquete

## Arquivos

| Arquivo | Mudança |
|---|---|
| `main.js` | `banco:listar`, `banco:baixar` (progresso, .part, falha limpa), miniaturas em `/banco-mini/`; `PROJ_BANCO` troca a base nos testes |
| `app/preload.js` | `projDesktop.banco` |
| `app/browser.js` | `renderBanco`, Novos por `prefs.bancoVisto`, seleção por clique |
| `app/app.js` | `putBanco` com a barrinha presa à casa; clique no item e depois na casa; aba no menu Ver |
| `app/style.css`, `app/index.html` | aba, halftone, lista; abas da direita com largura pelo nome |
| `tools/selftest-main.js` | conta de abas 6 → 7 |

## Desvios

- Miniaturas pelo processo principal em vez do endereço direto do GitHub: a CSP da página bloqueava; de quebra aparecem sem internet.
- Abas da direita passaram a ter a largura do nome (`#browserTabs span`): com 7, "Democracia" e "Composições" saíam cortadas.
- **Adiado:** criar o repositório público `felipespencer/openluz-banco` (é publicar; "ok" não é o "pode criar"). Até lá a aba diz que o banco não está no ar.
- O Felipe não viu a aba no programa: aprovou fora do PC.

## Próximo

Fase 19 fechada no código. Pendente: o repositório do banco (criar com o ok dele, ou ele cria e sobe pela página).

---
*Phase: 19-banco, Plan: 02 · Completed: 2026-12-04*
