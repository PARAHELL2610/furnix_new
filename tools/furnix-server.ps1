param(
    [ValidateSet('Start', 'Stop')]
    [string]$Action = 'Start'
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Port = 8000
$Url = "http://127.0.0.1:$Port/"
$PidFile = Join-Path $env:TEMP 'furnix-new-http-8000.pid'

function Get-Listener {
    Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
}

function Stop-VerifiedServer([int]$ProcessId) {
    $StopOutput = & "$env:SystemRoot\System32\taskkill.exe" /PID $ProcessId /T /F 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "Не удалось остановить подтверждённый процесс PID ${ProcessId}: $StopOutput"
    }
}

if ($Action -eq 'Stop') {
    if (-not (Test-Path -LiteralPath $PidFile)) {
        Write-Host 'Нет записи о сервере, запущенном этим скриптом. Работающие процессы не остановлены.'
        exit 0
    }
    $ServerProcessId = [int](Get-Content -LiteralPath $PidFile -Raw)
    $ServerProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $ServerProcessId" -ErrorAction SilentlyContinue
    if ($null -eq $ServerProcess) {
        Remove-Item -LiteralPath $PidFile -Force
        Write-Host 'Процесс сервера уже завершён; устаревшая запись удалена.'
        exit 0
    }
    if ($ServerProcess.Name -notlike 'python*' -or $ServerProcess.CommandLine -notmatch 'http\.server\s+8000') {
        Write-Error "PID $ServerProcessId больше не похож на сервер FURNIX. Не останавливаю его; удалите устаревшую запись $PidFile вручную после проверки процесса."
        exit 1
    }
    $OwnedProcess = Get-Process -Id $ServerProcessId -ErrorAction SilentlyContinue
    if ($null -eq $OwnedProcess) {
        Remove-Item -LiteralPath $PidFile -Force
        Write-Host 'Процесс сервера уже завершён; устаревшая запись удалена.'
        exit 0
    }
    Stop-VerifiedServer -ProcessId $ServerProcessId
    Remove-Item -LiteralPath $PidFile -Force
    Write-Host 'Сервер FURNIX остановлен.'
    exit 0
}

$Listener = Get-Listener
if ($Listener) {
    $Owner = Get-CimInstance Win32_Process -Filter "ProcessId = $($Listener.OwningProcess)" -ErrorAction SilentlyContinue
    Write-Error "Порт 8000 уже занят (PID $($Listener.OwningProcess), $($Owner.Name)). Ничего не остановлено. Проверьте http://127.0.0.1:8000/ или освободите порт вручную."
    exit 1
}

$Python = $env:FURNIX_PYTHON
if (-not $Python) {
    $CodexPython = Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe'
    if (Test-Path -LiteralPath $CodexPython) { $Python = $CodexPython }
}
if (-not $Python -or -not (Test-Path -LiteralPath $Python -PathType Leaf)) {
    Write-Error 'Python не найден. Задайте FURNIX_PYTHON полным путём к существующему python.exe. Установка не выполнялась.'
    exit 1
}

$Process = Start-Process -FilePath $Python -ArgumentList @('-m', 'http.server', "$Port", '--bind', '127.0.0.1') -WorkingDirectory $ProjectRoot -WindowStyle Hidden -PassThru
for ($Attempt = 0; $Attempt -lt 20; $Attempt++) {
    Start-Sleep -Milliseconds 250
    try {
        $Response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
        if ($Response.StatusCode -eq 200) {
            $Listener = Get-Listener
            if (-not $Listener) { continue }
            $Listener.OwningProcess | Set-Content -LiteralPath $PidFile -Encoding ascii
            Write-Host "FURNIX доступен: $Url (HTTP $($Response.StatusCode)). PID: $($Listener.OwningProcess)"
            Write-Host 'Остановка: powershell -ExecutionPolicy Bypass -File .\tools\furnix-server.ps1 -Action Stop'
            exit 0
        }
    } catch { }
}
$Listener = Get-Listener
if ($Listener) {
    $StartedServer = Get-CimInstance Win32_Process -Filter "ProcessId = $($Listener.OwningProcess)" -ErrorAction SilentlyContinue
    $ExpectedCommand = [regex]::Escape($Python) + '"?\s+-m\s+http\.server\s+8000\s+--bind\s+127\.0\.0\.1'
    if ($StartedServer.Name -like 'python*' -and $StartedServer.CommandLine -match $ExpectedCommand) {
        Stop-VerifiedServer -ProcessId $Listener.OwningProcess
    }
}
Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
Write-Error "HTTP-проверка не прошла. Проверьте доступность Python и порт $Port; процесс, созданный этой попыткой, очищен, посторонние процессы не останавливались."
exit 1
