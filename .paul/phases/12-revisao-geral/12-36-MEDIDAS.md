# 12-36 — Background Removal: Resolume 7.29 × OpenLuz, medido

**Material:** 18 quadros parados.
- 8 poses do vídeo de pessoa.
- 2 quadros da câmera USB do Felipe (HDMI USB Camera, 4K60 reduzida a 1080p30).
- 6 cenas de filme (Tears of Steel, 1920×858).
- 2 com várias pessoas.

**Vídeos:**
- tremor: foto parada com ruído de sensor.
- troca: braços abaixados e levantados, trocando a cada 20 quadros.

Tudo em modo Mask, com os valores padrão, salvo onde indicado. O Resolume foi lido pelo Spout e o OpenLuz pelo canvas, por CDP.

**Ferramentas** (`tools/compare/`): `br-lado.mjs`, `br-mede.py`, `br-preparo.py`, `br-tempo.mjs`, `br-tempo.py`, `capture-rgba.py`.

**Capturas:** `tools/compare/saida/br36/`. A folha lado a lado está em `saida/br36/lado-a-lado.png`. Os quadros da câmera ficam fora do repositório, no scratchpad.

**Armadilha:** a marca d'água do demo entrou em 2 capturas (Soft Edge 0,75 e 1). O `br-lado.mjs` agora a detecta, e essas capturas foram refeitas.

## 1. Os controles são os mesmos
Pela API do 7.29, são os mesmos 10 controles, com as mesmas faixas e os mesmos padrões do nosso:
- Opacity 1
- Refine Edge 0,5
- Soft Edge 0,5
- Fill Holes ligado
- Hard Mask desligado
- Filter Specks 0,1
- Temporal Smoothness 0,1
- Mode Alpha/Mask
- Invert
- Model Quality Low/Medium/High

## 2. A máscara (quadro parado, padrão)
| Qualidade | IoU médio (1 = igual) | Diferença /255 | Erro de contorno | Largura da borda (Resolume × nosso) |
|---|---|---|---|---|
| Baixa | 0,846 | 13,7 | 22 px | 87 × 58 |
| Média | 0,777 | 21,9 | 43 px | 63 × **12** |
| Alta | 0,777 | 22,2 | 39 px | 61 × **13** |

O que se vê (folha lado a lado):
- **Borda:** a do Resolume é cerca de 5 vezes mais macia. A nossa é dura e serrilhada, porque o refino "gruda" na borda da imagem.
- **Partes perdidas:** o nosso perde braços e mãos (f04, f05) e chega a perder a pessoa inteira em cena de filme (tos20: pega as colunas da varanda e não pega o atirador). O Resolume pega.
- **Buracos e contornos pontilhados** dentro do corpo, no nosso.
- **Área:** a nossa máscara é menor (27% contra 31% do quadro).

## 3. Por quê (medido rodando o modelo puro, na CPU)
1. **Tamanho da entrada da Média.**
   - O modelo do Resolume é PP-MattingV2 com entrada fixa de **480×384** (lido no arquivo .onnx dele). O nosso é **512×512** e esmaga o quadro 16:9 num quadrado.
   - Com 480×384 esticado, o modelo puro chega mais perto do Resolume. Exemplo: f02 vai de 0,815 para 0,976.
2. **Faixas pretas.**
   - O Resolume recorta a imagem do clipe sem as faixas. O nosso recorta a imagem já encaixada na composição, com faixas, e o modelo se perde.
   - tos20 (1920×858): com faixas, IoU de 0,06 a 0,18; sem faixas, 0,57.
3. **Borda.**
   - A do Resolume é igual ao modelo puro ampliado de forma simples (bilinear) e desfocado com sigma de cerca de 12 a 14 px (em 1080). Nesse ponto a borda e a diferença batem (f03: 39 × 34–44).
   - O nosso faz um refino guiado pela imagem, que serrilha e fura.
4. **Alta.**
   - No Resolume, a Alta sai quase igual à Média (diferença de 2 a 7/255). Esperar mais não muda nada.
   - O modelo puro MODNet 640 perde os braços no f05 (IoU 0,58). O PP-MattingV2 480×384 chega a 0,91.
   - **Dúvida aberta:** o que exatamente o Resolume roda na Alta. O resultado dele está mais perto do PP-MattingV2 que do MODNet.

## 4. Cada controle (Média; 3 quadros: f05, câmera, filme)
| Controle | Resolume | OpenLuz hoje |
|---|---|---|
| Refine Edge 0→1 | área +0,8% → −2,4% | +0,9% → −2,7%: **igual** |
| Soft Edge 0→1 | borda 52 → 57 (pouco) | 10 → 19: parte de uma base 5 vezes mais dura |
| Fill Holes desligado | quase nada (−0,3%) | quase nada (−0,2%): igual |
| Filter Specks 0 / 0,5 / 1 | **não muda nada** | **apaga pedaços do corpo** (−2,4%) |
| Hard Mask | borda 55 → 22 | 12 → 9 |
| Invert | inverte | inverte: igual |

## 5. Tempo
| Qualidade | Atraso da máscara (Resolume × nosso) | Tremor muda/quadro (Resolume × nosso) | Pisca % |
|---|---|---|---|
| Baixa | 0 × **67 ms** | 1,43 × 1,90 | 0,46 × 0,71 |
| Média | 0 × **101 ms** | 1,80 × 2,54 | 0,72 × 0,95 |
| Alta | 0 × **193 ms** | 0,81 × 0,81 | 0,31 × 0,32 |

