# 12-34: vídeos reais do YouTube para o stress test (pedido do Felipe, 2026-12-05). Só vídeos com licença Creative Commons
# (filmes abertos da Blender e filmagens marcadas CC). Saem em tools/estresse/clipes/reais (fora do git), 90 s de cada.
# Uso: powershell -File tools/estresse/baixa-reais.ps1
$ErrorActionPreference = 'Continue'
$raiz = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$ff = Join-Path $raiz 'tools\ffmpeg'
$sai = Join-Path $PSScriptRoot 'clipes\reais'; New-Item -ItemType Directory -Force $sai | Out-Null
# nome | id | trecho | formatos ("4k-vp9", "4k-av1", "1080-h264", "720-h264")
$lista = @(
  @('spring',        'WhWc3b3KhnY', '*60-150',  '2k-vp9,1080-h264'),
  @('charge',        'UXqq0ZvbOnk', '*30-120',  '4k-av1,4k-vp9,1080-h264'),
  @('tears-of-steel','OHOpb2fS-cM', '*120-210', '4k-vp9,1080-h264,720-h264'),
  @('sprite-fright', '_cMxraX_5RE', '*120-210', '4k-vp9,1080-h264'),
  @('drone-praia',   '3JZdzuf75-4', '*60-150',  '4k-vp9,1080-h264'),
  @('rua-estocolmo', 'Jr9x-RB4E1U', '*300-390', '4k-vp9,1080-h264'),
  @('show-luzes',    '5Ozo9fy4ajM', '*0-15',    '4k-vp9,1080-h264'),
  @('show-drone',    '3ZlVeCr7W6I', '*0-44',    '4k-vp9,1080-h264')
)
# pela LARGURA: filme em scope (2,39:1) tem 4K com 3840×1606, e a altura nunca chega a 2160
$fmt = @{
  '4k-vp9'    = 'bv*[width>=3800][vcodec^=vp09]+ba[acodec^=opus]/bv*[width>=3800][vcodec^=vp]+ba';
  '4k-av1'    = 'bv*[width>=3800][vcodec^=av01]+ba';
  '2k-vp9'    = 'bv*[width>=2040][vcodec^=vp]+ba[acodec^=opus]';
  '1080-h264' = 'bv*[width>=1900][width<=2048][vcodec^=avc1]+ba[acodec^=mp4a]';
  '720-h264'  = 'bv*[width>=1270][width<=1280][vcodec^=avc1]+ba[acodec^=mp4a]'
}
foreach ($v in $lista) {
  foreach ($q in $v[3].Split(',')) {
    $ext = if ($q -like '*h264') { 'mp4' } else { 'webm' }
    $alvo = Join-Path $sai "$($v[0])-$q.$ext"
    if (Test-Path $alvo) { "já tem $alvo"; continue }
    "baixando $($v[0]) $q"
    yt-dlp -q --no-warnings --no-playlist --ffmpeg-location $ff -f $fmt[$q] --merge-output-format $ext `
      --download-sections $v[2] -o $alvo "https://www.youtube.com/watch?v=$($v[1])"
  }
}
# confere o que veio de fato (resolução, codec, quadros por segundo, taxa de bits) lendo o arquivo
Get-ChildItem $sai -File | Where-Object { $_.Name -notmatch '\.part$' } | ForEach-Object {
  $i = (& (Join-Path $ff 'ffmpeg.exe') -hide_banner -i $_.FullName 2>&1 | Out-String)
  $v = ([regex]'Video: (\w+).*?, (\d{3,5})x(\d{3,5}).*?(?:, ([\d.]+) fps)').Match($i)
  $b = ([regex]'bitrate: (\d+) kb/s').Match($i).Groups[1].Value
  '{0,-36} {1,-5} {2}x{3} {4} fps {5} kb/s {6:N0} MB' -f $_.Name, $v.Groups[1].Value, $v.Groups[2].Value, $v.Groups[3].Value, $v.Groups[4].Value, $b, ($_.Length / 1MB)
}

# o corte de trecho deixa o vídeo do WebM começando segundos depois do som: recorta do primeiro quadro (acerta-inicio.mjs)
node (Join-Path $PSScriptRoot 'acerta-inicio.mjs')
