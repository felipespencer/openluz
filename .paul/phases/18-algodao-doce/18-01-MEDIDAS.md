---
description: "18-01: quanto cada parte do OpenLuz gasta com os 2 projetores, e a proposta do Algodão-doce"
type: Reference
about: "OpenLuz"
---

# 18-01 — Medidas do Algodão-doce (2026-12-03)

## Veredito

- **Cabe num PC de 4 GB, dentro do mesmo programa.** O Electron vazio, com 1 janela e 2 saídas pretas em tela cheia
  desenhando WebGL2, já gasta **467 MB**. O OpenLuz com tudo o que pode sair desligado fica em **808 MB** (com texto e câmera, pedidos depois: ≈ 770 MB, dentro do ruído). O OpenLuz
  normal, em **1.348 MB**. Com o Windows ocupando uns 2 GB, sobra folga. Não precisa de app à parte (AC-2).
- **Quase toda a economia é uma coisa só:** o recorte de fundo. `app/app.js:118` liga o `Segmenter` 2 s depois de
  abrir, **sempre**, e isso sobe o processo nativo "OpenLuz segmentação" (onnxruntime-node + DirectML + modelos).
  Custa **≈ 550 MB**, mesmo que ninguém use o Background Removal. Sem ele, o OpenLuz cai de 8 para 7 processos e de
  1.348 para 780 MB.
- **Isso vale também para o modo normal:** ligar o recorte só no primeiro uso do Background Removal economiza os
  550 MB para todo mundo. É o primeiro passo natural do 18-02.
- **O resto quase não pesa:** laser, Automape, conector, editor de texto, webcam virtual e APC40 custam menos de 30 MB
  cada (dentro do ruído entre duas medidas iguais, 1.319 a 1.348 MB). Tirar ou não tirar é questão de interface mais
  simples, não de memória.
- **O `<script>` do onnxruntime-web no index.html não pesa** (1.344 MB sem ele contra 1.348 com).
- **Processador e quadros:** em todas as situações, motor a 30 qps e as duas saídas a 60 qps, com o pior intervalo de 17 a
  33 ms. O processador fica entre 55 e 72% de um núcleo, contra 32% do Electron vazio. O desenho do motor é o que pesa
  aqui, e o Algodão-doce não mexe nisso. Num PC fraco, o ganho de processador virá de menos camadas, efeitos leves e
  Prévia desligada (não medido aqui; ver "Não medido").
- **Abertura:** 3,3 a 3,5 s em todas as situações do OpenLuz (Electron vazio: 0,8 s). Tirar módulos não mudou a abertura.

## Como foi medido

- `tools/algodao-medir.mjs`: copia `app/` e os `.js` da raiz para `D:\algodao-medir\openluz` e, em cada situação, troca
  **na cópia** os módulos de uma parte por um módulo vazio com os mesmos nomes exportados. O programa no repositório não
  foi tocado.
- Cena igual em todas: 2 telas na Saída avançada, cada uma num projetor (SAMSUNG 1920×1080 e 23MP55 em pé);
  `vida.mp4` e `fractal.mp4` (720p h264) no ar em duas camadas, a de cima em Add 50%, Blur na de baixo; medida de 30 s.
- Memória: soma do conjunto de trabalho de todos os `electron.exe` (tasklist); processador: tempo de CPU somado no
  intervalo; quadros: `P.frames()` no motor e `requestAnimationFrame` em cada saída.
- A montagem da cena usa `.click()` e `P.putPath` direto (só preparo de cena: os cliques reais nessas telas já foram
  provados no 12-19). A maquete foi conferida com eventos reais por CDP (9/9).

## Tabela (memória com a cena no ar)

| Situação | Memória | Processos | Proc. (% de 1 núcleo) | Motor | Saídas |
|---|---|---|---|---|---|
| Electron vazio, 2 saídas WebGL2 | 467 MB | 6 | 32 | — | 60 / 60 |
| OpenLuz normal | 1.348 MB (repetido: 1.319) | 8 | 69 | 30 | 60 / 60 |
| sem recorte e rosto (e sem onnxruntime-web) | 780 MB | 7 | 66 | 30 | 60 / 60 |
| só sem `segment.js` e `face.js` | 786 MB | 7 | 66 | 30 | 60 / 60 |
| só sem o `<script>` do onnxruntime-web | 1.344 MB | 8 | 65 | 30 | 60 / 60 |
| sem laser | 1.324 MB | 8 | 58 | 30 | 60 / 60 |
| sem Automape | 1.323 MB | 8 | 55 | 30 | 60 / 60 |
| sem conector | 1.328 MB | 8 | 65 | 30 | 60 / 60 |
| sem editor de texto | 1.323 MB | 8 | 72 | 30 | 60 / 60 |
| sem webcam virtual | 1.332 MB | 8 | 63 | 30 | 60 / 60 |
| sem APC40 | 1.339 MB | 8 | 64 | 30 | 60 / 60 |
| **Algodão-doce (tudo acima fora)** | **808 MB** (repetido: 789) | 7 | 59 / 53 | 30 | 60 / 60 |
| Algodão-doce com o editor de texto | 764 MB (repetido: 778) | 7 | 59 / 56 | 30 | 60 / 60 |
| … com texto e uma **câmera no ar** | 767 MB (repetido: 751) | 7 | 62 / 54 | 30 | 60 / 60 |
| … com texto, câmera e **Seguir rosto** ligado | **1.132 MB** | 8 | 63 | 30 | 60 / 60 |

