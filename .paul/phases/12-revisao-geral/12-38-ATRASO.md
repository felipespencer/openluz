---
description: "12-38: onde vai cada milissegundo do atraso do Background Removal, com câmera e com vídeo de arquivo"
type: Measurements
about: "OpenLuz"
---

# 12-38: atraso do Background Removal, etapa por etapa

Medido em 2026-12-09 com `tools/compare/br-etapas.mjs` (versão dev, porta 9333, nativo DirectML, 30 qps, monitor de 60 Hz,
sem saídas abertas). Cada máscara leva carimbos de tempo absolutos (`performance.timeOrigin + now()`) em cada etapa, só
enquanto `engine.segMedidas` está ligado. `CAM=1` usa a câmera USB (HDMI USB Camera, 1280×720 a 30 qps) no lugar do arquivo.

**Atraso da imagem = le→tela**: a imagem que vai ao ar é a guardada no instante da leitura (`segGuarda`, 12-36), e sai
quando a máscara dela entra num desenho. A espera antes da leitura (pede→le, marcada com *) não entra no atraso.

## Resultado

| | Baixa | Média | Alta |
|---|---|---|---|
| Resolume 7,29 (12-37) | 14 | 12 | 44 |
| Meta do plano (até 1 quadro a mais) | ≤ 47 | ≤ 45 | ≤ 77 |
| **OpenLuz com câmera** | **33,4** | **33,4** | **33,4** |
| OpenLuz com vídeo de arquivo | 33 ou 67 | 33 ou 67 | 33 ou 67 |

- Com câmera, as três qualidades ficam em 1 quadro em 100% das máscaras. É o mínimo do esquema atual a 30 qps (a máscara
  do quadro N entra no desenho N+1).
- Com vídeo de arquivo, cada qualidade fica em 1 ou 2 quadros conforme a abertura do programa, estável dentro da mesma
  abertura. A causa está na leitura da placa (abaixo), não no nosso caminho.

## Por que o vídeo de arquivo às vezes perde o quadro

Com um `<video>` de arquivo tocando, a placa só entrega a leitura **cerca de 3,5 ms depois da batida do monitor seguinte**,
não importa quando ela foi pedida. Varredura (leitura pedida d ms depois do `requestVideoFrameCallback`, mediana de 10):

| d (ms) | 0 | 2 | 4 | 6 | 8 | 10 | 12 | 14 | 16 | 18 | 20 | 22 | 24 | 26 | 28 | 30 | 32 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| leitura (ms) | 20,2 | 17,6 | 16,2 | 14,2 | 12,1 | 10,0 | 8,2 | 6,3 | 19,8 | 15,7 | 16,0 | 14,8 | 12,3 | 10,3 | 8,2 | 6,1 | 4,0 |

- Vídeo pausado: 1,3 ms. Câmera USB tocando: 1,5 a 1,9 ms em qualquer momento. Subir o quadro à mão não muda nada.
- O programa desenha logo depois da batida, então a leitura espera quase uma batida inteira (16 ms). Na Média e na Alta,
  com modelo (10 ms) e limpeza (10 ms), o caminho passa dos 33 ms e a imagem cai para 2 quadros; quando a fase do vídeo
  cai do outro lado, a leitura volta a 0,3 ms e fica em 1 quadro (tabela do código final, Média).
- É do processo de GPU do Chromium com vídeo de arquivo; não tem como mexer nele de dentro da página.

## Cortes tentados

| Corte | Resultado | Ficou? |
|---|---|---|
| Adiar o desenho para ~60% da batida quando a máscara volta tarde (feito antes da aprovação) | não ligou de forma estável (o próprio veto o desligava) e a Média seguiu em 66,7 ms com arquivo; com câmera não há o que ganhar | **saiu** |
| (c) Ir da janela ao nativo sem o worker | ida + volta medidas em 1 a 3 ms no total (os +14 / −13 ms de "worker→nativo" e "limpaFim→wVolta" são diferença de relógio entre os processos; a soma cancela) | não feito, < 5 ms |
| (b) Olhar a leitura antes do `setTimeout(2)` | 1ª olhada custa 2,5 a 3,6 ms; ganharia ~2 ms | não feito, < 5 ms |
| (a) Ler no mesmo render do pedido | pede→le não entra no atraso da imagem | não se aplica |
| (d) Desenhar logo que a máscara chega | furaria o ritmo de 30 qps (quadro fora da grade) | não feito |
| (e) Limpeza em paralelo com o modelo | já roda em fila de dois (N+1 no modelo enquanto N limpa); por quadro é serial e não muda o resultado | não feito |
| (f) Modelo | não é a maior parte | não feito |

## As duas réguas

