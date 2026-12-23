---
description: "OpenLuz — milestone and phase structure"
type: Roadmap
about: "OpenLuz"
---

# Roadmap: OpenLuz

## Overview

O OpenLuz já nasceu com o grosso do Resolume feito (release 0.1.0 para Windows em 2026-10-15).
Este roadmap começa daí: o próximo marco leva o programa do "funciona no PC do Felipe" ao
"mapeia sozinho, está provado no equipamento real e sai nas três versões". O `ROADMAP.md` da
raiz continua sendo a lista detalhada do que veio do Resolume e do que está feito.

## Current Milestone

**v0.3 Igual ao Resolume e redondo** (v0.3.0)
Status: In progress (aberto em 2026-11-20; 0.3.0-beta.3 já pública)
Meta: o OpenLuz para Windows sem arestas no uso de show (dois projetores, vídeos pesados, efeitos), o mais parecido
possível com o Resolume, e as pendências do v0.2 fechadas com sim ou não. Fases carregadas do v0.2 com os mesmos
números (os planos e pastas continuam valendo).

## Completed Milestones

<details>
<summary>v0.2 Automape e provas no equipamento — 2026-11-20 (v0.2.0 publicada em 2026-11-11)</summary>

| Phase | Name | Plans | Completed |
|-------|------|-------|-----------|
| 7 | Saída avançada | 16/16 | 2026-11-16 |
| 8 | Webcam virtual | 1/1 | 2026-11-02 |
| 11 | Câmera que segue o rosto | 1/1 | 2026-11-09 |

Registro em `.paul/MILESTONES.md`; roadmap como estava em `.paul/milestones/v0.2.0-ROADMAP.md`. As demais fases
passaram abertas para o v0.3.

</details>

### Corte da v0.2.0 (2026-11-11, histórico)

O Felipe, cansado de o programa nunca acabar ("tou meio cansado de ficar so tendo ideias e ele nunca acaba"), perguntou
o que falta para dizer que está pronto. Propus o corte abaixo e ele respondeu "Toca a ficha!" — leitura minha: topou.

**A v0.2.0 é o OpenLuz para Windows, estável, com o que já existe funcionando.** Fica pronta quando:

1. Os seis lotes de consertos graves da Fase 12 estiverem feitos (12-02 a 12-07).
2. As três pendências dele estiverem fechadas com sim ou não: Higgsfield (09-03, colar a chave e gerar uma imagem),
   Modelos 3D (10-01, aprovado ou não) e Slice Delay/Strokes (02-08: se ele não for arrastar as slices no Resolume
   agora, os dois saem da v0.2.0).
3. Ele fizer **um show de verdade só com o OpenLuz** (a meta do PROJECT.md). Em 2026-11-11 ele contou que já fez um show ("Fiz um show sim!! No dia da vitoria de lula"); falta confirmar se foi só com o OpenLuz.
4. A v0.2.0 for publicada no GitHub sem o "beta", com o README em dia.

**Fica para a v0.3 em diante** (não entra mais nada disso antes da v0.2.0): celular em várias fontes e plugins (Fase 3),
versão web (5) e Android (6), os efeitos de profundidade e o resto da lista do Resolume (02-09 em diante), IA do
Automape em fotos novas (01-04, 01-05), laser e APC40 no equipamento (Fase 4, a não ser que o show dependa deles),
domo, modo Leve, reação ao som completa, e as melhorias de estrutura da revisão (identidade estável de camada e clipe,
Prévia separada do ar, os 30 quadros, bateria única) junto com o resto da lista de achados do 12-01.

**Regra até lá:** ideia nova vai para a lista da v0.3, não para o código.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with [INSERTED])

Marco v0.3 (fases carregadas do v0.2; 7, 8 e 11 fechadas no v0.2):

| Phase | Name | Plans | Status | Completed |
|-------|------|-------|--------|-----------|
| 1 | Automape | 3/5 | Parada (01-04, 01-05 a confirmar) | - |
| 2 | Efeitos do Resolume | 9 fechados | In progress (02-08 Strokes; 02-11 CRT pausado) | - |
| 3 | Celular e plugins | 0 | Maquete celular-fontes-mockup.html esperando o aprovado | - |
| 4 | Provas no equipamento (laser e APC40) | 0 | Not started | - |
| 5 | Versão web | 0 | Not started | - |
| 6 | Versão Android | 0 | Not started | - |
| 9 | Editor de texto | 2/3 | 09-03 no checkpoint (chave do Higgsfield) | - |
| 10 | Modelos 3D | 0/1 | 10-01 no checkpoint | - |
| 12 | Revisão geral | 16 fechados | In progress (12-03 a 12-07 sem o aprovado; 12-12 teste do cabo) | - |
| 13 | Porta de entrada | 4/5 | 13-01 no checkpoint (publicar a página) | - |
| 14 | Saída 3D | 0/1 | 14-01 no checkpoint (maquete e cinco perguntas) | - |
| 17 | OpenLuz Lízu | 3/3 | Complete | 2026-12-03 |
| 18 | Algodão-doce (modo super leve, 2 projetores) | 4/4 | 18-01 a 18-04 fechados em 2026-12-03 | - |
| 19 | Democracia (banco de imagens que todos recebem) | 2/2 | Complete (repositório openluz-banco no ar, vazio) | 2026-12-04 |
| 20 | Ampliar a Composição e a Prévia (⤢) | 1/1 | Complete | 2026-12-04 |
| 22 | Visual próprio (tema CMYK, cantos, gel Aqua) | 1/1 | Completa | 2026-12-22 |
| 21 | Adesivos na câmera (PNG preso na cara, olho, boca, mão) | 2/2 | Complete (efeito Adesivos, sem publicar) | 2026-12-15 |