Medidas de 2026-12-03 à tarde (pedidos do texto e da câmera): a câmera foi a do celular pela Câmera Virtual do Windows
(S21 Ultra), na Camada 3, por cima dos dois vídeos. **Texto e câmera ficam dentro do ruído** (± 30 MB entre duas
medidas iguais): menos de 30 MB cada e uns 3% de um núcleo. **O Seguir rosto custa ≈ 365 MB**, porque sobe o processo
nativo do YuNet (onnxruntime-node), igual ao do recorte de fundo.

Nenhuma exceção na página em nenhuma situação. Números brutos em `tools/algodao-medir-resultado.json`.

## Proposta (AC-3)

| Parte | No Algodão-doce | Por quê |
|---|---|---|
| Recorte de fundo, rosto, ✦ IA | Sai | ≈ 550 MB; no modo normal, passa a ligar só no primeiro uso |
| Laser, Automape, conector, webcam virtual, APC40 | Sai | Pouca memória, mas interface mais simples e menos risco num PC fraco |
| Editor de texto (Canva) | **Fica**, com botão **T Texto** na barra (clique põe na 1ª casa vazia da camada escolhida e abre o ✎ Editar texto; arrastar para uma casa também) | Pedido do Felipe em 2026-12-03 ("pra tudo tem que ter texto no algodão-doce"); < 30 MB |
| Câmera (webcam e a do celular) | **Fica**, com botão **Câmera** na barra, do mesmo jeito do Texto | Pedido do Felipe em 2026-12-03 ("põe câmera também no algodão doce"); < 30 MB e ~3% de um núcleo |
| Controles do Texto e da Câmera | Painel com abas. **Texto:** fonte, tamanho (0,5–10), cor, negrito/itálico/maiúsculas, alinhar, ↔ entre letras (−20–100), ↕ entre linhas (50–250 %), efeito (os 12 do editor) com força e cor, animação (as 8) por letra/palavra/linha/caixa. **Câmera:** câmera, resolução, quadros/s, espelhar e cortar (estes dois são novos). **Os dois:** Transformar do painel Clipe (Posição X/Y −200–200, Escala/Largura/Altura 0–1000 %, Giro ±180°, Opacidade 0–100 %) | Pedido do Felipe em 2026-12-03 ("preciso de mais variáveis de tamanho etc") |
| Seguir rosto (IA YuNet) | Sai, **decisão dele** | ≈ 365 MB a mais (767 → 1.132 MB): se entrar, só deve ligar no primeiro uso, como o recorte |
| Camadas | Até 4 | Processador e memória de vídeo por camada |
| Efeitos | Só os que não guardam quadros (sai Trails, Delay RGB, Bloom, Slice Delay, Background Removal, Seguir rosto) | Os de fila de quadros guardam texturas na placa |
| Prévia | Desligada | Um desenho a menos por quadro |
| Ctrl+Z | 3 passos | Pedido de 2026-11-06 |
| Saída avançada, 2 projetores, soft edge, máscaras | Fica inteira | É o motivo de existir |

**Como entra:** atalho "OpenLuz Algodão-doce" com `--algodao` no mesmo instalador, como o `--lizu`. Num PC com 4 GB ou
menos, o modo normal pergunta uma vez. **Como volta:** OpenLuz › Reabrir no modo normal (salva e reabre).
**Composições:** as mesmas nos dois modos. Ao abrir uma com coisa desligada, um diálogo lista o que não vai aparecer;
nada é apagado do arquivo.
**Como os módulos deixam de carregar (18-02):** os imports fixos do `app.js` das partes que saem viram `import()` sob
demanda, e o `seg.start()` da linha 118 sai da abertura e passa a acontecer no primeiro uso.

## Não medido

- Processador e quadros num PC fraco de verdade: aqui é uma RTX 2070 Super; o teste do amigo de 4 GB fica para depois
  da construção, com o relatório automático.
- Quanto economizam o limite de camadas, a Prévia desligada e os efeitos leves (dependem de construir o modo).
- Vídeos pesados (4K, HEVC): a cena usa vídeos 720p de propósito, como num show feito em PC fraco.
