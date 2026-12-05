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

## O que ficou (limites, não defeitos do programa)

- Ré e vai e volta em vídeo comum de grupo de quadros longo ficam picados (cada passo para trás decodifica o grupo
  inteiro); em 4K pesado ficam quase parados. É o formato: o botão Preparar (H.264 todo intra) deixa liso.
- 4K a 100+ Mb/s em muitas camadas ao mesmo tempo passa do que a placa decodifica.
- Disparar de novo um 4K pesado mostra o quadro anterior por 1–2 quadros até o começo decodificar.
- Na volta do loop do 60 qps somem 2–4 quadros de vídeo (o som não falha).
- Lízu muito pesado (431 MB em 20 s): perde ~12 quadros na volta do loop.

## Maratona

(ver abaixo — preenchido ao fim das 3 h)
