---
phase: 02-efeitos-do-resolume
plan: 13
subsystem: efeitos
tags: [webgl2, glsl, malha-3d, profundidade, resolume, gabarito]
requires:
  - phase: 02-efeitos-do-resolume
    provides: gabarito (tools/compare, confere.mjs, folha.py) e as fotos do Resolume 7.28
provides:
  - Triangulate pela regra medida (28,51 → 0,51)
  - passo de malha 3D no motor (engine.meshPass, com profundidade e mipmap opcional)
  - Sphere sobre icosfera (esfera lisa 1,97; média 41,21 com pontas por sorteio nosso)
  - Stingy Sphere sobre icosfera (6,65 → 2,22)
affects: [efeitos 3D futuros, Depth (fora da v0.3)]
key-files:
  created: [tools/esferas-check.mjs, tools/compare/sondas/triangulate.py, tools/compare/sondas/triangulate_modelo.py, tools/compare/sondas/esfera.py]
  modified: [app/effects-r6.js, app/engine.js, tools/compare/confere.mjs, tools/compare/sondas/README.md]
key-decisions:
  - "Sphere: esfera exata, pontas parecidas por ruído nosso, nota real registrada no lugar da meta 6 (Felipe, \"1\")"
patterns-established:
  - "Efeito com def.mesh: { chave, gera, vs, fs, mip } desenha uma malha com profundidade e entrega a textura uMesh (unidade 9) ao fx(uv)"
completed: 2026-11-26
description: "Triangulate igual ao Resolume (0,51), Stingy Sphere perto (2,22) e Sphere com a esfera igual e pontas próprias, sobre uma malha 3D nova no motor"
type: Summary
about: "OpenLuz"
---

# Fase 2, plano 13: Triangulate, Sphere e Stingy Sphere

**Triangulate pela regra medida (0,51), passo de malha 3D com profundidade no motor, Stingy Sphere a 2,22 e Sphere com a esfera igual ao Resolume (1,97 sem pontas) e pontas por sorteio nosso (média 41,21).**

## Critérios de aceite

| Critério | Status | Notas |
|---|---|---|
| AC-1: Triangulate ≤ 6, cada foto ≤ 10 | Passou | 28,51 → 0,51; pior foto Levels_7.75 = 0,72 |
| AC-2: malha 3D com profundidade, ~30 qps com os dois projetores | Passou | esferas-check 15/15; motor 29,9 qps, saídas 61 qps (SAMSUNG 1920×1080 e 23MP55 1080×1920), pixel lido da janela de saída pelo CDP |
| AC-3: Sphere ≤ 6 | Trocado pela decisão "1" | Nota real registrada: 41,21 (o antigo marcava 36,9). Extrusion_0 = 1,97; o resto da diferença é o lugar das pontas |
| AC-4: Stingy Sphere ≤ 2 sem som | Quase | 2,22; acima só com a esfera colada na câmera (Zoom_1 18,52; Sphere_size_1 ~13) |
| AC-5: compila, selftest, 30 baterias, esferas-check | Passou | compila 104/0; selftest 75; 30 baterias (modelo3d com tools/compare/clips/esfera-300k.glb, 13/13); strokes-check 14/14. Log: tools/compare/saida/bat/run-0213.txt |

Checkpoint final: folhas conferidas pelo Felipe ("ok", 2026-11-26) — https://claude.ai/artifact/7X1VwY4KyZM5t16jaHNPAF

## Regras medidas

- **Triangulate:** cada nível tem lado 2/3 do anterior, com vértice no centro; a cor vem do meio da altura da fileira, na vertical do centro do triângulo (bilinear); brilho (2R + 3G + B)/6; d = ceil(1/lum) − 2. Flip True desce enquanto min(d, L−1) > l; Flip False limita pelo pai (T = min(T, l + L−1−min(d, L−1))). Threshold usa o mesmo brilho e deixa transparente.
- **Sphere:** icosaedro (0, ±1, ±φ) subdividido floor(Resolution × 5) vezes; raio 0,983 × Size; câmera de 60° a 1,89 − 1,70 × Zoom; luz saindo da câmera (z da normal vista); cor em (|z|, |y|) da normal do objeto × ColorContrast; pontas multiplicativas (Gradient 10·n⁵, Value/Fractal 10·n).
- **Stingy Sphere:** a mesma icosfera; imagem em latitude/longitude com u + 0,25; luma 601; raio 0,3543 × (Size + Extrusion × luma) (aditivo); câmera a 3,5366 − 3,1539 × Zoom; cor por vértice; sem luz.

## Arquivos

| Arquivo | Mudança |
|---|---|
| app/effects-r6.js | Triangulate refeito; icosfera, ESF_VS/FS, STG_VS/FS; defs Sphere e Stingy com `mesh` |
| app/engine.js | `meshPass` (FBO com DEPTH_COMPONENT24, VAO por `chave`, mipmap opcional) e uMesh na unidade 9 |
| tools/compare/confere.mjs | não troca a definição quando ela tem funções aninhadas (mesh.chave/gera) |
| tools/compare/sondas/triangulate.py, triangulate_modelo.py, esfera.py | sondas no Resolume e modelo numpy |
| tools/compare/sondas/README.md | seção do Triangulate |
| tools/esferas-check.mjs | bateria nova (15 itens, com os dois projetores) |

## Desvios

- AC-3 trocado por decisão do Felipe ("1"): o ruído do Resolume não se mede por fora; ficou o tamanho e a quantidade das pontas pela silhueta, não o lugar.
- confere.mjs serializava a definição em JSON e perdia mesh.chave/gera (efeito passava a imagem crua, ~117 em toda foto) — consertado.
- Sondas: marca d'água do demo a cada ~61 s estragava captura — captura dupla com repetição.

## Pendências

- Nada commitado (commit só quando o Felipe pedir).
- Stingy Sphere com a esfera colada na câmera (Zoom 1, Size 1) segue longe.
- Phase 2 segue aberta: 02-11 (CRT) pausado.

---
*Fase: 02-efeitos-do-resolume, Plano: 13 · Concluído: 2026-11-26*
