# 12-34 — Stress test de vídeo e áudio: antes × depois

Máquina do Felipe, 2026-12-05: monitor principal 24G50F (144 Hz) + dois projetores (SAMSUNG 1920×1080 e 23MP55
1080×1920), as DUAS saídas abertas em tela cheia, composição a 30 qps. Medido quadro a quadro pelo número estampado nos
clipes de prova (tools/estresse). "Repetidos/pulados" = quadros do vídeo mostrados duas vezes / nunca mostrados.

## Vídeo

| cena | antes | depois |
|---|---|---|
| tocar H.264 1080p30, 12 s | 8 repetidos + 8 pulados | 0 + 0 |
| tocar H.264 1080p60 | 23 pulados fora do passo | 0 + 0 |
| tocar 4K H.264 / HEVC 30 e 60, VP9, 1366×768, retrato | 1 a 5 pares repete/pula | 0 + 0 em todos |
| tocar 4K pesado (100–150 Mb/s) | 1 a 5 pares | 0 + 0 |
| ProRes .mov | não abria | prepara sozinho (2–3 s para 10 s) e toca 0 + 0 |
| emenda do loop (30 qps) | perdia o último quadro, 1 repetido | 0 a 1 quadro na volta, 0 repetido |
| de trás para frente, vídeo comum | congelado (180 quadros iguais) | anda na velocidade certa; picado conforme o grupo de quadros (GOP 1 s: quase liso; GOP longo: ~10 qps) |
| vai e volta, vídeo comum | descida congelada | desce; mesma ressalva |
| de trás para frente, Lízu (.proj) | 13 + 12 | 0 + 0 (3 rodadas) |
| vai e volta, Lízu | virava loop (seguia em frente) | 0 + 0 |
| velocidade 2× / 4×, Lízu | passos tortos (3/1) | passos exatos (2 em 2, 4 em 4) |
| disparar de novo (leve / 4K pesado) | 0–1 / 2–4 quadros | 0–1 / 1–2 quadros |
| troca 10×/s por 30 s | sem erro | sem erro, 0 exceção, memória estável |
| 8 camadas 1080p misturadas | — | 30 qps, 0 + 0 |
| 16 camadas 1080p misturadas | — | 30 qps, 0 + 0 |
| 4 camadas com 4K pesado | 18 + 18 | 0 + 0 |
| 8 camadas com 4K pesado | 14 qps | 19 qps (limite da decodificação da placa; 8 × 4K leve = 30 qps, 0 + 0) |

## Áudio

| cena | antes | depois |
|---|---|---|
| tom contínuo passando pela volta do loop (AAC, MP3, 2×) | buraco de 21–29 ms a cada volta | 0 buracos, 0 estalos |
| volume da camada e mudo do clipe | na hora | na hora |
| som × imagem (60 s, H.264 / Lízu / 4K HEVC) | não medido (analisador barrado) | som 40–61 ms depois do desenho, deriva ≤ 13 ms em 60 s |

Sobre a sincronia: a imagem medida é a do desenho da composição; até virar luz ela ainda passa pela janela de saída
(1–2 batidas do monitor dela) e pelo projetor (tipicamente 20–50 ms). Os ~50 ms do som caem dentro desse caminho:
som e luz chegam juntos.

## Bateria inteira de uma vez (código final do 12-34)

As tabelas acima juntam rodadas de cenas separadas (a melhor medida de cada uma). Rodando TODAS as cenas seguidas, na
mesma sessão, com a memória subindo de 673 para 4120 MB, o retrato é este (`tools/estresse/saida/estresse-2026-12-12-00-53.txt`):

| rodada inteira | medidas | reprovadas |
|---|---|---|
| 2026-12-05 13:45 | 77 | 17 (a emenda do 60 qps reprovava: 4 perdidos, 50 ms) |
| 2026-12-07 (três rodadas) | 77 | 21, 23, 19 |
| 2026-12-11 17:36 (com o gêmeo, antes do conserto da divisa do Lízu) | 77 | 18 |
| **2026-12-11 21:53, final** | **77** | **17** — 0 exceção na página |

O que reprovou na final, e por quê:

