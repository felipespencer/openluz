---
phase: 13-porta-de-entrada
plan: 08
description: "0.3.0-beta.18 publicada"
type: Summary
about: "OpenLuz"
---

# 13-08 — 0.3.0-beta.18 publicada (2026-12-11)

## Feito
- Selftest com o Felipe fora do PC ("sai", 2026-12-11): **75/75 aprovado**, rodado numa cópia do código no commit da
  versão (a5040c7), não no código de hoje; o instalador não leva o `tools/selftest-main.js`, então não dá para rodar nele.
  Recriados os `va.mp4`/`vb.mp4` que o Windows tinha apagado de `%TEMP%\proj-test`.
- Push do `efeitos-resolume` só até 7d79f19 (o commit do estado da beta.18); os consertos do 12-34 feitos hoje
  (91b7d68, f7a135d) ficaram locais, como manda o 12-34.
- `gh release create v0.3.0-beta.18 --target efeitos-resolume --latest` com os quatro arquivos de `dist/b18` e
  `NOTAS.md`: https://github.com/felipespencer/openluz/releases/tag/v0.3.0-beta.18 — Latest; tag em 7d79f19.

## AC
- AC-2 (selftest depois do "saí"): ok, 75/75.
- AC-3 (release Latest com os quatro arquivos): ok, conferido por `gh release list` e `gh release view`.

## Desvios
- O selftest não rodou por `npm test` (o `tools/selftest.mjs` não existe mais); rodou como as baterias fazem:
  Electron com `PROJ_TEST=%TEMP%\proj-test` e pasta de dados isolada.
