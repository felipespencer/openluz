---
phase: 13-porta-de-entrada
plan: 06
subsystem: instalação, atualização
tags: [electron-updater, github-releases, nsis]
provides:
  - atualização automática pelas releases do GitHub (baixa quieto, instala ao fechar ou no clique)
key-files:
  created: [atualizar-main.js, tools/atualizar-check.mjs]
  modified: [main.js, app/preload.js, app/app.js, app/style.css, package.json, package-lock.json]
key-decisions:
  - "Nunca reinicia sem clique: o aviso fica no canto; fechar o programa instala"
  - "Só no programa instalado; dev e PROJ_TEST ficam sem atualizador"
  - "Bateria com instaladores de outro nome/appId (OpenLuz Teste Atualizar) e servidor local: não toca no OpenLuz instalado"
completed: 2026-12-03
description: "Atualização automática: aviso discreto, Reiniciar e atualizar, instala ao fechar, Procurar atualização e Atualizar sozinho no menu; 11/11 de ponta a ponta"
type: Summary
about: "OpenLuz"
---

# Phase 13 Plan 06: Atualização automática Summary

**O OpenLuz instalado procura a versão nova no GitHub, baixa quieto e instala quando é fechado, ou na hora pelo botão "Reiniciar e atualizar". Provado de ponta a ponta com duas versões de teste instaladas de verdade: 11/11.**

## Acceptance Criteria Results

| Criterion | Status | Notes |
|-----------|--------|-------|
| AC-1: Procura e baixa quieto, aviso discreto | Pass | Aviso no canto "OpenLuz 0.3.0-beta.91 pronto: instala quando você fechar o programa", sem janela por cima; clique real em "Reiniciar e atualizar" instalou a .91 e reabriu |
| AC-2: Instala ao fechar | Pass | OpenLuz › Sair com a atualização pronta → .91 instalada |
| AC-3: Menu | Pass | Procurar atualização… (diálogo com progresso) e Atualizar sozinho (check, salvo nas preferências) |
| AC-4: Sem rede, desligado, dev | Pass | Servidor fora: nenhum aviso, menu diz a frase de conexão; Atualizar sozinho desligado: fase "parado"; dev/PROJ_TEST sem atualizador; selftest 75/75 |
| AC-5: Publicar latest.yml e blockmap | Pendente na publicação da beta.14 | Rotina anotada na memória |

## Deviations

| Type | Impact |
|------|--------|
| Bateria | O instalador NSIS sai com 2 ao instalar versão mais velha por cima: a bateria desinstala antes e espera o desinstalador terminar. Cache do atualizador separado com extraMetadata.name |
| Selftest | Com o OpenLuz instalado aberto, o dev fecha na hora (trava de instância única): rodar com PROJ_USERDATA próprio |

## Next
Publicar a 0.3.0-beta.14 com latest.yml, .blockmap e OpenLuz-Setup.exe. Quem está na beta.13 ou antes instala uma vez pelo link.