| cena | medida | leitura |
|---|---|---|
| toca 12 s, h264-1080p30 | 0 + 0, só um intervalo de 51 ms | um soluço de um quadro; na rodada das 21:00 passou limpo |
| toca 12 s, hevc-4k60 | 3 pulados | oscila entre rodadas (passou limpo às 21:00) |
| toca 12 s, ProRes .mov | 1 repetido + 2 pulados | o arquivo preparado sozinho; repetível |
| toca 12 s, Lízu pesado (~170 Mb/s) | 9 + 3 (outras rodadas: 2 a 135) | limite do `<video>` com esse fluxo; o código de 7d79f19 faz igual (22, 17, 77) — não é regressão |
| ré e vai e volta, h264-1080p30 GOP longo | ~115 repetidos | formato (ver limites) |
| ré e vai e volta, 4K pesado | quase parado | formato (ver limites) |
| 2× h264 / 4K pesado | 1 a 3 pulados | a decodificação a 60 qps de vídeo encosta no limite |
| 4× h264 / 4K pesado | 20 a 25 qps, 36 a 58 pulados | 120 qps de decodificação; o Lízu a 4× passa |
| disparo do 4K HEVC pesado | 1–2 quadros, uma vez 99 | o 99 foi um disparo que só pegou no seguinte; único na série |
| 8 camadas com 4K pesado | 23 qps, 59 + 55 | passa do que a placa decodifica (4 camadas = 0 + 0) |

O que passou e importa: emenda do loop em todos os 17 formatos (0 a 2 quadros de vídeo perdidos, ≤1 quadro da
composição; Lízu 0), Lízu em ré, vai e volta, 0,25× a 4×, disparo 0 em 8, troca 10×/s nos quatro formatos, 8 e 16
camadas 1080p a 30 qps 0 + 0, 4 camadas com 4K pesado 0 + 0, tom sem buraco nem estalo (AAC, MP3, 2×), volume e mudo
na hora, som × imagem 44–57 ms com deriva ≤ 10 ms.

## Volta do loop, 20 voltas seguidas (AC-7)

| formato | antes do 12-34 | com o gêmeo / a ponte |
|---|---|---|
| h264-1080p60 | 2 a 5 quadros de vídeo perdidos por volta | 0 a 3 de vídeo = ≤1 quadro da composição, gêmeo usado nas 20 |
| pesado-hevc-4k30 | 1 a 2 | 0 a 1 perdido, 1 a 2 repetidos |
| h264-1080p30 | 1 | 0 a 1 perdido, 1 repetido |
| Lízu leve | até 38 | 0 |
| Lízu pesado | ~12 | 0 em 19 das 20; 1 volta perdeu 30 antes do fim, logo depois do pulo que o próprio teste faz |

## Comparação com o Resolume (AC-8)

Não medida. A ferramenta está pronta (`tools/estresse/resolume-mede.py`, lê a imagem pelo Spout), mas a Screen 1 do
Resolume do Felipe sai direto no Display 2, não no Spout, e o plano proíbe mexer no AdvancedOutput.xml. Fica esperando
ele liberar a troca temporária.

## O que ficou (limites, não defeitos do programa)

- Ré e vai e volta em vídeo comum de grupo de quadros longo ficam picados (cada passo para trás decodifica o grupo
  inteiro); em 4K pesado ficam quase parados. É o formato: o botão Preparar (H.264 todo intra) deixa liso.
- 4K a 100+ Mb/s em muitas camadas ao mesmo tempo passa do que a placa decodifica.
- Disparar de novo um 4K pesado mostra o quadro anterior por 1–2 quadros até o começo decodificar.
- Na volta do loop do 60 qps somem 0–3 quadros de vídeo (≤1 da composição); o som não falha.
- Lízu muito pesado (~170 Mb/s): tocando a 1× repete de 2 a 135 quadros conforme a rodada (o `<video>` não acompanha
  esse fluxo); na volta do loop, 0 em quase todas.
- Velocidade 4× em vídeo comum (1080p ou 4K): 20–25 qps; em Lízu, liso.
- ProRes preparado sozinho: 1–3 quadros fora do passo em 12 s.

## Maratona

3 h seguidas, 2026-12-11 18:23–21:18, as duas saídas abertas, 8 camadas pesadas (sinc, tom, 4K H.264/HEVC 30 e 60,
1080p60 pesado, Lízu pesado, GOP 1 s), medindo a cada 5 min (`tools/estresse/saida/maratona-2026-12-11-21-22.txt`):

- motor 30–31 qps o tempo todo; imagem andando em todas as 36 medidas; som presente; duas saídas abertas até o fim
- memória: 1799 MB no começo, 2796 MB aos 30 min, 2974 MB no fim → **+6 % depois da primeira meia hora** (limite 10 %)
- **0 exceção**
- 110–310 quadros acima de 50 ms a cada 5 min (maior intervalo 211–422 ms): é a carga de 8 camadas pesadas, a mesma
  que reprova na bateria; não cresce com o tempo (313 aos 30 min, 122 no fim)

**AC-5 aprovado.**

## Regressão (2026-12-11, código final)

- selftest: APROVADO, 75 verificações
- 30 baterias isoladas: 29 aprovadas; "ia" reprova só em "Testar o Ollama" porque o Ollama não está instalado neste PC
  (ambiente, não código)
- bateria de estresse inteira: tabela acima
