$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
& "$env:SystemRoot\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /optimize+ /target:exe /out:Reader.exe Reader.cs Focus.cs
exit $LASTEXITCODE
