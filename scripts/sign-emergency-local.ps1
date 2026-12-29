param([switch]$Wait)
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Security\Microsoft.PowerShell.Security.psd1')
Import-Module (Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Utility\Microsoft.PowerShell.Utility.psd1')
$root = Split-Path -Parent $PSScriptRoot
$config = Join-Path $root 'signing.local.env'
$status = Join-Path $env:LOCALAPPDATA 'ParolaEmergencySigning-status.txt'
$vaultDir = Join-Path $env:LOCALAPPDATA 'ShadowlessPlayAutomation'
$keystore = 'G:\Meine Ablage\Keystore f' + [char]0x00fc + 'r Google publishing\ShadowlessStudios.keystore'
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User

function Set-PrivateConfigAccess([string]$Path) {
    $item = Get-Item -LiteralPath $Path
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'CONFIG_REPARSE' }
    $security = New-Object Security.AccessControl.FileSecurity
    $security.SetAccessRuleProtection($true, $false)
    $rule = New-Object Security.AccessControl.FileSystemAccessRule($sid, 'FullControl', 'Allow')
    $security.AddAccessRule($rule)
    [IO.File]::SetAccessControl($Path, $security)
}

$lastWrite = [DateTime]::MinValue
do {
    if (!(Test-Path -LiteralPath $config)) { break }
    $stamp = (Get-Item -LiteralPath $config).LastWriteTimeUtc
    if ($stamp -ne $lastWrite) {
        Start-Sleep -Seconds 3
        if (!(Test-Path -LiteralPath $config)) { break }
        if ((Get-Item -LiteralPath $config).LastWriteTimeUtc -ne $stamp) { continue }
        $lastWrite = $stamp
        $tempVault = $null
        $store = $null; $key = $null; $lines = $null; $values = $null
        try {
            Set-PrivateConfigAccess $config
            $lines = [IO.File]::ReadAllLines($config)
            $values = @{}
            foreach ($line in $lines) {
                if ($line -match '^(KEYSTORE_PASSWORD|KEY_ALIAS|KEY_PASSWORD)=(.*)$') {
                    if ($values.ContainsKey($Matches[1])) { throw 'CONFIG_DUPLICATE' }
                    $values[$Matches[1]] = $Matches[2]
                }
            }
            if (!$values.KEYSTORE_PASSWORD -or !$values.KEY_PASSWORD -or !$values.KEY_ALIAS) {
                Set-Content -LiteralPath $status -Value 'WAITING'
                continue
            }
            if ($values.KEY_ALIAS -ne 'parola') { throw 'CONFIG_ALIAS' }
            if (!(Test-Path -LiteralPath $keystore)) { throw 'KEYSTORE_MISSING' }
            $store = ConvertTo-SecureString $values.KEYSTORE_PASSWORD -AsPlainText -Force
            $key = ConvertTo-SecureString $values.KEY_PASSWORD -AsPlainText -Force
            [IO.Directory]::CreateDirectory($vaultDir) | Out-Null
            $tempVault = Join-Path $vaultDir ('parola-emergency-' + [guid]::NewGuid().ToString('N') + '.json')
            $record = @{
                format = 1
                alias = 'parola'
                keyStore = $keystore
                certificateSha1 = '541D17691DE2793AB4370B829B014B9A73AF8506'
                storePasswordDPAPI = (ConvertFrom-SecureString $store)
                keyPasswordDPAPI = (ConvertFrom-SecureString $key)
            } | ConvertTo-Json
            [IO.File]::WriteAllText($tempVault, $record, (New-Object Text.UTF8Encoding($false)))
            & (Join-Path $PSScriptRoot 'sign-emergency-play-bundle.ps1') -SigningVault $tempVault *> $null
            $canonical = Join-Path $vaultDir 'parola-signing.dpapi.json'
            if (!(Test-Path -LiteralPath $canonical)) { [IO.File]::Move($tempVault, $canonical); $tempVault = $null }
            # Never remove an edited configuration while signing.
            if ((Test-Path -LiteralPath $config) -and (Get-Item -LiteralPath $config).LastWriteTimeUtc -eq $stamp) {
                Remove-Item -LiteralPath $config -Force
                Set-Content -LiteralPath $status -Value 'SIGNED'
            } else {
                Set-Content -LiteralPath $status -Value 'SIGNED_CONFIG_CHANGED'
            }
            break
        } catch {
            Set-Content -LiteralPath $status -Value 'FAILED_CHECK_LOCAL_CONFIG'
        } finally {
            if ($tempVault -and (Test-Path -LiteralPath $tempVault)) { Remove-Item -LiteralPath $tempVault -Force }
            if ($store) { $store.Dispose() }
            if ($key) { $key.Dispose() }
            $record = $null; $values = $null; $lines = $null; $line = $null; $Matches = $null
        }
    }
    if ($Wait) { Start-Sleep -Seconds 2 }
} while ($Wait)
