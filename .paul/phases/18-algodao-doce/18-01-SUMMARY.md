---
phase: 18-algodao-doce
plan: 01
subsystem: desempenho, interface
tags: [electron, memória, utilityProcess, onnxruntime-node, maquete, cdp]

requires:
  - phase: 12-revisao-geral
    provides: Saída avançada com 2 projetores, controle da câmera (12-28)
provides:
  - medidas de memória, processador e qps de cada parte do OpenLuz com os 2 projetores
  - resposta: o Algodão-doce é um modo do mesmo programa, não um app à parte
  - proposta Fica/Sai e maquete aprovada (algodao-doce-mockup.html)
affects: [18-02]

tech-stack:
  added: []
  patterns: ["medir numa cópia do app (D:/algodao-medir) trocando módulos por Proxy vazio que exporta os mesmos nomes"]

key-files:
  created: [tools/algodao-medir.mjs, tools/algodao-medir-resultado.json, .paul/phases/18-algodao-doce/18-01-MEDIDAS.md, algodao-doce-mockup.html]
  modified: []

key-decisions:
  - "Modo dentro do mesmo programa, atalho --algodao, não app à parte (medida: 808 MB contra 1.348)"
  - "O ganho é um só: o recorte de fundo ligado sempre na abertura (app.js:118 seg.start) custa ≈550 MB"
  - "Texto e Câmera FICAM, com botões na barra (pedidos do Felipe); Seguir rosto fica fora (≈365 MB) até ele decidir"

duration: ~1 dia (noite de 2026-12-02 a 2026-12-03, com 4 rodadas de pedidos na maquete)
completed: 2026-12-03
description: "Algodão-doce medido (≈770 MB com texto e câmera contra 1.348 do normal, 2 projetores, 30/60/60 qps) e maquete aprovada"
type: Summary
about: "OpenLuz"
---

# Phase 18 Plan 01: Algodão-doce: medir e maquete Summary

**O Algodão-doce cabe num PC de 4 GB dentro do mesmo programa: ≈770 MB com texto e câmera, contra 1.348 MB do normal, com os 2 projetores a 60 qps. Quase toda a economia vem de não ligar o recorte de fundo na abertura. A maquete foi aprovada.**

## Acceptance Criteria Results

| Criterion | Status | Notes |
|-----------|--------|-------|
| AC-1: Medidas com os 2 projetores | Pass | 14 situações em `tools/algodao-medir-resultado.json`. Electron vazio 467 MB, normal 1.348 (repetido 1.319), Algodão-doce 808/789, com texto 764/778, com texto e câmera 767/751, com Seguir rosto 1.132. Motor 30 qps e as duas saídas 60 qps em todas |
| AC-2: Resposta sobre o "app à parte" | Pass | Não precisa: o Electron sozinho já gasta 467 MB, e o modo dentro do programa cabe com folga em 4 GB |
| AC-3: Lista do que fica e do que sai | Pass | Tabela em 18-01-MEDIDAS.md e na maquete. Saem IA, laser, Automape, conector, webcam virtual e APC40; ficam texto, câmera, 4 camadas, efeitos leves, Saída avançada inteira; Prévia desligada; Ctrl+Z com 3 passos |
| AC-4: Maquete aprovada | Pass | "acho que tá legal" (2026-12-03, passado pela sessão felip-4f), vendo a versão com as abas de controles. Conferida com cliques, arrasto e teclado reais por CDP: 35/35 |

## Accomplishments

- Achado que vale também para o modo normal: `app/app.js:118` liga o `Segmenter` 2 s depois de abrir, sempre, e o processo nativo "OpenLuz segmentação" custa ≈550 MB mesmo sem ninguém usar o Background Removal.
- O resto (laser, Automape, conector, editor de texto, câmera, webcam virtual, APC40) custa menos de 30 MB cada, dentro do ruído de ±30 MB entre duas medidas iguais.
- Maquete com botões **T Texto** e **◉ Câmera** (clique põe na 1ª casa vazia da camada escolhida, arrastar também), painel de controles com abas e o desenho nos 2 projetores.

## Files Created/Modified

| File | Change | Purpose |
|------|--------|---------|
| `tools/algodao-medir.mjs` | Created | Medidor: copia o app para D:/algodao-medir, troca módulos por vazio, sobe 2 telas nos projetores, 2 vídeos + Blur (+ câmera, + Seguir rosto), mede 30 s |
| `tools/algodao-medir-resultado.json` | Created | Números brutos |
| `.paul/phases/18-algodao-doce/18-01-MEDIDAS.md` | Created | Veredito, tabela, proposta Fica/Sai |
| `algodao-doce-mockup.html` | Created | Maquete aprovada |
| `app/`, `main.js` | Intocados | Boundary do plano |

## Decisions Made

| Decision | Rationale | Impact |
|----------|-----------|--------|
| Modo no mesmo programa ("o programa dentro for mais rápido, melhor") | Medida do AC-2 | 18-02 é um modo `--algodao`, no mesmo instalador |
| Editor de texto fica ("pra tudo tem que ter texto no algodão-doce") | Pedido do Felipe; < 30 MB | Botão T Texto na barra |
| Botão Texto funciona com clique, não só arrastar ("a pessoa não sabe que tem que clicar e arrastar") | Pedido do Felipe | O mesmo padrão vale para a Câmera |
| Câmera fica ("põe câmera também no algodão doce") | Pedido; < 30 MB e ~3% de um núcleo | Botão ◉ Câmera |
| Painel de controles com abas ("preciso de mais variáveis de tamanho etc") | Pedido | Texto: fonte, tamanho, cor, estilo, alinhar, entre letras/linhas, efeito, animação. Câmera: câmera, resolução, quadros/s, espelhar, cortar. Os dois: Transformar do painel Clipe |
| Seguir rosto fora | ≈365 MB (sobe o processo do YuNet) | Pergunta aberta para o 18-02 |

## Deviations from Plan

| Type | Count | Impact |
|------|-------|--------|
| Scope additions | 4 | Pedidos do Felipe no checkpoint (texto fica, botão por clique, câmera, controles). Medições extras de texto/câmera/Seguir rosto no mesmo medidor |
| Auto-fixed | 3 | Situação "vazio" com título errado; projetores da maquete esticados e misturados à janela do programa (pedido dele); Cortar com Espelhar cortava o lado errado |

**Total impact:** a proposta ficou mais rica do que o planejado, sem tocar em `app/`.

## Issues Encountered

| Issue | Resolution |
|-------|------------|
| Ruído de ±30 MB entre duas medidas iguais | Cada situação que importa foi medida duas vezes; partes menores que isso viram "< 30 MB" |
| A câmera medida foi a do celular (Câmera Virtual do Windows, S21), a primeira da lista | Vale como câmera ligada; a HDMI USB Camera não foi medida à parte |

## Next Phase Readiness

**Ready:**
- 18-02: `seg.start()` sob demanda (economiza ≈550 MB também no normal), atalho `--algodao`, limites (4 camadas, efeitos leves, Prévia desligada, Ctrl+Z de 3 passos), botões Texto e Câmera com clique, painel de controles.

**Perguntas abertas para o plano do 18-02:**
- Espelhar e Cortar da câmera entram também no programa normal ou ficam só no Algodão-doce?
- Seguir rosto continua fora (≈365 MB), ou entra ligando só no primeiro uso?

**Blockers:** nenhum.

---
*Phase: 18-algodao-doce, Plan: 01*
*Completed: 2026-12-03*
