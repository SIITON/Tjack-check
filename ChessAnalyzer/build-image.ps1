$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
docker buildx build --platform linux/amd64 --provenance=false --sbom=false --tag chess-analyzer:latest --output "type=docker,dest=chess-analyzer-image.tar" .
if ($LASTEXITCODE -ne 0) { throw 'Image build failed' }
Get-Item -LiteralPath ./chess-analyzer-image.tar | Select-Object Name, Length
