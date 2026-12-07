# 12-35 — Como o Resolume Arena 7.29 organiza o recorte de fundo e a decodificação

Só comportamento. Nada de código, shader ou texto do `.wired` foi copiado (regra openlume-copiar-resolume).
Medido em 07/12/2026 no Arena 7.29.0 rev 33052, numa composição nova sem salvar, pela API REST (porta 8080), com o nvidia-smi e os contadores de GPU do Windows. Arena fechado no fim; nenhuma composição foi gravada.

## 1. O que mudou no recorte desde o 7.28

Fonte: `plugins/wire/Background Removal.wired` de 12/11/2026, lido em pasta temporária, fora do repositório.

**Igual ao 7.28:**
- Os 3 modelos e tamanhos: Low PP-HumanSeg 192, Medium PP-MattingV2 480, High MODNet-HRNet 640 (`ai-models/human-segmentation/onnx/`)
- Roda em processo nativo: onnxruntime.dll + DirectML.dll de 12/11 na pasta do programa
- Mesmas etapas: o modelo, depois limpeza (tapar buracos, tirar manchas), suavidade no tempo, borda guiada pela imagem, borda macia, Refine Edge, Mode e Invert

**Novo ou explícito no 7.29:**
- **A IA trabalha 1 quadro atrás, de propósito.** O nó devolve a máscara junto com a **imagem original atrasada 1 quadro**, para a máscara casar com a imagem. Quem precisa da imagem sem atraso usa a entrada crua. Ou seja: o desenho do quadro N não espera a IA do quadro N; usa a máscara do N−1 com a imagem do N−1.
- A Edge Refinement (alinhar a borda à imagem a cada quadro) virou entrada própria do nó, ligada por padrão.
- O aviso de pôr o efeito antes do Transform (a IA quer a resolução nativa) agora vem na descrição.
- Os parâmetros pela API: Opacity, Refine Edge, Soft Edge, Fill Holes, Hard Mask, Filter Specks, Temporal Smoothness, Mode, Invert, Model Quality (Low, Medium, High). 7 presets, os mesmos nomes do 7.28.

## 2. Onde ele decodifica os vídeos com o recorte ligado

4 camadas com H.264 4K30 (2 leves e 2 pesados de tools/estresse/clipes). HEVC 4K não abriu no Arena ("the requested file cannot be opened").

| Situação | Placa (total) | Decodificador da placa | CPU do Arena (de 1200%) |
|---|---|---|---|
| 4×4K, sem recorte | 9% | **0%** | 728% |
| 4×4K, recorte Medium nas 4 | 10% (máx. 18) | **0%** | 847% |

- **O Arena 7.29 decodifica H.264 4K no processador**, com ou sem recorte: o decodificador da placa ficou em 0% o tempo todo.
- O avcodec dele tem NVDEC, D3D11VA e DXVA compilados, mas não usou nesses arquivos.
- A placa fica livre para a composição e para a IA.

## 3. O que ele faz quando o recorte não acompanha

Uso da placa só do processo do Arena, pelo contador do Windows (engtype 3D, que é onde o DirectML aparece):

| Situação | Uso 3D do Arena |
|---|---|
| recorte desligado | 3,8% |
| Medium nas 4 | 17,8% |
| High nas 4 (MODNet 640, mais pesado) | **8,5%** |

O vídeo seguiu no tempo real nos três casos: 5,3 s de vídeo em 5,2 s de relógio no High; 5,4 em 5,0 no Medium; 5,3 em 5,0 sem recorte.

- **Observado:** com o modelo mais pesado o uso da placa **caiu** em vez de subir, e o vídeo não atrasou.
- **Inferido:** a IA roda fora do caminho do desenho e, quando não dá conta, faz menos inferências (a máscara fica mais tempo igual) em vez de segurar o quadro. Junto com o "1 quadro atrás", o desenho nunca espera a IA.
- **Não medido:** o qps da composição (a API não expõe). A conclusão sobre o desenho vem do tempo do vídeo e do uso da placa, não do contador de quadros.

## O que isso diz para o OpenLuz

1. O desenho nunca pode esperar o recorte nem o decodificador: no pior caso, a máscara (ou o quadro) fica a de antes.
2. O Resolume não divide a placa entre a decodificação de muitos vídeos e a IA: decodifica no processador e deixa a placa para composição e IA.
3. Nosso 0b14777 fez o contrário no caso da cena de efeitos: pôs 2 decodificadores do Lízu na placa junto com o recorte.
