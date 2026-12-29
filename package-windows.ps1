$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$name = "Raid-Atlas-$version-win-x64"
$stage = Join-Path $PSScriptRoot ("dist/build-" + [guid]::NewGuid())
$app = Join-Path $stage 'Raid Atlas'
New-Item -ItemType Directory -Path "$app/data", "$app/ocr" -Force | Out-Null
Copy-Item -Path *.cjs,package.json,package-lock.json,README.md,LICENSE,ui,maps2d,docs -Destination $app -Recurse
Copy-Item -Path ocr/*.py,ocr/requirements.txt,ocr/windows-x64.txt,ocr/tips.json -Destination "$app/ocr"
python build-ocr.py "$app/runtime"
if ($LASTEXITCODE) {throw "Portable OCR build failed"}
Copy-Item -LiteralPath data/quest-locations.json -Destination "$app/data"
$csc = "$env:SystemRoot\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $csc /nologo /optimize+ /target:exe "/out:$app/Reader.exe" Reader.cs Focus.cs
if ($LASTEXITCODE) {throw "Reader build failed"}
& $csc /nologo /optimize+ /target:winexe "/out:$app/Raid Atlas.exe" Launcher.cs
if ($LASTEXITCODE) {throw "Launcher build failed"}
Push-Location $app
try {
    npm.cmd ci --omit=dev --ignore-scripts --no-audit --no-fund --prefer-offline
    if ($LASTEXITCODE) {throw "Dependency install failed"}
} finally {Pop-Location}
$runtime = Join-Path $app 'node_modules/electron'
New-Item -ItemType Directory -Path $runtime -Force | Out-Null
Copy-Item -LiteralPath node_modules/electron/dist -Destination $runtime -Recurse
$zip = Join-Path $PSScriptRoot "dist/$name.zip"
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($stage, "$stage.zip")
Move-Item -LiteralPath "$stage.zip" -Destination $zip -Force
$hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
"$hash  $name.zip" | Set-Content -Encoding ascii -Path "$zip.sha256"
Write-Output $app
Write-Output $hash
