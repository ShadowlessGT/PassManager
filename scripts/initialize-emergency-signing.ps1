param(
    [string]$KeyStore = 'G:\Meine Ablage\Keystore für Google publishing\ShadowlessStudios.keystore',
    [string]$SigningVault = (Join-Path $env:LOCALAPPDATA 'ShadowlessPlayAutomation\parola-signing.dpapi.json'),
    [switch]$GraphicalPrompt
)
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Security\Microsoft.PowerShell.Security.psd1') -ErrorAction Stop
Import-Module (Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Utility\Microsoft.PowerShell.Utility.psd1') -ErrorAction Stop
if (-not (Test-Path -LiteralPath $KeyStore)) { throw 'Keystore missing.' }
if (Test-Path -LiteralPath $SigningVault) { throw 'Signing configuration already exists. It was left unchanged.' }
$keytool = 'C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe'
if (-not (Test-Path -LiteralPath $keytool)) { throw 'Android Studio keytool missing.' }
if ($GraphicalPrompt) {
    function ConvertTo-ParolaSecureInput([string]$Text) {
        $secure = New-Object System.Security.SecureString
        foreach ($character in $Text.ToCharArray()) { $secure.AppendChar($character) }
        $secure.MakeReadOnly()
        return $secure
    }
    Add-Type -AssemblyName System.Windows.Forms
    Add-Type -AssemblyName System.Drawing
    $form = New-Object Windows.Forms.Form
    $form.Text = 'Parola – lokale Upload-Signierung'
    $form.ClientSize = New-Object Drawing.Size(420, 175)
    $form.StartPosition = 'CenterScreen'
    $form.FormBorderStyle = 'FixedDialog'
    $form.MaximizeBox = $false
    $form.MinimizeBox = $false
    $storeLabel = New-Object Windows.Forms.Label
    $storeLabel.Text = 'Keystore-Passwort'
    $storeLabel.Location = New-Object Drawing.Point(15, 15)
    $storeLabel.AutoSize = $true
    $storeBox = New-Object Windows.Forms.TextBox
    $storeBox.UseSystemPasswordChar = $true
    $storeBox.Location = New-Object Drawing.Point(15, 35)
    $storeBox.Width = 390
    $keyLabel = New-Object Windows.Forms.Label
    $keyLabel.Text = 'Passwort des Alias parola'
    $keyLabel.Location = New-Object Drawing.Point(15, 65)
    $keyLabel.AutoSize = $true
    $keyBox = New-Object Windows.Forms.TextBox
    $keyBox.UseSystemPasswordChar = $true
    $keyBox.Location = New-Object Drawing.Point(15, 85)
    $keyBox.Width = 390
    $ok = New-Object Windows.Forms.Button
    $ok.Text = 'Lokal signieren'
    $ok.Location = New-Object Drawing.Point(240, 120)
    $ok.Width = 165
    $ok.DialogResult = [Windows.Forms.DialogResult]::OK
    $form.AcceptButton = $ok
    $form.Controls.AddRange(@($storeLabel, $storeBox, $keyLabel, $keyBox, $ok))
    try {
        if ($form.ShowDialog() -ne [Windows.Forms.DialogResult]::OK) { throw 'Signierung abgebrochen.' }
        if (-not $storeBox.Text -or -not $keyBox.Text) { throw 'Passwörter fehlen.' }
        $store = ConvertTo-ParolaSecureInput $storeBox.Text
        $key = ConvertTo-ParolaSecureInput $keyBox.Text
    } finally {
        $storeBox.Clear()
        $keyBox.Clear()
        $form.Dispose()
    }
} else {
    $store = Read-Host 'Keystore-Passwort lokal eingeben' -AsSecureString
    $key = Read-Host 'Passwort des Alias parola lokal eingeben' -AsSecureString
}
$pointer = [IntPtr]::Zero
try {
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($store)
    $env:PAROLA_VERIFY_STORE = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    # Windows PowerShell 5 treats keytool's informational stderr warnings as errors
    # with ErrorActionPreference=Stop. Check the native exit code explicitly.
    $previousPreference = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        $certificate = @(& $keytool -list -v -keystore $KeyStore -alias parola -storepass:env PAROLA_VERIFY_STORE 2>&1) -join "`n"
        $keytoolExit = $LASTEXITCODE
    } finally { $ErrorActionPreference = $previousPreference }
    if ($keytoolExit -ne 0) {
        if ($certificate -match '(?i)password was incorrect|password was wrong|Passwort war falsch|tampered with|UnrecoverableKeyException') {
            throw 'SIGN_STORE_PASSWORD'
        }
        throw 'SIGN_STORE_ACCESS'
    }
    if ($certificate -notmatch 'A8:A4:69:04:0A:76:7D:A4:F3:0A:F2:AF:7C:FB:01:36:BE:8E:AF:28:33:13:3D:8B:04:47:10:0C:1F:CD:3E:43') {
        throw 'SIGN_CERT_MISMATCH'
    }
    $record = @{
        format = 1
        alias = 'parola'
        keyStore = (Resolve-Path -LiteralPath $KeyStore).Path
        certificateSha1 = '541D17691DE2793AB4370B829B014B9A73AF8506'
        storePasswordDPAPI = (ConvertFrom-SecureString $store)
        keyPasswordDPAPI = (ConvertFrom-SecureString $key)
    } | ConvertTo-Json
    $directory = Split-Path -Parent $SigningVault
    [IO.Directory]::CreateDirectory($directory) | Out-Null
    $stream = [IO.File]::Open($SigningVault, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
    try {
        $bytes = [Text.Encoding]::UTF8.GetBytes($record)
        $stream.Write($bytes, 0, $bytes.Length)
    } finally { $stream.Dispose() }
    Write-Output 'DPAPI-Konfiguration für den aktuellen Windows-Benutzer erstellt. Alias-Passwort wird beim Signieren geprüft.'
} finally {
    Remove-Item Env:PAROLA_VERIFY_STORE -ErrorAction SilentlyContinue
    if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
    $store.Dispose()
    $key.Dispose()
}
