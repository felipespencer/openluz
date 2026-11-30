---
phase: 02-efeitos-do-resolume
plan: 14
subsystem: motor
tags: [webgl2, glsl, mixers, resolume, rea]
provides:
  - modos de mistura da camada, do grupo e da transição com a conta do Resolume 7.29 (129 de 168 fotos iguais pixel a pixel)
  - Luma Key sem suavidade por padrão; to Color laranja com Exposição (liga/desliga)
  - sondas/mistura.py, compare/mistura-nosso.mjs, tools/mistura-check.mjs
key-files:
  created: [tools/compare/sondas/mistura.py, tools/compare/mistura-nosso.mjs, tools/mistura-check.mjs, tools/compare/clips/mixA.png, tools/compare/clips/mixB.png]
  modified: [app/mixers.js, app/engine.js, app/panels.js]
key-decisions:
  - "Contas lidas no Arena.exe pelo REA (pedido do Felipe) e reescritas com código nosso; nenhum texto de shader do Resolume no repositório"
  - "Geométricos e de sorteio ficam para o 02-15 (no Resolume estão no código nativo)"
completed: 2026-11-30
description: "Modos de mistura iguais ao Resolume 7.29 (129 de 168 fotos idênticas), achados pelo REA e reescritos com código nosso"
type: Summary
about: "OpenLuz"
---

# Fase 2, plano 14: modos de mistura entre camadas

**Os modos de mistura saem iguais ao Resolume 7.29: 129 de 168 fotos (56 modos × 100/50/25 %) idênticas pixel a pixel.**

## Causa do "não funciona"

No Resolume os modos tipo Photoshop usam o fader em duas metades: até 50 % vão do de baixo até a mistura cheia; de 50 a 100 % vão
da mistura até "camada por cima". Com a camada em 100 %, Add/Multiply/Screen saem iguais ao Alpha — no Resolume também (medido).
O OpenLuz já tinha essa regra; o que estava errado eram as contas de vários modos (abaixo). Para misturar no fader inteiro existem os "50".

## Critérios de aceite

| Critério | Status | Notas |
|---|---|---|
| AC-1: defeito reproduzido e causa | Passou | regra das duas metades medida; contas erradas listadas abaixo |
| AC-2: principais ≤ 2 em 100 e 50 % | Passou | todos 0,0 (Chroma Key fora: não existe no Resolume) |
| AC-3: o resto medido | Parcial | Photoshop, "50", chaves, cores, RGB, B&W, Cut, Displace = 0,0; geométricos iguais só em 100 %; de sorteio não batem por quadro → 02-15 |
| AC-4: grupo, transição, projetores, regressão | Passou | mistura-check 48/48 (motor 29,7 qps, saídas 61); compila 104/0; selftest 75; 30 baterias (modelo3d com o glb local 13/13) |

Checkpoint: Felipe no programa, 2026-11-30: "acho que os modos de mistura estão corretos". Folhas: https://claude.ai/artifact/KMj2kuqTpL3PfDtKuYNQNC

## O que mudou

- Refeitos pela conta do Resolume: Soft Light (forma pegtop), Luma Key / Luma Key I (limiar por 1 − brilho, pesos 0,30/0,59/0,11; na transição o antigo sai pelo brilho), Luma Is Alpha, 50 Mask, 50 Distance, B&W (média dessaturada, sem a regra de transparência), RGB (canal a canal), Meta Mix, Cut (troca sem pôr por cima), Displace (deslocamento inteiro, borda repetida), to Black / to White / to Color.
- to Color: cor padrão #ff3716 e Exposição ligada; "to Color Exposure" virou alias (no Resolume é um liga/desliga).
- Luma Key e Luma Key I nascem com suavidade 0.
- Push, Rotate, Cube, Zoom, Side by Side, Wipe, Multi Task e os de sorteio trabalham como transição também na camada (no fim fica só a camada).

## Desvios

- Primeira captura do Resolume estragada por um Triangulate que sobrou na camada 1 (autosave do 02-13); a sonda agora limpa os efeitos e desliga as outras camadas antes de medir.
- A 7.29 foi instalada no meio; os shaders de mistura são os mesmos da 7.28 (conferido).

## Pendências

- 02-15: geométricos e de sorteio no meio do fader.
- Nada commitado.

---
*Fase: 02-efeitos-do-resolume, Plano: 14 · Concluído: 2026-11-30*
