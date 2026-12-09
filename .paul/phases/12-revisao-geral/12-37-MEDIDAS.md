# 12-37 — Medidas (2026-12-09, Felipe fora de casa: "vai fazendo")

## 1. Atraso total que o recorte põe na imagem (AC-1)
Como foi medido (`tools/compare/br-atraso.mjs` e `br-atraso.py`):
- troca.mp4 toca sem parar, e o quadro na tela se lê pela cor.
- São 4 rajadas de 6 s, sem reiniciar o clipe: bypass, ligado, bypass, ligado.
- As trocas de imagem entram numa reta `t = a + período·k + atraso·ligado`.
- O período real do vídeo sai da própria reta (664 ms; o relógio do vídeo anda cerca de 0,4% diferente do relógio do PC). Sem esse ajuste, a deriva dava cerca de 60 ms entre as rajadas.

| Qualidade | Resolume 7.29 | OpenLuz | Diferença |
|---|---|---|---|
| Baixa | **14 ms** (resíduo 22) | 47 ms (resíduo 10) | +33 ms |
| Média | **12 ms** (resíduo 22) | 68 ms (resíduo 12) | +56 ms |
| Alta | **44 ms** (resíduo 31) | 61 ms (resíduo 10) | +17 ms |

- **Resíduo:** vem da amostragem. Nosso a 30 qps (1 quadro = 33 ms); Resolume a cerca de 58 qps pelo Spout, com tremor de cerca de ±30 ms na apresentação.
- **Leitura:** na Baixa e na Média, o Resolume quase não segura a imagem (menos de meio quadro), e o nosso segura cerca de 2 quadros. Na Alta, os dois seguram cerca de 1,5 quadro.
  - O caminho do nosso é: leitura assíncrona da placa, worker, processo nativo, modelo, limpeza, volta e só então a imagem sai.
  - Proposta para um plano seguinte: encurtar esse caminho, que é onde ficaram os 33–56 ms.
- **Medição do Resolume (2026-12-09, com o ok do Felipe: "pode trocar pro spout e medir"):**
  - Screen 1 trocada para Spout no AdvancedOutput.xml, com backup `AdvancedOutput.xml.bak-claude-12-37`.
  - A fatia lia 3840×2160 numa composição de 1920×1080 (o clipe saía num quarto da imagem) e foi posta em 1920×1080 só para a medida.
  - No fim o arquivo original voltou, byte a byte (Display 2, tela cheia).

## 2. Recortar só onde há pessoa (AC-2)
Protótipo fora do programa: `tools/compare/br-pessoa.py`, com YOLOX-Nano (Apache 2.0) e o nosso PP-MattingV2 480×384. Os 18 quadros da bancada 12-36 foram comparados com o Resolume Medium.

| Variante | IoU médio | tos64 | Quadros de uma pessoa |
|---|---|---|---|
| Sem caixa (hoje) | 0,773 | 0,000 | — |
| **Caixa única, margem 1,3** | **0,811** | **0,687** | iguais (a caixa não cabe e fica o quadro inteiro) |
| Caixa única, margem 1,6 | 0,785 | 0,209 | iguais |
| Uma caixa por pessoa | 0,806 | 0,449 | f03 0,973 → 0,862 (o detector achou uma cadeira) |

- **Cena de filme:** não muda com a caixa (tos4/20/24/44/56 iguais). A diferença com o Resolume continua em aberto.
- **Várias pessoas:** com uma caixa por pessoa, f05-2p foi de 0,73 para 0,80 e f05-3p de 0,71 para 0,87. Mas essa variante pega objetos como pessoa e piora quadros de uma pessoa, por isso ficou fora.

## 3. No programa (AC-3)
O que entrou:
- `seg-native.js`: detector a cada 4 pedidos.
- `segment.js`: a caixa, com folga para não tremer. Trocar de caixa zera a suavidade no tempo, e duas leituras sem pessoa voltam ao clipe inteiro.
- `engine.js`: lê a caixa no lugar do clipe e lê o clipe inteiro para o detector, já em 416 no lado maior.
- `seg-post.js`: borda e Filter Specks continuam medidos em relação ao clipe.

Armadilha achada no caminho:
- reduzir o quadro de 480×384 para 416 no processo, pegando o vizinho mais próximo, apagava a pessoa pequena (nota 0,18);
- lido pela placa direto do quadro inteiro, a nota vai a 0,74.

Bancada v5 (só o nosso lado; fotos do Resolume da v4):

| Qualidade | IoU médio v4 → v5 | tos64 | Borda do tos64 (Resolume × nosso) | Outros 17 quadros |
|---|---|---|---|---|
| Baixa | 0,798 → 0,798 | 0,029 (sem caixa, como planejado) | — | idênticos |
| Média | 0,765 → **0,801** | 0,000 → **0,652** | 46 × 55 px | idênticos |
| Alta | 0,756 → **0,792** | 0,000 → **0,662** | 41 × 55 px | idênticos |

- Na primeira versão a borda era medida na tela (alt = altura da caixa na tela) e dava 70 px no tos64. Medida no clipe, dá 55 px, mais perto dos 46 px dele. Isso sugere que o Resolume desfoca em pixels do modelo.
- **Ritmo:** Média com e sem caixa a 30 máscaras/s e 30 qps; o modelo passou de 20 para 22 ms. Os pesos do detector ocupam 3,7 MB.
- **Regressão:**
  - selftest APROVADO, 75 verificações;
  - cena de efeitos 3/3 sem cair, 0 exceções;
  - com 8 camadas, 29,2 / 29,4 / 29,4 qps; o maior intervalo, de 142 a 183 ms, já marcava "REPROVA" no 12-35 e no 12-36.

## Em aberto
- A cena de filme (0,56–0,70 contra o Resolume).
- Uma caixa por pessoa, se aparecer um detector que não confunda objetos.
- Ainda não visto com pessoa andando de longe: cada troca de caixa zera a suavidade no tempo; precisa do olho do Felipe num vídeo de plano aberto.
