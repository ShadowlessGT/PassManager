# Isolated Windows PowerShell 5.1 signing integration test. Uses synthetic credentials only.
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Security\Microsoft.PowerShell.Security.psd1')
Import-Module (Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Utility\Microsoft.PowerShell.Utility.psd1')
$root = Split-Path -Parent $PSScriptRoot
$files = @('initialize-emergency-signing.ps1', 'sign-emergency-play-bundle.ps1', 'prepare-emergency-signing.ps1')
foreach ($file in $files) {
    $tokens = $null; $parseErrors = $null
    $ast = [System.Management.Automation.Language.Parser]::ParseFile((Join-Path $PSScriptRoot $file), [ref]$tokens, [ref]$parseErrors)
    if ($parseErrors.Count) { throw ('PowerShell parse error in ' + $file) }
    $functions = @($ast.FindAll({ param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $true) | ForEach-Object Name)
    $commands = @($ast.FindAll({ param($node) $node -is [System.Management.Automation.Language.CommandAst] }, $true) | ForEach-Object { $_.GetCommandName() } | Where-Object { $_ } | Sort-Object -Unique)
    foreach ($command in $commands) {
        if ($command -notin $functions -and !(Get-Command -Name $command -ErrorAction SilentlyContinue)) {
            throw ('Unresolved command in ' + $file + ': ' + $command)
        }
    }
}
$java = 'C:\Program Files\Android\Android Studio\jbr'
$keytool = Join-Path $java 'bin\keytool.exe'
$sourceBundle = Join-Path $root 'android\app\build\outputs\bundle\emergency\app-emergency.aab'
if (!(Test-Path -LiteralPath $keytool) -or !(Test-Path -LiteralPath $sourceBundle)) {
    throw 'Test prerequisites missing.'
}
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
    Copy-Item -LiteralPath $sourceBundle -Destination "$dir\android\app\build\outputs\bundle\emergency\app-emergency.aab"
    $utf8 = New-Object Text.UTF8Encoding($true)
    $init = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'initialize-emergency-signing.ps1'))
    $init = $init.Replace('A8:A4:69:04:0A:76:7D:A4:F3:0A:F2:AF:7C:FB:01:36:BE:8E:AF:28:33:13:3D:8B:04:47:10:0C:1F:CD:3E:43', ([regex]::Replace($sha256, '(.{2})(?=.)', '$1:')))
    $init = $init.Replace('541D17691DE2793AB4370B829B014B9A73AF8506', $sha1)
    # Feed synthetic text into the same graphical conversion path without a dialog.
    $init = $init.Replace('if ($form.ShowDialog() -ne [Windows.Forms.DialogResult]::OK)', '$storeBox.Text = $env:PAROLA_SYNTHETIC_TEST_PASSWORD; $keyBox.Text = $env:PAROLA_SYNTHETIC_TEST_PASSWORD; if ($false)')
    [IO.File]::WriteAllText("$dir\scripts\initialize-emergency-signing.ps1", $init, $utf8)
    $sign = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'sign-emergency-play-bundle.ps1'))
    $sign = $sign.Replace('541D17691DE2793AB4370B829B014B9A73AF8506', $sha1)
    $sign = $sign.Replace('A8A469040A767DA4F30AF2AF7CFB0136BE8EAF2833133D8B0447100C1FCD3E43', $sha256)
    [IO.File]::WriteAllText("$dir\scripts\sign-emergency-play-bundle.ps1", $sign, $utf8)
    $wrapper = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'prepare-emergency-signing.ps1'))
    $wrapper = [regex]::Replace($wrapper, '(?m)^\$status = .+$', '$status = Join-Path $PSScriptRoot ''status.txt''')
    $wrapper = [regex]::Replace($wrapper, '(?m)^    \$vault = .+$', '    $vault = Join-Path $PSScriptRoot ''vault.json''')
    $wrapper = $wrapper.Replace('-GraphicalPrompt', '-KeyStore (Join-Path (Split-Path -Parent $PSScriptRoot) ''test.jks'') -SigningVault $vault -GraphicalPrompt')
    $wrapper = $wrapper.Replace("'sign-emergency-play-bundle.ps1')", "'sign-emergency-play-bundle.ps1')" + ' -SigningVault $vault')
    $wrapper = [regex]::Replace($wrapper, '(?m)^    \[Windows.Forms.MessageBox\]::Show\(.+$', '    # Dialog omitted in synthetic test.')
    [IO.File]::WriteAllText("$dir\scripts\prepare-emergency-signing.ps1", $wrapper, $utf8)
    & powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "$dir\scripts\prepare-emergency-signing.ps1" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Synthetic PowerShell process failed.' }
    $status = Get-Content -LiteralPath "$dir\scripts\status.txt" -Raw
    if ($status.Trim() -ne 'SIGNED') { throw ('Synthetic signing failed: ' + $status.Trim()) }
    $signed = @(Get-ChildItem "$dir\android\app\build\outputs\bundle\emergency" -Filter 'parola-emergency-upload-*.aab')
    if ($signed.Count -ne 1 -or !(Test-Path "$dir\scripts\vault.json")) { throw 'Synthetic outputs missing.' }
    Write-Output 'PASS: graphical conversion, DPAPI, AAB signing and certificate verification under Windows PowerShell.'
} finally {
    Remove-Item Env:PAROLA_SYNTHETIC_TEST_PASSWORD -ErrorAction SilentlyContinue
    $env:JAVA_HOME = $oldJava
    # The unique test directory contains only synthetic material and the test bundle copy.
    $full = [IO.Path]::GetFullPath($dir)
    if ($full.StartsWith($tempRoot, [StringComparison]::OrdinalIgnoreCase) -and
        (Split-Path -Leaf $full) -match '^parola-sign-test-[0-9a-f]{32}$') {
        [IO.Directory]::Delete($full, $true)
    }
}