- `br-etapas.mjs` mede cada máscara; a soma das etapas de le a tela bate com o atraso dentro de ±1,4 ms nas tabelas abaixo.
- `br-atraso.mjs` (a régua do 12-37, ligado − bypass pela fase das trocas de imagem) deu hoje 24,6 / 81,6 / 72,9 ms com
  arquivo, para 33,3 / 66,7 / 66,7 do br-etapas na mesma abertura. Com vídeo a 30 qps e desenho a 30 qps a fase entre os dois
  fica parada em cada rajada, e o resultado escorrega até cerca de ±17 ms entre aberturas (12-37: 47 na Baixa; hoje 24,6, com o
  mesmo 1 quadro). Tocar o vídeo a 0,9× para girar a fase deixou o resíduo em 210 ms (a análise se perde) e foi desfeito.
  Por isso a régua deste plano é o br-etapas, que não depende da fase.

### Câmera USB (código final)

| Etapa (mediana, ms) | Baixa | Média | Alta |
|---|---|---|---|
| espera do render (pede→le)* | 0,4 | 17,0 | 0,4 |
| 1ª olhada na leitura (le→poll) | 2,5 | 2,7 | 2,7 |
| leitura da placa (poll→placa) | 0,1 | 0,3 | 0,3 |
| ida e volta janela ↔ worker ↔ nativo | 1,1 | 2,8 | 2,8 |
| modelo | 3,1 | 9,6 | 9,7 |
| limpeza | 3,0 | 10,1 | 10,5 |
| espera do render seguinte (janela→tela) | 23,4 | 7,1 | 6,8 |
| **soma das etapas de le a tela** | **33,2** | **32,7** | **32,8** |
| **atraso da imagem (le→tela, mediana / média)** | **33,3** / 33,4 | **33,4** / 33,4 | **33,4** / 33,4 |
| máscaras por quadros de atraso | 179×1 | 177×1 | 178×1 |
| qps / máscaras em 6 s | 30,0 / 179 | 30,0 / 177 | 30,0 / 178 |

### Vídeo troca.mp4 (código final, outra abertura)

| Etapa (mediana, ms) | Baixa | Média | Alta |
|---|---|---|---|
| espera do render (pede→le)* | 0,6 | 17,1 | 17,1 |
| 1ª olhada na leitura (le→poll) | 3,4 | 3,4 | 3,6 |
| leitura da placa (poll→placa) | 33,2 | 0,3 | 15,9 |
| ida e volta janela ↔ worker ↔ nativo | 1,1 | 2,9 | 2,9 |
| modelo | 3,0 | 10,0 | 9,8 |
| limpeza | 3,3 | 10,8 | 11,2 |
| espera do render seguinte (janela→tela) | 22,5 | 4,9 | 22,4 |
| **soma das etapas de le a tela** | **66,6** | **32,2** | **65,8** |
| **atraso da imagem (le→tela, mediana / média)** | **66,7** / 66,7 | **33,3** / 33,5 | **66,7** / 66,6 |
| máscaras por quadros de atraso | 178×2 | 170×1, 1×2 | 1×1, 175×2 |
| qps / máscaras em 6 s | 30,1 / 178 | 29,9 / 171 | 29,8 / 176 |

### Vídeo troca.mp4 (linha de base)

| Etapa (mediana, ms) | Baixa | Média | Alta |
|---|---|---|---|
| espera do render (pede→le)* | 0,6 | 17,4 | 17,4 |
| 1ª olhada na leitura (le→poll) | 3,0 | 3,4 | 3,4 |
| leitura da placa (poll→placa) | 16,6 | 16,0 | 16,2 |
| ida e volta janela ↔ worker ↔ nativo | 1,0 | 2,6 | 2,6 |
| modelo | 3,1 | 9,8 | 9,7 |
| limpeza | 3,0 | 10,3 | 10,6 |
| espera do render seguinte (janela→tela) | 6,4 | 23,8 | 23,5 |
| **soma das etapas de le a tela** | **33,0** | **66,0** | **66,1** |
| **atraso da imagem (le→tela, mediana)** | **33,3** (177×1) | **66,7** (178×2) | **66,7** (177×2) |

\* pede→le: do pedido do recorte até o render que lê o quadro; não entra no atraso da imagem.

## Nada piorou (AC-3)

- Bancada v5: as 54 máscaras (18 quadros × 3 qualidades) saíram idênticas pixel a pixel às do 12-37; IoU igual.
- Ritmo: 30 qps e 175–180 máscaras em 6 s nas três qualidades, câmera e arquivo.
- `PROJ_TEST`: APROVADO, 75 verificações.
- Cena de efeitos (`CENAS=efeitos`): 4 camadas passa (30 qps, maior intervalo 50 ms); 8 camadas REPROVA no maior intervalo
  (161 ms), como no 12-35, 12-36 e 12-37 (142–183 ms); nenhuma camada parada, 0 exceções.
- Reserva WebGPU (nativo desligado): Baixa 20,8 máscaras/s, Média 13,5/s, sem erro.