- **Atraso:** no Resolume, a imagem e a máscara trocam no mesmo quadro, porque ele atrasa a imagem para casar com a IA (12-35). No nosso, a imagem troca primeiro e a máscara chega 2 a 6 quadros depois. Isso é o "atrasa" que o Felipe viu.
- **Tremor:** o nosso pisca uns 30 a 40% mais na Baixa e na Média; na Alta é igual.

## 6. O que mudar (para a decisão do Felipe)
1. **Média:** PP-MattingV2 com entrada 480×384 esticada, grafo nosso, a partir do modelo público de PaddleSeg (Apache 2.0). Não se copia o arquivo do Resolume.
2. **Modelo vê o clipe sem as faixas pretas.** A máscara volta para o lugar do clipe na composição.
3. **Borda como a do Resolume:**
   - tirar o refino que gruda na imagem;
   - ampliar a máscara de forma suave, com uma base de desfoque (sigma de cerca de 13 px em 1080);
   - Soft Edge, Hard Mask e Refine Edge ajustados à curva medida.
4. **Filter Specks:** só tira manchinhas soltas, nunca pedaço do corpo. No Resolume ele não mexe em nada nesses quadros.
5. **Sem atraso visível:** a imagem do clipe espera a máscara do mesmo quadro, como o Resolume faz (atrasa a imagem 2 a 6 quadros e não segura o desenho). É opção do efeito, ligada por padrão.
6. **Alta:** medir de novo depois dos itens 1 a 5. Se o MODNet continuar perdendo braços, a Alta passa a usar o que chegar mais perto do Resolume (provavelmente PP-MattingV2, com mais tempo no tempo).
7. **Tremor:** medir de novo depois da borda nova; ajustar a suavidade no tempo se precisar.

---

# Depois do conserto (2026-12-08, rodada v4)

Mesmos 18 quadros, mesmas fotos do Resolume (`saida/br36/v4-*`; só o nosso lado foi fotografado de novo, `br-lado.mjs` pula o Resolume quando as fotos dele já estão no disco).

## Máscara — 10 quadros de uma pessoa (câmera USB + 8 poses)
| Qualidade | IoU antes → agora | Dif /255 | Contorno px | Borda (Resolume × nosso antes → agora) |
|---|---|---|---|---|
| Baixa | 0,939 → 0,939 | 7,3 → 7,2 | 9,5 → 9,5 | 76 × 51 → **80** |
| Média | 0,893 → **0,915** | 11,7 → 9,2 | 19,1 → 17,0 | 50 × 11 → **54** |
| Alta | 0,888 → **0,911** | 11,8 → 9,3 | 21,1 → 17,4 | 48 × 11 → **54** |

- Braços e mãos voltam (f04, f05); acabou o serrilhado e os furos no corpo (folha `saida/br36/lado-a-lado-agora.png`).
- **Folga do AC-2 não atingida ao pé da letra:** o erro de contorno médio ainda é 17 px na Média (o AC pedia 1,5 px). O que sobra é o desenho do modelo, não a borda: nossa saída bate com o modelo puro sem faixas (IoU 0,88–0,96), e o Resolume difere do modelo puro nos mesmos pontos.

## Cenas de filme (6) e várias pessoas (2)
- O modelo já vê o clipe sem as faixas: tos20 0,06 → 0,56; tos4 0,54 → 0,59 (nossa saída × modelo puro sem faixas: 0,94 / 0,88).
- Resolume × modelo puro sem faixas, nesses quadros: 0,57–0,67. Normalização (−1..1, ImageNet, 0..1, BGR, linear) não fecha de forma consistente. **Em aberto**: o que ele faz a mais em cena de filme.
- **tos64** (pessoa minúscula no fundo): o modelo puro dá máscara vazia com qualquer preparo; o Resolume pega a pessoa. Desde o 7.29 ele traz `ai-models/yolo-segmentation` (YOLO26 seg 512); não dá para saber sem abrir o código dele se o Background Removal usa isso. Vai para a lista de melhorias (recorte só onde há pessoa).

## Tempo (mesmos vídeos tremor.mp4 e troca.mp4)
| Qualidade | Atraso (Resolume × nosso) | Tremor muda/quadro (R × nosso antes → agora) | Pisca % (R × agora) |
|---|---|---|---|
| Baixa | 0 × **0** (era 67 ms) | 1,43 × 1,90 → **1,35** | 0,46 × 0,50 |
| Média | 0 × **0** (era 101 ms) | 1,80 × 2,54 → **1,40** | 0,72 × 0,59 |
| Alta | 0 × **0** (era 193 ms) | 0,81 × 0,81 → **0,66** | 0,31 × 0,32 |

- Atraso: a imagem sai junto com a máscara do mesmo quadro (anel de 6 cópias no motor; máscara parada há mais de 0,4 s → imagem ao vivo, para nunca congelar).
- Alta: o mesmo PP-MattingV2 480×384 da Média, com suavidade no tempo mais forte (piso 0,9 e portão de movimento 0,8 no lugar de 3,0). Sem atraso na troca.

## O que mudou no código
- `seg-native.js` / `segment.js`: Média e Alta = PP-MattingV2 480×384 (modelo público do PaddleSeg exportado nesse tamanho; nada copiado do Resolume). MODNet sem uso. Limpeza com fila de um (não acumula pedidos).
- `engine.js`: o modelo lê só o retângulo do clipe (`clipRect`, sem faixas); imagem guardada por quadro para sair com a máscara dela.
- `effects2.js`: sem o refino bilateral (serrilhava e furava); a máscara é só esticada, lisa, no retângulo do clipe.
- `seg-post.js`: borda base larga (sigma 16,9 px em 1080; 6,5 com Hard Mask; 12 na Baixa) + 1,7 px × Soft Edge; Filter Specks só apaga mancha menor que valor × 0,5% da imagem; a Alta com mais suavidade no tempo.
