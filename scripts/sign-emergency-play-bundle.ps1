param(
    [string]$SigningVault = (Join-Path $env:LOCALAPPDATA 'ShadowlessPlayAutomation\parola-signing.dpapi.json')
)
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Security\Microsoft.PowerShell.Security.psd1') -ErrorAction Stop
Import-Module (Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Utility\Microsoft.PowerShell.Utility.psd1') -ErrorAction Stop
$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root 'android\app\build\outputs\bundle\emergency\app-emergency.aab'
if (-not (Test-Path -LiteralPath $source)) { throw 'Build :app:bundleEmergency first.' }
if (-not (Test-Path -LiteralPath $SigningVault)) {
    throw 'Existing DPAPI upload-signing configuration is unavailable. No keys were changed.'
}
if (-not $env:JAVA_HOME) { $env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr' }
$jarsigner = Join-Path $env:JAVA_HOME 'bin\jarsigner.exe'
$keytool = Join-Path $env:JAVA_HOME 'bin\keytool.exe'
$data = Get-Content -LiteralPath $SigningVault -Raw -Encoding UTF8 | ConvertFrom-Json
if ($data.format -ne 1 -or $data.alias -ne 'parola' -or
    $data.certificateSha1 -ne '541D17691DE2793AB4370B829B014B9A73AF8506' -or
    -not (Test-Path -LiteralPath $data.keyStore)) { throw 'Unexpected upload identity.' }
$dest = Join-Path (Split-Path -Parent $source) ('parola-emergency-upload-' + [guid]::NewGuid().ToString('N') + '.aab')
$b1 = [IntPtr]::Zero; $b2 = [IntPtr]::Zero
$previousPreference = $ErrorActionPreference
try {
    $store = ConvertTo-SecureString $data.storePasswordDPAPI
    $key = ConvertTo-SecureString $data.keyPasswordDPAPI
    $b1 = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($store)
    $b2 = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($key)
    $env:PAROLA_EMERGENCY_STORE = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b1)
    $env:PAROLA_EMERGENCY_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b2)
    # Native tools may write informational warnings to stderr in Windows PowerShell.
    # Their exit codes and the resulting certificate are checked below.
    $ErrorActionPreference = 'Continue'
    & $jarsigner -keystore $data.keyStore -storepass:env PAROLA_EMERGENCY_STORE -keypass:env PAROLA_EMERGENCY_KEY -digestalg SHA-256 -sigalg SHA256withRSA -signedjar $dest $source parola | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Upload signing failed.' }
    & $jarsigner -verify $dest | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Signature verification failed.' }
    $cert = @(& $keytool -printcert -jarfile $dest 2>&1) -join "`n"
    $match = [regex]::Match($cert, '(?i)\bSHA256:\s*([0-9a-f:]+)')
    if (-not $match.Success -or $match.Groups[1].Value.Replace(':','').ToUpperInvariant() -ne
        'A8A469040A767DA4F30AF2AF7CFB0136BE8EAF2833133D8B0447100C1FCD3E43') {
        throw 'Unexpected signed bundle certificate.'
    }
    Write-Output "UPLOAD_SIGNED_AAB=$dest"
    Write-Output ('SHA256=' + (Get-FileHash -LiteralPath $dest -Algorithm SHA256).Hash)
    Write-Output 'This upload signature cannot directly update the Play-installed APK.'
} finally {
    $ErrorActionPreference = $previousPreference
    Remove-Item Env:PAROLA_EMERGENCY_STORE,Env:PAROLA_EMERGENCY_KEY -ErrorAction SilentlyContinue
    if ($b1 -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b1) }
    if ($b2 -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b2) }
}
