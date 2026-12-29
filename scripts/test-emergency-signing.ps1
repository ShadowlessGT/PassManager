# Isolated integration test using a synthetic keystore and a copy of the AAB.
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Security\Microsoft.PowerShell.Security.psd1')
Import-Module (Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Utility\Microsoft.PowerShell.Utility.psd1')
$root = Split-Path -Parent $PSScriptRoot
$java = 'C:\Program Files\Android\Android Studio\jbr'
$keytool = Join-Path $java 'bin\keytool.exe'
$bundle = Join-Path $root 'android\app\build\outputs\bundle\emergency\app-emergency.aab'
if (!(Test-Path $keytool) -or !(Test-Path $bundle)) { throw 'Test prerequisites missing.' }
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$dir = Join-Path $tempRoot ('parola-sign-test-' + [guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($dir) | Out-Null
$oldJava = $env:JAVA_HOME
$env:JAVA_HOME = $java
$env:PAROLA_SYNTHETIC_TEST_PASSWORD = 'synthetic-test-password'
try {
    $ErrorActionPreference = 'Continue'
    & $keytool -genkeypair -alias parola -keyalg RSA -keysize 2048 -validity 1 -dname 'CN=Parola Synthetic Test' -storetype JKS -keystore "$dir\test.jks" -storepass:env PAROLA_SYNTHETIC_TEST_PASSWORD -keypass:env PAROLA_SYNTHETIC_TEST_PASSWORD 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Synthetic keystore generation failed.' }
    $cert = @(& $keytool -list -v -keystore "$dir\test.jks" -alias parola -storepass:env PAROLA_SYNTHETIC_TEST_PASSWORD 2>&1) -join "`n"
    $ErrorActionPreference = 'Stop'
    $sha1 = [regex]::Match($cert, 'SHA1:\s*([0-9A-F:]+)').Groups[1].Value.Replace(':','')
    $sha256 = [regex]::Match($cert, 'SHA256:\s*([0-9A-F:]+)').Groups[1].Value.Replace(':','')
    if ($sha1.Length -ne 40 -or $sha256.Length -ne 64) { throw 'Synthetic certificate unavailable.' }
    [IO.Directory]::CreateDirectory("$dir\scripts") | Out-Null
    [IO.Directory]::CreateDirectory("$dir\android\app\build\outputs\bundle\emergency") | Out-Null
    Copy-Item -LiteralPath $bundle -Destination "$dir\android\app\build\outputs\bundle\emergency\app-emergency.aab"
    $utf8 = New-Object Text.UTF8Encoding($true)
    $local = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'sign-emergency-local.ps1'))
    $local = [regex]::Replace($local, '(?m)^\$keystore = .+$', '$keystore = Join-Path $root ''test.jks''')
    $local = [regex]::Replace($local, '(?m)^\$status = .+$', '$status = Join-Path $root ''status.txt''')
    $local = [regex]::Replace($local, '(?m)^\$vaultDir = .+$', '$vaultDir = Join-Path $root ''vaults''')
    $local = $local.Replace('541D17691DE2793AB4370B829B014B9A73AF8506', $sha1)
    [IO.File]::WriteAllText("$dir\scripts\sign-emergency-local.ps1", $local, $utf8)
    $sign = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'sign-emergency-play-bundle.ps1'))
    $sign = $sign.Replace('541D17691DE2793AB4370B829B014B9A73AF8506', $sha1).Replace('A8A469040A767DA4F30AF2AF7CFB0136BE8EAF2833133D8B0447100C1FCD3E43', $sha256)
    [IO.File]::WriteAllText("$dir\scripts\sign-emergency-play-bundle.ps1", $sign, $utf8)
    [IO.File]::WriteAllText("$dir\signing.local.env", "KEYSTORE_PASSWORD=synthetic-test-password`r`nKEY_ALIAS=parola`r`nKEY_PASSWORD=synthetic-test-password`r`n")
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$dir\scripts\sign-emergency-local.ps1"
    $status = [IO.File]::ReadAllText("$dir\status.txt").Trim()
    if ($status -ne 'SIGNED' -or (Test-Path "$dir\signing.local.env") -or !(Test-Path "$dir\vaults\parola-signing.dpapi.json")) {
        throw ('Synthetic signing failed: ' + $status)
    }
    Write-Output 'PASS: local config, private ACL, DPAPI, AAB signing, certificate verification and plaintext removal.'
} finally {
    Remove-Item Env:PAROLA_SYNTHETIC_TEST_PASSWORD -ErrorAction SilentlyContinue
    $env:JAVA_HOME = $oldJava
    $full = [IO.Path]::GetFullPath($dir)
    if ($full.StartsWith($tempRoot, [StringComparison]::OrdinalIgnoreCase) -and (Split-Path -Leaf $full) -match '^parola-sign-test-[0-9a-f]{32}$') {
        [IO.Directory]::Delete($full, $true)
    }
}
