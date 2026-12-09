# 12-36 — Melhorias do Background Removal (para escolher depois)

Lista de próximos passos. **Nenhum entra sem a escolha do Felipe, num plano seguinte.**

Em cada item:
- a prova vem medida na bancada (`12-36-MEDIDAS.md`, fotos em `tools/compare/saida/br36/`);
- o custo marcado *estimado* ainda não foi medido e tem de ser medido antes de entrar.

## 1. Pessoa pequena no quadro: recortar só onde há pessoa
- **Prova:** tos64 (Tears of Steel, pessoa minúscula ao fundo).
  - Nosso modelo puro dá máscara vazia com qualquer preparo da imagem.
  - O Resolume 7.29 pega a pessoa.
- **Ideia:** um detector de pessoa acha a caixa onde ela está. O modelo de recorte roda só nessa caixa, ampliada para 480×384. Assim a pessoa ocupa o quadro do modelo.
  - O 7.29 traz um YOLO de segmentação (`ai-models/yolo-segmentation`). O dele não entra no programa.
  - Seria um detector de licença livre, conferida antes.
- **Ganho esperado:** pessoa de fundo e de plano aberto deixa de sumir.
- **Custo (estimado):**
  - um detector pequeno a cada 3–5 quadros, cerca de 5–10 ms na GPU;
  - mais 10–30 MB de memória;
  - quase nada de qps, porque o recorte continua do mesmo tamanho.

## 2. Cena de filme: fechar a diferença com o Resolume
- **Prova:** nos 6 quadros de filme, comparando com o modelo puro sem faixas:
  - nossa saída: 0,88–0,96;
  - Resolume: só 0,57–0,67.
  - Ele faz algo a mais que não descobrimos. Trocar a normalização (−1..1, ImageNet, 0..1, BGR, linear) não fecha.
- **Ideia:** sondar só por comportamento, com imagens sintéticas (gradiente, borda de contraste, quadro escuro), para ver o que ele faz antes do modelo. Hipóteses:
  - ajuste de brilho e contraste;
  - recorte da região da pessoa (ligado ao item 1);
  - média de mais de um quadro.
- **Ganho esperado:** máscara de filme igual à dele, hoje com IoU em torno de 0,6.
- **Custo:**
  - investigação de 1 plano;
  - se for preparo da imagem, cerca de 0 qps.

## 3. Contorno: modelo melhor para cabelo e dedos
- **Prova:** erro de contorno médio de **17 px** na Média. O AC pedia 1,5 px.
  - Nossa saída já é igual ao modelo puro (IoU 0,88–0,96). O que sobra é o desenho do modelo, não o nosso tratamento da borda.
- **Ideia:** testar modelos de matting de licença livre mais fortes em cabelo e dedos. A troca só vale se bater **mais perto do Resolume**, e não só "mais bonito", já que a referência é ele.
- **Ganho esperado:** contorno abaixo de 10 px, com mãos e fios mais fiéis.
- **Custo (estimado):**
  - modelos maiores custam 2–4× o tempo do PP-MattingV2 (hoje cerca de 101 ms entre o quadro entrar e a máscara sair, na Média);
  - mais 50–150 MB de memória;
  - poderia ser só a Alta, que hoje é o mesmo modelo da Média.

## 4. Atraso total: previsão de movimento
- **Prova:** o atraso entre a máscara e a imagem caiu para **0** nas três qualidades.
  - Isso foi feito segurando a imagem até a máscara dela ficar pronta. A imagem toda sai uns **67 / 101 / 193 ms** (Baixa / Média / Alta) depois do ao vivo.
  - O atraso total do Resolume ainda não foi medido. A bancada mede só um contra o outro.
- **Ideia:**
  1. Medir primeiro o atraso total dos dois, com um contador na câmera e a saída fotografada.
  2. Se o nosso for maior, prever a máscara com o fluxo de movimento entre dois quadros e soltar a imagem ao vivo.
- **Ganho esperado:** até 60–190 ms a menos de atraso total na câmera, importante para quem dança na frente da projeção.
- **Custo (estimado):**
  - fluxo de movimento em resolução baixa, cerca de 2–4 ms na GPU;
  - risco de "fantasma" na borda em movimento rápido.

## Conserto que já entrou junto (fora da lista)
- `app/browser.js`: a lista de câmeras se refaz sozinha quando uma câmera USB é ligada ou desligada (`devicechange`). Antes, era preciso reabrir o navegador de fontes.