## Phase Details

### Phase 1: Automape

**Goal:** mapear sozinho a partir de uma foto tirada da posição da lente do projetor: o
programa avisa de onde tirar a foto, recebe a foto, fatia a imagem em slices e abre uma caixa
de diálogo junto de Saída › Avançada para a pessoa conferir e aplicar.
**Depends on:** Nothing (Saída avançada já existe)
**Research:** Likely (como detectar as superfícies na foto no navegador: contornos/polígonos
sem biblioteca pesada vs. modelo ONNX; como alinhar a foto ao quadro do projetor)

**Scope:**
- Maquete HTML do fluxo (aviso → foto → diálogo) para aprovação, antes de construir
- Detecção das regiões/superfícies na foto e conversão em slices (entrada + forma de saída)
- Diálogo do Automape integrado à Saída avançada, com ajuste manual depois
- Teste automático e verificação por CDP

**Plans:**
- [x] 01-01: maquete `automape-mockup.html` com o fatiamento da foto funcionando; aprovação do Felipe
- [x] 01-02: REC vira clipe (botão REC na barra; a gravação entra na grade) — pedido de 2026-10-22, feito antes do Automape no programa
- [x] 01-03: `app/automape.js` + Saída › Automape… + botão na Saída avançada + malha projetada + editor + máscaras e slices de verdade; selftest e verificação por CDP
- [ ] 01-04: IA em fotos novas (SAM local em ONNX ou Claude) e o Automape como ferramenta do conector da Fase 16 (o MCP passou para lá em 2026-11-30) (pedido de 2026-10-21, a confirmar)
- [ ] 01-05: IA de profundidade na foto (modelo monocular em ONNX, como o "tirar o fundo"): separar superfícies por profundidade e prévia 3D do mapeamento (pedido de 2026-10-21, a confirmar)

### Phase 2: Efeitos do Resolume

