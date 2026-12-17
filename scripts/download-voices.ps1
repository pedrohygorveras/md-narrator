# Baixa o Piper e as vozes para bin/ e voices/, para rodar a extensão direto do código.
# powershell -ExecutionPolicy Bypass -File scripts\download-voices.ps1

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$voices = 'pt/pt_BR/cadu/medium', 'pt/pt_BR/faber/medium', 'pt/pt_BR/jeff/medium'

if (-not (Test-Path "$root\bin\piper\piper.exe")) {
  New-Item -ItemType Directory -Force "$root\bin" | Out-Null
  Invoke-WebRequest 'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip' -OutFile "$root\bin\piper.zip"
  Expand-Archive "$root\bin\piper.zip" "$root\bin" -Force
  Remove-Item "$root\bin\piper.zip"
}

New-Item -ItemType Directory -Force "$root\voices" | Out-Null
foreach ($voice in $voices) {
  $p = $voice.Split('/')
  $id = "$($p[1])-$($p[2])-$($p[3])"
  foreach ($ext in 'onnx', 'onnx.json') {
    if (-not (Test-Path "$root\voices\$id.$ext")) {
      Invoke-WebRequest "https://huggingface.co/rhasspy/piper-voices/resolve/main/$voice/$id.$ext" -OutFile "$root\voices\$id.$ext"
    }
  }
}
