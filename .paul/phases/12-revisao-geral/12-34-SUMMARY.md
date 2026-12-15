---
phase: 12-revisao-geral
plan: 34
completed: 2026-12-15
description: "Stress test de vídeo e áudio com os dois projetores: repetidos/pulados zerados nos formatos comuns, loop sem quadro perdido, áudio sem buraco, 3 h a 30 qps; comparação com o Resolume dispensada"
type: Summary
about: "OpenLuz"
---

# Fase 12 Plano 34: stress test de vídeo e áudio — resumo

**Vídeo e áudio medidos quadro a quadro com as duas saídas abertas. Consertos entraram na beta.18 e na beta.19.
Felipe fechou em 2026-12-15: "deixa a comparação pra lá, se ele passou no stress test de 3 h tá bom".**

Tabelas completas: `12-34-ESTRESSE.md`.

## Critérios de aceite

| Critério | Resultado | Notas |
|----------|-----------|-------|
| AC-1: Clipes de prova | Aprovado | contador de quadros, clique+flash, tom (tools/estresse) |
| AC-2: Sem quadro pulado/repetido | Aprovado nos formatos comuns | 1080p30/60, 4K H.264/HEVC, VP9: 0 + 0; limites de formato listados no ESTRESSE |
| AC-3: Loop, disparo, ré, velocidade | Aprovado com limites | Lízu liso em ré, vai e volta, 0,25×–4×; vídeo comum de GOP longo picado na ré (formato) |
| AC-4: Áudio | Aprovado | 0 buracos/estalos na volta do loop; som 44–57 ms depois do desenho, deriva ≤ 10 ms |
| AC-5: Horas seguidas | Aprovado | 3 h, 30–31 qps, +6 % de memória após 30 min, 0 exceção |
| AC-6: Nada quebra | Aprovado | selftest 75/75; baterias 29/30 (ia = Ollama não instalado) |
| AC-7: Volta do loop | Aprovado | ≤ 1 quadro da composição por volta; Lízu 0 |
| AC-8: Comparado com o Resolume | Dispensado | decisão do Felipe em 2026-12-15; ferramenta pronta em tools/estresse/resolume-mede.py |

## Commits principais

9547aae, 5fa86e8, 8250618, 0b14777, 6186504, 91b7d68, f7a135d, 7b8bb9f (efeitos-resolume, publicados com a beta.18/19)

## Limites que ficaram (não são defeito)

Ré em vídeo comum de GOP longo; 4K a 100+ Mb/s em muitas camadas; 4× em vídeo comum; Lízu a ~170 Mb/s a 1×.
O botão Preparar (Lízu) resolve a maioria.

---
*Fase: 12-revisao-geral, Plano: 34 · Fechado: 2026-12-15*
