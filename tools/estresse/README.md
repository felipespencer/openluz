# Stress test de vídeo e áudio (12-34)

Mede a reprodução do OpenLuz com as saídas abertas nos projetores, quadro a quadro, sem olhar para a tela.

## Como funciona

- **Clipes de prova** (`gera-clipes.mjs`, saem em `clipes/`, fora do git): cada quadro leva o próprio número em binário
  numa faixa no topo (12 blocos; a segunda fileira é o inverso da primeira, então a leitura se confere sozinha).
  Os `sinc-*` piscam branco num quadro a cada segundo, com um clique de 5 ms no mesmo instante. Os `tom-*` têm uma
  senoide de 440 Hz contínua (AAC e MP3). Os `pesado-*` têm ruído que muda a cada quadro, para chegar à taxa de bits de
  câmera (50 a 150 Mb/s).
- **Leitura da imagem**: o `app.js` chama `window.__tap(engine, now)` logo depois de desenhar a composição. A bateria
  lê três linhas da imagem por leitura assíncrona (WebGL2, buffer na placa + fence), sem travar o laço, e decodifica
  o número. Dá para saber, a cada quadro do motor, qual quadro do vídeo estava na tela: repetidos, pulados, para trás.
- **Leitura do som**: um AudioWorklet pendurado no master do OpenLuz resume cada bloco de 128 amostras (RMS e maior
  salto entre amostras). A política de segurança da página barra worklet de `blob:`; só no teste ela é desligada
  pelo CDP (`Page.setBypassCSP`).

## Uso

```
node tools/estresse/gera-clipes.mjs              # uma vez (uns 3 min; ~2 GB)
node tools/estresse/estresse.mjs                 # a bateria inteira, com as DUAS saídas (precisa dos 2 projetores)
UMA=1 node tools/estresse/estresse.mjs           # com uma saída só
CENAS=toca,loop FORMATOS=h264-1080p30 node tools/estresse/estresse.mjs
HORAS=3 node tools/estresse/maratona.mjs         # horas seguidas: 4 camadas pesadas trocando a cada 20 s
node tools/estresse/sonda.mjs <clipe> <corpo.js> # sonda avulsa (sem saídas)
```

Cenas: `toca` (12 s de cada formato), `loop` (emenda), `disparo` (disparar de novo), `re` (de trás para frente),
`vaievolta`, `velocidade` (0,25 a 4×), `troca` (10 trocas por segundo durante 30 s), `camadas` (8 e 16 de 1080p;
4 e 8 com 4K pesado; `MIX=a,b NCAM=8` para uma mistura própria), `sinc` (som × imagem), `tom` (buracos e estalos,
passando pela volta do loop), `volume` (fader da camada e mudo do clipe).

Resultados em `saida/estresse-<data>.txt` (tabela) e `.json`; a maratona em `saida/maratona-<data>.txt`.
Abre o dev com pasta de dados isolada e CDP na porta 9333 (com `EXE=...` abre o instalado) e fecha tudo no fim.

## O que os números querem dizer

- Composição a 30 qps; clipe de 30 qps deve andar exatamente 1 quadro por quadro do motor (0 repetidos, 0 pulados).
- Sincronia: a imagem medida é a do desenho; até virar luz ainda passa pela janela de saída (1–2 batidas do monitor
  dela) e pelo projetor. Som até ~90 ms depois do desenho chega junto com a luz. O que importa é a deriva (zero).
- 4K a 100+ Mb/s em muitas camadas esbarra na decodificação da placa (8 camadas de 4K leve ficam a 30 qps; 8 com quatro
  fluxos pesados caem): para cargas assim, Preparar (H.264 todo intra), como o DXV no Resolume.
