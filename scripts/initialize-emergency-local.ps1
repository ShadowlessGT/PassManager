param([switch]$OpenEditor)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$path = Join-Path $root 'signing.local.env'
Push-Location $root
try {
    $null = & git check-ignore --quiet --no-index -- signing.local.env
    if ($LASTEXITCODE -ne 0) { throw 'Configuration is not ignored by Git.' }
    $tracked = @(& git ls-files -- signing.local.env)
    if ($LASTEXITCODE -ne 0 -or $tracked.Count) { throw 'Configuration is tracked by Git.' }
    if (Test-Path -LiteralPath $path) { throw 'Configuration already exists and was left unchanged.' }
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
    $security = New-Object Security.AccessControl.FileSecurity
    $security.SetAccessRuleProtection($true, $false)
    $security.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($sid, 'FullControl', 'Allow')))
    $stream = [IO.File]::Open($path, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
    $stream.Dispose()
    [IO.File]::SetAccessControl($path, $security)
    [IO.File]::WriteAllText($path, "KEYSTORE_PASSWORD=`r`nKEY_ALIAS=parola`r`nKEY_PASSWORD=`r`n", (New-Object Text.UTF8Encoding($false)))
    if ($OpenEditor) { Start-Process notepad.exe -ArgumentList ('"' + $path + '"') }
} finally { Pop-Location }
