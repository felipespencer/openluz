---
phase: 21-adesivos-camera
plan: 02
subsystem: efeitos
tags: [onnx, yunet, mediapipe-hands, webgl, adesivos]
requires:
  - phase: 21-01
    provides: prova dos detectores (5 pontos do YuNet, palma + 21 pontos da mão) e maquete aprovada
  - phase: 11
    provides: processo nativo do Seguir rosto (face-native.js)
provides:
  - efeito Adesivos (PNG preso na cara, olhos, boca, nariz e mão, ordem trocável)
  - pontos do rosto e das mãos no processo nativo (pedido 'pontos')
affects: [algodao-doce, face, efeitos]
key-files:
  created: [app/adesivos.js, app/maos-native.js, app/vendor/maos/, app/adesivos/*.png, tools/adesivos-check.mjs, tools/adesivos/ac5.mjs, tools/adesivos/gera-exemplos.mjs]
  modified: [app/face-native.js, app/face.js, app/engine.js, app/panels.js, app/effects.js, app/effects2.js, app/app.js, app/style.css, tools/compare/saida/bat/baterias.mjs]
started: 2026-12-11
completed: 2026-12-15
description: "Efeito Adesivos no OpenLuz: PNGs presos ao rosto e às mãos de qualquer imagem, detectados no processo nativo (~4 ms), aprovado na webcam do Felipe"
type: Summary
about: "OpenLuz"
---

# Fase 21 Plano 02: Efeito Adesivos — resumo

**Efeito Adesivos no programa: PNGs presos na cara, olhos, boca, nariz ou mãos, acompanhando o movimento, na ordem da lista.
Felipe testou com a webcam dele em 2026-12-15: "ta legal".**

## Critérios de aceite

| Critério | Resultado | Notas |
|----------|-----------|-------|
| AC-1: Pontos do rosto e das mãos no processo nativo | Aprovado | 5 pontos do YuNet + palma/21 pontos da mão; ~4 ms por quadro no programa; rosto-check 21/21 |
| AC-2: Desenha preso e na ordem | Aprovado | adesivos-check: pontos a 0,1 px da prova (limite 8 px); ordem da lista conferida |
| AC-3: Painel igual à maquete, mouse de verdade | Aprovado | CDP Input.dispatch*; lista arrastável, Exemplos ▾, + PNG, Preso em, controles, Desfazer |
| AC-4: Guarda e abre | Aprovado | serial do efeito leva f.adesivos; cópia do efeito tem lista própria; PNG ausente marcado |
| AC-5: Não pesa no show | Aprovado | 2 saídas, 1080p, 2 min: 30–31 qps, 0 exceção; sem o efeito o detector não sobe; +460 MB com o efeito |
| Checkpoint com a webcam | Aprovado | 2026-12-15, "ta legal" |

## Verificação

- adesivos-check 34/34; rosto-check 21/21
- selftest + baterias isoladas 30/31 em 2026-12-12 (ia reprova só por falta do Ollama, como antes); adesivos entrou na lista
- Instalador: `app/**/*` no electron-builder já leva `app/vendor/maos` e `app/adesivos`

## Commits

| Commit | Descrição |
|--------|-----------|
| `5f89a52` | efeito Adesivos (detector, motor, painel, exemplos, bateria) |
| `598f50b` | AC-5 (2 saídas, 2 min) e regressão 30/31 |

Branch `efeitos-resolume`, só local (push só com "publica").

## Desvios do plano

| Desvio | Por quê | Impacto |
|--------|---------|---------|
| Detector de mãos num arquivo próprio (`app/maos-native.js`), chamado pelo face-native.js | Deixar o face-native.js pequeno e o Seguir rosto intocado | Nenhum; mesma porta, sessões das mãos só sobem no primeiro pedido |
| face.js ganhou `portaPontos` (5 linhas) para repartir a porta | O Adesivos usa o mesmo processo; a fronteira pedia comportamento igual, não arquivo intocado | rosto-check 21/21 |
| effects.js: `adesivos` em PESADOS e cloneFx copia a lista | Algodão-doce esconde o efeito; cópia não pode dividir a lista | Nenhum shader de outro efeito mudou |

## Pendências

- 3D preso no rosto e máscara que deforma: depois (fora do escopo)
- Nada publicado: entra na próxima beta quando o Felipe disser "publica"

---
*Fase: 21-adesivos-camera, Plano: 02 · Fechado: 2026-12-15*
