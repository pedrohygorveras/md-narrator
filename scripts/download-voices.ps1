# Baixa o Piper (motor de voz para Windows) e as vozes em português para dentro da extensão.
# Uso: powershell -ExecutionPolicy Bypass -File scripts\download-voices.ps1
# Para outras vozes, acrescente o nome em $voices (lista completa em https://rhasspy.github.io/piper-samples/).

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$piperRelease = 'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip'
$voicesBase = 'https://huggingface.co/rhasspy/piper-voices/resolve/main'

# Formato: <idioma>/<idioma_PAÍS>/<nome>/<qualidade>
$voices = @(
  'pt/pt_BR/cadu/medium',
  'pt/pt_BR/faber/medium',
  'pt/pt_BR/jeff/medium'
)

# Motor do Piper
$bin = Join-Path $root 'bin'
if (-not (Test-Path (Join-Path $bin 'piper\piper.exe'))) {
  New-Item -ItemType Directory -Force $bin | Out-Null
  $zip = Join-Path $bin 'piper.zip'
  Write-Host 'Baixando o Piper...'
  Invoke-WebRequest $piperRelease -OutFile $zip
  Expand-Archive $zip -DestinationPath $bin -Force
  Remove-Item $zip
}

# Vozes: cada uma tem o modelo (.onnx) e a configuração (.onnx.json)
$voicesFolder = Join-Path $root 'voices'
New-Item -ItemType Directory -Force $voicesFolder | Out-Null
foreach ($voice in $voices) {
  $parts = $voice.Split('/')
  $fileName = "$($parts[1])-$($parts[2])-$($parts[3])"
  foreach ($extension in @('onnx', 'onnx.json')) {
    $target = Join-Path $voicesFolder "$fileName.$extension"
    if (Test-Path $target) { continue }
    Write-Host "Baixando $fileName.$extension..."
    Invoke-WebRequest "$voicesBase/$voice/$fileName.$extension" -OutFile $target
  }
}
Write-Host 'Pronto.'
