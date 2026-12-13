param(
    [string]$Blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe',
    [string]$Python = 'python'
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path -LiteralPath $Blender)) { throw "Blender was not found: $Blender" }
Push-Location $projectRoot
try {
    & $Python -c 'import PIL, numpy'
    if ($LASTEXITCODE -ne 0) { throw 'Asset authoring requires Pillow and numpy. Web playback does not.' }
    & $Blender -b --python-exit-code 1 --python tools/export_web_scene.py
    if ($LASTEXITCODE -ne 0) { throw 'Source export failed' }
    & $Blender -b --python-exit-code 1 --python tools/bake_web_ambient.py
    if ($LASTEXITCODE -ne 0) { throw 'Ambient shading failed' }
    & $Python tools/optimize_web_scene.py
    if ($LASTEXITCODE -ne 0) { throw 'Optimization or geometry verification failed' }
} finally { Pop-Location }