**Goal:** todos os efeitos, fontes e mixers do Resolume no OpenLuz, iguais por fora (mesmo
nome, mesmos controles, mesmas faixas, mesmos presets) e iguais na tela, conferidos lado a lado
com o Resolume com os mesmos valores. Pedido de 2026-10-25 ("não quero efeitos próprios, quero
copiar"): copiar o COMPORTAMENTO, escrevendo cada efeito do zero; nada de shader, patch `.wired`
ou código tirado do Resolume (repo público GPL; risco de remoção do repositório).
**Depends on:** Phase 1 (ordem de prioridade do Felipe: antes de "Celular e plugins")
**Research:** Likely (como capturar o Resolume e o OpenLuz com os mesmos valores e comparar a
imagem automaticamente; licença de cada modelo de `ai-models/` antes de embarcar)

**Scope:**
- Situação em 2026-10-25: `app/effects.js` + `effects2.js` já têm, por nome, quase toda a lista de efeitos de fábrica do catálogo (falta Text Animator); o trabalho é deixar cada um IGUAL na tela e nos controles, e trazer os 23 do Wire (só Background Removal existe)
- Ferramenta de comparação lado a lado (mesma imagem de entrada, mesmos valores, diferença por pixel)
- Efeitos de fábrica igualados em lotes. **1º lote, escolhido pelo Felipe: Delay RGB, Trails, Threshold**, completado com os mais usados do Resolume
- Os 23 do Wire (CRT, Strokes, Tilt Shift, Grid Cloner, Depth…) refeitos pelo resultado e pelos controles, não nó por nó
- Modelos públicos de `ai-models/` (Depth Anything, MiDaS, MODNet, PP-HumanSeg), conferida a licença, para Background Removal e efeitos de profundidade
- Ficha e controles no modelo do Wire: tipo (fonte/efeito/mixer), nome, autor, descrição, identificador, controles em ordem e grupos com mínimo/máximo/unidade/tipo de controle, presets

**Plans:**
- [x] 02-01: bancada lado a lado (REST do Resolume + CDP do OpenLuz + captura + diferença por pixel), fichas de controles pela API, e o 1º lote igualado: Delay RGB, Trails, Threshold — fechado em 2026-10-30; de quebra Background Removal, Shape Mask, YouTube e celular (SUMMARY)
- [x] 02-02: Acuarela, Tilt Shift e CRT — fechado em 2026-11-02 com a beta.44; presets do CRT e outras diferenças abertas no SUMMARY
- [x] 02-03: grade de clipes igual à do Resolume (miniatura no ar, nome na Prévia, ▶/■ de coluna, verde-água) — fechado em 2026-11-03 com a beta.47
- [x] 02-04: camadas e decks como no Resolume — fechado em 2026-11-05 com a beta.49
- [x] 02-05: Text Block e Text Animator iguais ao Resolume — fechado em 2026-11-05 com a beta.51
- [x] 02-06: Texto com IA (✦ Montar com IA; Gemini, Groq, Ollama, Claude) — fechado em 2026-11-05 com a beta.52
- [x] 02-07: Grid Cloner, SearchLight, WarpSpeed, LUT — fechado em 2026-11-06 com a beta.53
- [x] 02-08: Slice Delay e Strokes — fechado no papel em 2026-11-22: Strokes refeito no 02-12; Slice Delay fora da v0.3
- [x] 02-09: gabarito dos efeitos (fotos do Resolume em disco, confere offline) e três rodadas de igualar — feito em 2026-11-12/13 SEM plano; registrado depois em 02-09-SUMMARY.md, sem checkpoint do Felipe
- [x] 02-10: Distortion (3,52 → 0,00) e Tunnel (21,6 → 3,63) pelas sondas — fechado em 2026-11-13 ("aprovado"); o CRT não coube (28,86 medido) e foi para o 02-11
- [ ] 02-11: CRT em plano próprio (sondas em resolução cheia, controle por controle) — aprovado e PAUSADO em 2026-11-13 na Tarefa 1 ("vamos deixar esses efeitos pra depois"); retoma depois do pente fino
- [x] 02-12: Strokes refeito pelas medidas (33 de 33 na folga, seis presets, controle Pincel); WarpSpeed 2,09 → 1,59; Tunnel 3,63 → 2,94 — fechado em 2026-11-22 ("Faz"); Bloom não melhorou (voltas 4 e 5 e Knee em aberto), Twist do Tunnel em aberto
- [x] 02-13: Triangulate, Sphere, Stingy Sphere (malha 3D no motor) — FECHADO em 2026-11-26 (Triangulate 0,51; Stingy 2,22; Sphere 41,21 com pontas nossas); plano criado em 2026-11-25; sorteados aprovados a olho. **Fora da v0.3 (decisão do Felipe, 2026-11-13): os seis Depth e o Slice Delay**
- [x] 02-14: modos de mistura entre as camadas (Add, Multiply, Screen etc.) iguais ao Resolume — pedido do Felipe em 2026-11-27: "tentei usar os modos de mistura entre as layer e ta tudo errado, nao funciona". Medir cada modo no Resolume pelo gabarito (duas camadas, opacidade 100 e 50) antes de mexer; plano criado em 2026-11-30
- [x] 02-15 DISPENSADO em 2026-11-30 ("acho que o que tem já tá bem"): misturas geométricas e de sorteio iguais ao Resolume no meio do fader (Push, Zoom, Cube, Rotate, Side by Side, Multi Task, Shift RGB, Wipe Ellipse, Meta Mix; Noisy, Static, JitterBug, Twitch, Parts, Dissolve, TimeSwitcher) — ficam no código nativo do Arena.exe, não nos shaders; REA desmontando (pedido do Felipe: "use o REA")

### Phase 3: Celular e plugins

**Goal:** o celular vira controle do OpenLuz pela rede (QR code, nada para instalar) com quatro
modos — Desenhar, Toque, Pads e Controle —, em pé e deitado; o desenho do celular é um clipe;
o OpenLuz ganha um sistema de plugins (pasta com `plugin.js`: fonte ou efeito, parâmetros,
toque) e os primeiros quatro plugins são de física em tempo real: Fluido (fogo, fumaça, tinta),
Partículas, Rastro neon e Bolinhas. Pedido de 2026-10-25, a partir de um reel de plugin de
física para o Resolume controlado pelo celular.
**Depends on:** Phase 2 (ordem de prioridade do Felipe: depois do Automape e dos efeitos do Resolume)
**Research:** Likely (servidor no Electron para o celular: WebSocket na rede local e descoberta
por QR; como carregar plugins de uma pasta com segurança; simulação de fluido em WebGL2 dentro do
`engine.js`; na versão web só o mouse, no Android o toque direto na tela)

**Scope:**
- Maquete aprovada antes de construir (feita em 2026-10-25: `plugins-celular-mockup.html`)
- Sistema de plugins: pasta `Documentos/OpenLuz/plugins`, plugin aparece em Fontes/Efeitos, controles no painel Clipe e no celular, ligáveis a MIDI/som/Autopilot
- Celular: página servida pelo programa, QR code em "Conectar celular…", vários celulares e vários dedos
- Modos do celular: Desenhar (cores, espessura, borracha, some aos poucos, novo, limpar), Toque (dedo vira mão no plugin no ar; Explosão, Limpar, Auto), Pads (só os clipes, grandes, uma camada por vez, disparo do começo), Controle (master, opacidade por camada, parâmetros do que está no ar)
- Clipe de desenho: guarda os traços com o tempo; disparar refaz o desenho no ritmo em que foi feito
- Os quatro plugins de física
- Teste automático e verificação com eventos reais por CDP

**Pedido de 2026-11-11 (muda a forma da fase):** o celular deixa de ser uma página só com quatro modos e passa a ser VÁRIAS FONTES em Fontes, uma por papel, e pode haver vários celulares ao mesmo tempo, cada um ligado a uma fonte: **Celular (câmera)** (já existe), **Celular (drumpad)** (pads que disparam clipes), **Celular (controladora)** (sliders e outros controles que o Felipe escolhe e liga ao que quiser) e **Celular (desenho)** (o dedo desenha; o desenho é um clipe, "tem o script lá" na maquete). Palavras dele: "Vão ter vários celulares diferentes em fontes, não só um." A maquete `plugins-celular-mockup.html` precisa ser refeita nesse formato antes de construir. Entra junto o achado 46 da revisão geral: cada celular se liga com um endereço próprio e com chave, e o servidor só aceita quem foi chamado.

**Plans:**
- [ ] 03-01: maquete no formato de várias fontes JÁ FEITA em 2026-11-11 (`celular-fontes-mockup.html`: câmera, drumpad, controladora, desenho, vários celulares, endereço com chave por fonte); falta só o aprovado do Felipe (conferido em 2026-12-05). A antiga `plugins-celular-mockup.html` fica como histórico
- [ ] 03-02+: a definir em /paul:plan (sistema de plugins; abrir plugins FFGL de terceiros na versão Windows, com teste de desempenho antes; celular pela rede; plugins de física; clipe de desenho)

### Phase 4: Provas no equipamento (laser e APC40)

**Goal:** confirmar no LaserCube real o atraso de cor e os 45 Hz, o mapeamento por âncoras, e
provar a APC40 mkII com a controladora (cores dos pads, SysEx, anéis dos knobs).
**Depends on:** Phase 1 (nada técnico; só ordem de prioridade do Felipe)
**Research:** Unlikely (tudo já implementado; falta a mão dele no aparelho)

**Plans:**
- [ ] 04-01: a definir

### Phase 5: Versão web

**Goal:** o `app/` servido por http abrindo como produto, sem o que depende do Electron, com
o que der para fazer no navegador (File System Access, janela de saída por `window.open`).
**Depends on:** Phase 1
**Research:** Likely (o que substitui `window.projDesktop` no navegador)

**Plans:**
- [ ] 05-01: a definir

### Phase 6: Versão Android

**Goal:** casca Kotlin (reaproveitada de `PROJECIONISTAapp/shell`) rodando o mesmo `app/`,
com `OutputPresentation` para o projetor.
**Depends on:** Phase 5
**Research:** Likely (WebView: WebGL2, WebCodecs, UDP para o laser)

**Plans:**
- [ ] 06-01: a definir

### Phase 7: Saída avançada

**Goal:** a Saída avançada do OpenLuz vai além do Resolume onde o Felipe pede: emendas (soft edge) como
degradês com alça puxados na própria imagem, quatro por slice, seleção sem surpresa na sobreposição, e o
que mais surgir dos testes dele com projetores de verdade.
**Depends on:** nada (executada em 2026-10-30, fora da ordem das fases, porque os pedidos vieram
durante o checkpoint do 02-01; registrada como fase própria em 2026-10-30 — "não quero me perder")
**Research:** Unlikely

**Scope:**
- Já entregue em betas (a registrar no 07-01): emenda só no trecho da sobreposição; degradê com alça
  (A inteiro → B zero, faixa, cantos redondos do lado da projeção); quatro emendas por slice com
  liga/desliga; automático só posiciona; seleção: o selecionado por cima, clique alterna com o de trás
- A fazer: alças também na aba Saída (acompanhando a deformação), e os próximos pedidos do Felipe

**Plans:**
- [x] 07-01: Soft Edge por degradê e seleção na sobreposição (registro do entregue + alças na aba Saída) — ok do Felipe em 2026-11-03
- [x] 07-02: botão direito com o mesmo menu do Resolume 7.28 (pedido de 2026-11-05)
- [x] 07-03: Saída avançada medida contra a Advanced Output do Resolume; 28 diferenças (07-03-DIFERENCAS.md) — fechado em 2026-11-15 ("tudo, começa pelos gestos")
- [x] 07-04: gestos iguais aos do Resolume (pixels inteiros, Shift, Ctrl, Alt, anel de giro, roda) — fechado em 2026-11-15 (f6905d2, só local; aprovado sem teste na mão)
- [x] 07-05: painel da máscara com números e giro, máscara nova quadrada, lista de zoom — fechado em 2026-11-15 (3fcec7d, só local)
- [x] 07-06: menu de presets como no Resolume (Salvar, Salvar como, Apagar, Renomear, Novo, Mostrar na pasta, Abrir) — fechado em 2026-11-15, só local
- [x] 07-07: Is Key e Black BG medidos na saída do Resolume e feitos iguais ("É chave" e "Fundo preto") — fechado em 2026-11-15, só local
- [x] 07-08: imagem de guia e "Mostrar na saída" medidos no Resolume e feitos iguais — fechado em 2026-11-16, só local (selftest 74/75 por ambiente)
- [x] 07-09: origens da entrada do slice (camada e grupo selecionados, Bus A/B, opacidade e bypass/solo da camada) — fechado em 2026-11-16, só local
- [x] 07-10: Inverter da máscara de saída medido na saída do Resolume e alinhado (máscara nova nasce invertida) — fechado em 2026-11-16, só local
- [x] 07-11: gestos do modo Editar pontos medidos no Resolume; seleção de vários pontos com Ctrl+clique — fechado em 2026-11-16, só local
- [x] 07-12: slice polígono do Resolume medido e proposta (07-12-POLIGONO.md) — fechado em 2026-11-16; construído no 07-13
- [x] 07-13: slice polígono: modelo, motor, triângulo pelo menu, Transformar e Editar pontos nas duas abas — fechado em 2026-11-16, só local
- [x] 07-14: polígono com lápis e acrescentar/apagar pontos — fechado em 2026-11-16, só local
- [x] 07-15: Exportar SVG no menu Presets, no formato medido no Resolume — fechado em 2026-11-16, só local
- [x] 07-16: Prévia e outra tela como fonte do slice — fechado em 2026-11-16, só local; a lista do 07-03 terminou

### Phase 8: Webcam virtual

**Goal:** a composição do OpenLuz aparece como câmera no Google Meet e afins, pela câmera virtual do OBS (DLL assinada do OBS, com o OBS fechado). Pedido de 2026-11-02; prova de conceito funcionou no Chromium do Electron (1920×1080, 30 qps).
**Depends on:** nada
**Research:** feita na prova de conceito (formato na memória openluz-webcam-virtual)

**Plans:**
- [x] 08-01: Saída › Webcam virtual, peça nativa no instalador, avisos e testes — fechado em 2026-11-02 com a beta.46; conferido no Meet pelo Felipe

### Phase 9: Editor de texto (reaberta para o 09-03)

**Goal:** clipe de texto bonito sem esforço: ✎ Editar texto no jeito do Canva (várias caixas, estilo por pedaço, efeitos, animação na
batida); a IA vira a fonte "Texto com IA". Pedido de 2026-11-07; maquete `editor-texto-mockup.html` aprovada. Recurso só do OpenLuz.
**Depends on:** nada (usa o Text Block do 02-05, os estilos prontos da beta.55 e a IA do 02-06)

**Plans:**
- [x] 09-01: editor com várias caixas, efeitos e animação; fontes separadas (aprovado 2026-11-09)
- [x] 09-02: fonte ✦ IA generativa (imagens por pedido; aprovado 2026-11-09)
- [ ] 09-03: Higgsfield (SOUL 2) como serviço de imagem, opcional e pago (pedido de 2026-11-09); vídeo do Higgsfield num plano seguinte
- [ ] 09-04: Higgsfield vídeo e foto: pelo Claude com o conector do Higgsfield (ferramenta colocar_url) e direto na ✦ IA generativa (pedido de 2026-12-01)
- [ ] 09-05: ✦ Visual com IA: a IA escreve o shader de uma fonte animada, ao vivo e grátis; também pelo conector (pedido de 2026-12-01)
- [ ] 09-06: estilo riso do Felipe (skill estilo-riso-halftone-brasil): efeito Riso Brasil e estilo no ✦ Visual com IA (pedido de 2026-12-01)

### Phase 10: Modelos 3D

**Goal:** abrir modelos 3D como clipe (pedido de 2026-11-07: "quero que ele leia 3d... .glb, mas que aceite mais formatos tipo obj").
Formatos: GLB/GLTF, OBJ (+MTL), FBX, STL, PLY, 3MF, DAE. Desenho por three.js (MIT) num canvas que vira textura, fundo transparente;
girar sozinho, câmera (órbita, zoom), luz pronta, material por cima (cor, arame, só contorno), animações que vêm no GLB/FBX, e ♪ na batida
nos controles (giro, escala). Recurso só do OpenLuz (o Resolume não abre 3D sem o Wire). Maquete antes de construir.
**Depends on:** nada

**Plans:**
- [ ] 10-01: clipe 3D (maquete modelo-3d-mockup.html aprovada 2026-11-09; no checkpoint)

### Phase 11: Câmera que segue o rosto ✓ concluída (2026-11-09)

**Goal:** o clipe de câmera ganha "Seguir rosto": detecção de rosto local (YuNet, MIT) e recorte suave acompanhando a pessoa.
Pedido de 2026-11-09 ("Reconhecimento facial pra controlar câmera com crop, uma opção que aparece no clipe da câmera"). Só detecção, sem identificar quem é. Maquete antes.
**Depends on:** nada

**Plans:**
- [x] 11-01: Seguir rosto no clipe de câmera (YuNet na placa, recorte antes dos efeitos, rosto-check 21/21) — aprovado em 2026-11-09 com a beta.62

### Phase 12: Revisão geral

**Goal:** dar uma geral no código do programa depois de 62 betas: achar o que perde trabalho, trava, sai errado na tela ou
derruba os quadros, e consertar em planos pequenos escolhidos pelo Felipe. Pedido de 2026-11-10 ("quero dar uma geral", com o
modelo novo Fable 5.2). Primeiro só leitura; conserto depois, com as baterias rodando antes e depois.
**Depends on:** nada

**Plans:**
- [x] 12-01: linha de base das baterias, revisão por área (só leitura) e lista priorizada de achados — fechado em 2026-11-11 (85 achados, 7 reproduzidos)
- [x] 12-02: trava e saída que cai (achados 1, 34, 35, 51, 52, 80) — fechado em 2026-11-11 com a beta.66
- [ ] 12-03: salvar, abrir e desfazer (13, 14, 15, 17, 18, 19, 20, 50) — aplicado em 2026-11-11, na beta.69 instalada; falta o aprovado
- [ ] 12-04: teclas e editores que descartam (30, 31, 32, 33, 69, 70) — aplicado em 2026-11-11, na beta.69 instalada; falta o aprovado
- [ ] 12-05: recorte, webcam e nativos (60, 61, 62, 64; o 63 foi retirado: falso alarme do webcam-check rodado sem a imagem de prova) — aplicado em 2026-11-11, na beta.70 instalada; falta o aprovado
- [ ] 12-06: rede e sites (46, 47, 54) — aplicado em 2026-11-11, na 0.2.0 instalada; falta o aprovado
- [ ] 12-07: gravação e Preparar (6, 7, 71) — aplicado em 2026-11-11, na 0.2.0 instalada; falta o aprovado
- [x] 12-08: pente fino por uso (show de mentira com mouse e teclado reais; lista única com os achados que sobraram do 12-01) — fechado em 2026-11-14 (7 achados novos, lista única em lotes A–F; o Felipe: "lotes")
- [x] 12-09: lote A, o que derruba um show (27/N4, 49, 24, 22, 21, 75, 5, 16) — fechado em 2026-11-14 com a 0.3.0-beta.1 instalada ("aprovado")
- [x] 12-10: lote C1 (N1, N3, N5, 72, 73, 74) — fechado em 2026-11-14 (cb36a72; "aprovado"); ainda fora da beta instalada
- [x] 12-11: lote B2 (39, 40, 44, 42, N2) — fechado em 2026-11-14 (72b3bf9) com a 0.3.0-beta.2 pública ("Continua")
- [ ] 12-12: lote B1 (36, 37, 38, 41, 43) com os projetores ligados ("liguei outro projetor talvez agora seja melhor pra vc testar", 2026-11-15) — aplicado em 2026-11-15, só local; no checkpoint (43, 37, 38 consertados; 36 sem prova de cabo; 41 não reproduzível com escala 100%)
- [x] 12-13: clique na grade não se perde quando ela é refeita entre apertar e soltar (Autopilot; item 74) — fechado em 2026-11-16, só local
- [x] 12-14: com a saída aberta, o programa não deixa o Windows apagar a tela nem dormir por inatividade — fechado em 2026-11-16, só local
- [x] 12-15: Test Card também no quadro Composição — fechado em 2026-11-16, só local
- [x] 12-16: Menu Saída vira OUTPUT — fechado em 2026-11-16, só local
- [x] 12-29: segundos e loops por clipe no Autopilot, painel e botão direito — fechado em 2026-12-03 ("aprovado os três")
- [x] 12-30: qps medido ao vivo e slider dos quadros/s na barra da Composição — fechado em 2026-12-03 ("slider funcionando")
- [x] 12-31: Autopilot com Casa específica e "Começar do" na camada/composição; vários clipes selecionados mudando juntos — fechado em 2026-12-03 ("aprovado os três")
- [x] 12-32: Destino do Autopilot do clipe igual no botão direito e no painel ("Seguir a camada", Casa específica no menu) — fechado em 2026-12-03 ("continua")
- [x] 12-33: Composição retinha (como na parede); deformação dos projetores só na Prévia, vazia mostrando o ar — fechado em 2026-12-03 ("continua")
- [x] 12-17: Composição nova abre Projetores e Nova composição — fechado em 2026-11-16, só local
- [x] 12-18: testes com os monitores ligados — fechado em 2026-11-17, só teste: as três baterias que oscilavam passam firmes (era o ambiente, 60 qps contra 30), regressão aprovada, 0.3.0-beta.3 instalada projeta nos dois projetores
- [x] 12-19: teste de carga com vídeos de verdade e efeitos, duas saídas ao mesmo tempo — fechado em 2026-11-17, só teste: três camadas (1080p, 4K h264, 4K HEVC) com seis efeitos seguram 27,6–30 qps no motor e 59–60 nas saídas, dez minutos sem inchar, dev e beta.3 instalada
- [x] 12-20: arestas com os dois projetores ligados — fechado em 2026-11-20: seletor guarda o foco; projetor em pé igual ao Resolume; queda de quadros sem causa; baterias firmes
- [x] 12-21: Prévia e Composição na forma da composição, vista de todos os projetores (maquete antes) e 0.3.0-beta.4 publicada — fechado em 2026-11-20, beta.4 publicada
- [ ] 12-22: divisórias entre Composição, Prévia e Projetores e vista Projetores na posição do Windows (pedido de 2026-11-24; maquete antes) — fechado em 2026-11-25, 0.3.0-beta.5 publicada
- [x] 12-23: barra de progresso da transição de clipe na camada da grade (pedido de 2026-11-30: "na transição dos clipes preciso de uma barrinha mostrando a transição ali em layers"); maquete antes — fechado em 2026-11-30
- [x] 12-24: conta-gotas para pegar a cor do Chroma Key direto da imagem (pedido de 2026-11-30: "nos efeitos de chroma key tem que ter o drop pra eu pegar a cor do croma"); maquete antes, junto com o 12-23 — fechado em 2026-11-30
- [x] 12-25: coluna da direita só com Composição e Prévia, a Prévia mostrando o que sai nos projetores (pedido de 2026-11-30); maquete antes — fechado em 2026-11-30
- [x] 12-28: controle da câmera — resolução, quadros por segundo e ajustes — fechado em 2026-11-30
- [ ] 12-29: formato das saídas (projetores, webcam virtual, REC; transmissão reservada para a Fase 15) — maquete em camera-mockup.html, sem o aprovado
- [x] 12-38: atraso do Background Removal medido etapa por etapa; com câmera já em 1 quadro nas três qualidades — fechado em 2026-12-09 ("tá legal"; 591e4ed, sem push)
- [x] 12-34: stress test de vídeo e áudio com os dois projetores — fechado em 2026-12-15 (3 h a 30 qps; comparação com o Resolume dispensada)
- [ ] 12-39: recorte pega a cadeira atrás e pisca em partes (pedido de 2026-12-09); medir com a câmera nos dois programas antes
- [ ] parado no "risco 1" (decisão do Felipe, 2026-11-14): C2, D, E, F só se ele pedir

### Phase 13: Porta de entrada

**Goal:** quem chega de fora baixa, instala e faz a primeira projeção sozinho. Pedido de 2026-11-14 ("quero ver esse app open-source pronto, quero melhorar a vida das pessoas"; "Escolha e dá-lhe").
**Depends on:** nada

**Plans:**
- [ ] 13-01: primeira vez medida, PRIMEIROS-PASSOS.md (PT/EN), README em dia e caminhos de assinatura do instalador — aplicado em 2026-11-14 (d46e16c), só local; no checkpoint: publicar ou não
- [x] 13-02: convite na grade vazia e aviso de "clique na miniatura para pôr no ar" — fechado em 2026-11-14 (1acc7ae, só local)
- [x] 13-03: COMO-USAR em dia com a Saída avançada e rascunho das notas da 0.3.0-beta.3 — fechado em 2026-11-16, só local
- [x] 13-04: polígono no COMO-USAR e no rascunho das notas — fechado em 2026-11-16, só local
- [x] 13-05: 0.3.0-beta.3 gerada e instalada no CAIOPRADO — fechado em 2026-11-16; publicada como pré-release em 2026-11-17
- [x] 13-06: atualização automática pelo GitHub (procura ao abrir, baixa no fundo, instala ao fechar; menu e opção de desligar) — fechado em 2026-12-03 (11/11)
- [x] 13-09: 0.3.0-beta.19 publicada (Adesivos) — fechado em 2026-12-15, sem selftest a pedido
- [x] 13-10 DISPENSADO em 2026-12-15 ("tou achando super complicado, vou continuar no github"): Microsoft Store, winget e sites de download; distribuição segue só pelo GitHub

### Phase 14: Saída 3D

**Goal:** uma terceira aba na Saída avançada em que a cena é montada em 3D (superfícies em metros, projetores com posição, mira e abertura) e o programa gera os slices já deformados para cada face. Pedido de 2026-11-14 ("vou querer 3d no advanced! Pq tudo é 3d!"). Recurso só do OpenLuz. Maquete antes de construir.
**Depends on:** Fase 7 (a Saída avançada 2D continua sendo o ajuste fino)

**Plans:**
- [ ] 14-01: desenho e maquete `saida-3d-mockup.html` — feito em 2026-11-16, só local; no checkpoint (aprovação e cinco perguntas)
- [ ] 14-02 em diante: a aba no programa, gerar slices, achar o projetor por foto — só depois do aprovado

### Phase 15: Transmissão ao vivo

**Goal:** a composição (ou uma tela da Saída avançada) sai direto para YouTube, Instagram Live, Twitch, Facebook e afins, com o som. Pedido do Felipe em 2026-11-30 ("quero saída pros streams tb, youtube instagram live essas coisas"). O Resolume não faz sozinho (usa OBS/NDI); seria recurso nosso.
**Depends on:** nada (o ffmpeg já vai embarcado no instalador; a webcam virtual da Fase 8 já tira a composição do motor)
**Research:** Likely (RTMP/RTMPS pelo ffmpeg embarcado com o quadro do motor; chave e endereço de cada serviço — o Instagram dá a chave pelo Live Producer; vídeo deitado e em pé (9:16 para Instagram); custo em quadros com dois projetores ligados)

**Uso previsto (Felipe, 2026-11-30):** live para as redes sem projetores E também tudo junto (projetores e live ligados ao mesmo tempo: "quero que também fique tudo ligado"); medir o custo com os dois projetores e a live. Codificar pelo chip da placa (NVENC na RTX 2070 SUPER), com 720p para PC fraco. **Banda de saída escolhível** (bitrate da live, em Mbps), pedido de 2026-11-30. **Botão de destino** (pedido de 2026-11-30): a pessoa escolhe se sai só na live, só nos projetores ou nos dois.

**Plans:**
- [x] 15-01: maquete do Saída › Transmitir — aprovada em 2026-12-02 (confirmada em 2026-12-15)
- [x] 15-02: Transmitir no programa (RTMP/RTMPS pelo ffmpeg embarcado, janela da maquete, AO VIVO na barra) — fechado em 2026-12-20
- [x] 15-03: conserto depois do teste no Instagram (prévia, Sua internet, Som do PC, endereço do Instagram) — fechado em 2026-12-20
- [x] 15-04: mesinha de som da live (Som do PC, Clipes e Microfone juntos, volume e medidor) — fechado em 2026-12-20; publicada na 0.3.0-beta.20

**Status:** ✅ Fase 15 completa em 2026-12-20

### Phase 16: Conector para IAs

**Goal:** o OpenLuz vira uma ferramenta que o Claude e outras IAs operam: um conector (servidor MCP exposto pelo programa,
na máquina do usuário) para ler o estado (camadas, clipes, telas, efeitos), pôr clipes no ar, mexer em efeitos e misturas,
montar slices e máscaras, ler a foto do Automape e tirar print da Composição. Pedido do Felipe em 2026-11-30: "quero depois
criar um conector no openluz pra claude e pras outras ias". Absorve a parte de MCP que estava no 01-04.
**Depends on:** nada técnico (ordem do Felipe: "depois")
**Research:** Likely (MCP por stdio ou HTTP local a partir do Electron; quem pode ligar, com permissão; o que expor sem travar o show)

**Plans:**
- [ ] 16-01: conector MCP para o Claude (servidor no PC + ponte stdio + OpenLuz › Conectar IA…); desenho aprovado antes
- [ ] 16-02: ChatGPT (HTTPS público por túnel)
- [ ] 16-04: Claude dentro do OpenLuz (aba ✦ Claude, chave da API) — feito em 2026-12-01, falta o olhar do Felipe
- [ ] 16-03: ferramentas gratuitas que leem MCP (LM Studio, Open WebUI, modelos locais pelo Ollama)
- [x] 16-05: controle total, parte 1: grade e clipe (camadas, colunas, decks, grupos, propriedades do clipe) — fechado em 2026-12-22 ("aprovado")
- [x] 16-06: controle total, parte 2: REC, saídas, Test Card, webcam virtual, transmissão, câmera, master e áudio — fechado em 2026-12-22, sai na 0.3.0-beta.24
- [ ] 16-07: controle de qualquer lugar: endereço fixo pela internet e ligar sozinho ao abrir (escolha: ngrok ou Cloudflare)

### Phase 17: OpenLuz Lízu

**Goal:** programa à parte (estilo Windows 95, atalho próprio no mesmo instalador) que converte qualquer vídeo para H.264
todo intra (nome.proj.mp4) para rodar liso indo e voltando, e vídeo transparente no OpenLuz e no Lízu (cor + alfa
empilhados). Pedido do Felipe e do Bidu em 2026-12-02; "vc tem que testar tudo".
**Depends on:** nada

**Plans:**
- [x] 17-01: maquete (aprovada em 2026-12-02)
- [x] 17-02: construir o Lízu sem transparência + bateria de formatos — fechado em 2026-12-03
- [x] 17-03: transparência (alfa empilhado no Lízu + junção no shader do player + amostras com alfa) — fechado em 2026-12-03

### Phase 18: Algodão-doce

**Goal:** o mesmo OpenLuz num modo super leve, aberto por um atalho próprio no mesmo instalador (como o Lízu), segurando
**2 projetores externos** num computador fraco. Pedido do Felipe em 2026-12-03 ("uma versão algodão-doce, uma versão que é
super super leve com 2 projetores externos"); dentro do mesmo programa, não app à parte ("o programa dentro for mais rápido,
melhor"). Absorve a ideia "OpenLuz Leve" (mínimo 4 GB de RAM). Medir antes, maquete antes de construir.
**Depends on:** nada

**Plans:**
- [x] 18-01: medir cada parte com os 2 projetores, proposta Fica/Sai/Mais leve e maquete `algodao-doce-mockup.html` — aplicado em 2026-12-03 até o checkpoint (808 MB contra 1.348; o recorte ligado na abertura custa ≈550 MB); FECHADO em 2026-12-03 ("acho que tá legal"; texto e câmera ficam, ≈770 MB; Seguir rosto +365 MB fora)
- [x] 18-02: modo --algodao, recorte sob demanda, limites e avisos — fechado em 2026-12-03 (766 MB)
- [x] 18-03: T Texto, ◉ Câmera, Espelhar e Cortar — fechado em 2026-12-03
- [x] 18-04: no Algodão-doce o que não funciona some — fechado em 2026-12-03

### Phase 21: Adesivos na câmera

**Goal:** PNGs presos na imagem da câmera como filtro de Instagram: cada um preso na cara, num olho, nos dois olhos, na boca,
no nariz ou numa mão, acompanhando o movimento; vários ao mesmo tempo, com a ordem das camadas trocável. Pedido do Felipe em
2026-12-11. Recurso só do OpenLuz. 3D preso no rosto fica para depois.
**Depends on:** nada (usa o YuNet do Seguir rosto, Fase 11)
**Research:** Likely (detector de mão livre e rápido; os 5 pontos do YuNet)

**Plans:**
- [x] 21-01: prova dos detectores (rosto e mão) e maquete adesivos-camera-mockup.html — fechado em 2026-12-11 ("aprovado, como efeito")
- [x] 21-02: efeito Adesivos no programa — fechado em 2026-12-15 ("ta legal" com a webcam)

## Ideias para um marco futuro

- **Domo / planetário com vários projetores** (pedido de 2026-10-29, "quero deixar esse passo pra depois"):
  3 a 6 projetores na borda do domo, sem lente olho de peixe. Três pedaços: (1) conteúdo em domemaster
  (render das camadas numa esfera + conversor de 360° equirretangular); (2) malha de deformação esférica por
  projetor na Saída avançada (a homografia atual só serve para parede plana), calibrada por foto como no
  Automape; (3) soft-edge nas sobreposições. O Resolume não faz domo sozinho (usa Blendy Dome, VIOSO); seria
  recurso só nosso, como o Automape. Entra como fase quando ele pedir.
- **OpenLuz Leve, para computador velho** (virou a Fase 18 Algodão-doce em 2026-12-03) (pedido de 2026-11-06, "botasse só depois no plano, não precisa fazer agora"):
  versão ultra leve para computador velho; **mínimo 4 GB de RAM** (decisão de 2026-11-06: "2 GB é muito pouco").
  3 a 5 camadas de vídeo no máximo, poucos efeitos, segurar um PNG e um vídeo pequeno, só 2 ou 3 Ctrl+Z.
  Forma proposta (falta o ok do Felipe): **modo Leve dentro do mesmo programa** e do mesmo instalador, ligado sozinho
  com 4 GB ou menos (ou à mão), sem carregar IA, recorte, profundidade, efeitos com fila de quadros e webcam virtual;
  composições abrem nos dois modos. Medir aqui quanto cada parte gasta (memória do processo não depende do total
  do PC); o teste num PC de 4 GB de verdade fica com um amigo do Felipe, que topou testar: a beta do modo Leve deve
  gravar sozinha um relatório (memória, quadros por segundo, travadas) para ele mandar de volta.

---
*Roadmap created: 2026-10-21*
*Last updated: 2026-11-20 (marco v0.2 fechado; v0.3 aberto com as fases carregadas); 2026-11-03 (07-01 fechado; Fase 7 Saída avançada concluída); 2026-11-02 (02-02 fechado; Fase 8 Webcam virtual concluída); 2026-10-30 (02-01 fechado; Fase 7 Saída avançada acrescentada); 2026-10-29 (ideia do domo/planetário anotada para depois); 2026-10-25 (inseridas depois do Automape: Fase 2 "Efeitos do Resolume" e Fase 3 "Celular e plugins"; as seguintes renumeradas)*
