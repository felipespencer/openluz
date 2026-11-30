---
phase: 12-revisao-geral
plan: 25
type: Summary
about: "OpenLuz"
completed: 2026-11-30
---

# 12-25: Composição e Prévia com os projetores montados

Fechado em 2026-11-30, aprovado pelo Felipe no programa. Commit fbc236f, mais a correção da regressão (ainda sem commit).

## Entregue
- Composição em cima e Prévia embaixo, cada tela no lugar da área de entrada dos slices (como no assistente
  Projetores), somando a luz na sobreposição; projetor em pé aparece em pé
- Prévia: o clipe clicado pelo nome passa pelos mesmos slices, emendas e máscaras, sem tocar no que vai ao projetor
- Quadro Projetores removido; botão Saída avançada e lista de telas continuam embaixo; clicar no NOME da tela abre a
  Saída avançada nela
- Divisória `splitPrev`, guardada nas preferências

## Desvios
- Três maquetes erradas até entender o pedido ("como eu monto no começo")
- `app/engine.js` ganhou `srcOverride`, só no caminho da Prévia (o plano dizia para não mexer no motor)
- `tools/direita-check.mjs` apagada (testava o quadro removido); `monitores-check` atualizada

## Regressão
- Achado e consertado: as montagens deixavam o quadro do motor com a última tela desenhada, e o selftest reprovava
  Tilt Shift, CRT e Acuarela. Agora o laço devolve a composição no fim do quadro.
- selftest 75/75; baterias da lista e avulsas aprovadas (run-1225, e as repetidas depois da correção)
- modelo3d: o arquivo padrão em Downloads não existe mais (rodada com `esfera-300k.glb`); a lista do seletor abria
  debaixo do ponteiro e as setas partiam do último item. A bateria agora aperta Home antes. 13/13.
- previa-projetores 17/17, monitores 22/22, transicao-contagotas 15/15, mistura 48/48

## Não conferido
- Na parede, com os projetores montados um por cima do outro pelo assistente (a bateria usa telas montadas por código)
