# Launch only a disposable local process and import synthetic data.
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$dir = Join-Path ([System.IO.Path]::GetTempPath()) ('efterdrag-' + [guid]::NewGuid().ToString())
New-Item $dir -ItemType Directory | Out-Null
$listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
$listener.Start()
$port = $listener.LocalEndpoint.Port
$listener.Stop()
$base = "http://127.0.0.1:$port"
$before = @{}
foreach ($key in 'DATA_DIR','PORT','NODE_ENV','APP_PASSWORD','APP_ORIGIN','DASHBOARD_READ_TOKEN') {
    $before[$key] = [Environment]::GetEnvironmentVariable($key)
}
$env:DATA_DIR = $dir
$env:PORT = $port
$env:NODE_ENV = 'test'
$env:APP_PASSWORD = [guid]::NewGuid().ToString()
$env:APP_ORIGIN = ''
$env:DASHBOARD_READ_TOKEN = ''
$token = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes("test:$env:APP_PASSWORD"))
$headers = @{ Authorization = "Basic $token" }
function Invoke-ChessProbe($Path, $Method = 'GET', $Data = $null, $Code = 200, $Auth = $headers) {
    $argsMap = @{ Uri = "$base/api/$Path"; Method = $Method; Headers = $Auth; TimeoutSec = 10 }
    if ($null -ne $Data) {
        $argsMap.ContentType = 'application/json; charset=utf-8'
        $argsMap.Body = [Text.Encoding]::UTF8.GetBytes(($Data | ConvertTo-Json -Depth 12 -Compress))
    }
    try { $response = Invoke-RestMethod @argsMap }
    catch {
        if ([int]$_.Exception.Response.StatusCode -ne $Code) { throw }
        Write-Host "$Method $Path $Code"
        return
    }
    if ($Code -ne 200) { throw "Expected $Code on $Path" }
    Write-Host "$Method $Path 200"
    return $response
}
try {
    $proc = Start-Process -FilePath (Get-Command node).Source -ArgumentList 'server/src/index.js' -WindowStyle Hidden -RedirectStandardError "$dir/server.log" -PassThru
    for ($i = 0; $i -lt 30; $i++) {
        try { if ((Invoke-RestMethod "$base/api/health").ok) {break} } catch { Start-Sleep -Milliseconds 250 }
    }
    if ($proc.HasExited -or $i -ge 30) {throw 'Server did not start'}
    Invoke-ChessProbe 'games' 'GET' $null 401 @{}
    Invoke-ChessProbe 'dashboard/v1/summary' 'GET' $null 404
    Invoke-ChessProbe 'missing' 'GET' $null 404
    Invoke-ChessProbe 'settings' 'PATCH' @{limit=0} 400
    Invoke-ChessProbe 'players' 'POST' @{name='FixtureWhite'} | Out-Null
    Invoke-ChessProbe 'players' 'POST' @{name='fixturewhite'} 409
    $pgn = [System.IO.File]::ReadAllText((Resolve-Path 'tests/mate.pgn').Path)
    $import = Invoke-ChessProbe 'imports/pgn' 'POST' @{pgn=$pgn;confirm=$true}
    if ($import.valid -ne 1) {throw 'Bad PGN import'}
    Invoke-ChessProbe 'games/1/notes' 'PATCH' @{rev=1;ply=2;note='example'} | Out-Null
    $export = Invoke-ChessProbe 'export'
    Invoke-ChessProbe 'import' 'POST' @{backup=$export} 409
    $word = [string][char]0xC5 + 'TERST' + [char]0xC4 + 'LL'
    Invoke-ChessProbe 'import' 'POST' @{backup=$export;confirm=$word} | Out-Null
    if ((Invoke-ChessProbe 'games/1').notes[0].note -ne 'example') {throw 'Restore failed'}
    if (!(Get-ChildItem "$dir/backups/before-restore-*.db")) {throw 'Missing snapshot'}
} catch {
    Get-Content -LiteralPath "$dir/server.log"
    throw
} finally {
    if ($proc -and !$proc.HasExited) { Stop-Process -Id $proc.Id; $proc.WaitForExit() }
    foreach ($key in $before.Keys) { [Environment]::SetEnvironmentVariable($key,$before[$key]) }
    $resolved = (Resolve-Path -LiteralPath $dir).Path
    if ((Split-Path $resolved) -eq [System.IO.Path]::GetTempPath().TrimEnd('\') -and (Split-Path $resolved -Leaf) -match '^efterdrag-[a-f0-9-]{36}$') {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
