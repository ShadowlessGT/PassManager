$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$status = Join-Path $env:LOCALAPPDATA 'ParolaEmergencySigning-status.txt'
try {
    Set-Content -LiteralPath $status -Value 'WAITING'
    $vault = Join-Path $env:LOCALAPPDATA 'ShadowlessPlayAutomation\parola-signing.dpapi.json'
    if (-not (Test-Path -LiteralPath $vault)) {
        & (Join-Path $PSScriptRoot 'initialize-emergency-signing.ps1') -GraphicalPrompt
    }
    & (Join-Path $PSScriptRoot 'sign-emergency-play-bundle.ps1')
    Set-Content -LiteralPath $status -Value 'SIGNED'
    [Windows.Forms.MessageBox]::Show('Upload-Bundle lokal signiert und geprüft. Es wurde nichts veröffentlicht.', 'Parola') | Out-Null
} catch {
    $reason = 'SIGN_UNEXPECTED'
    if ($_.Exception.Message -eq 'SIGN_STORE_PASSWORD') { $reason = 'SIGN_STORE_PASSWORD' }
    if ($_.Exception.Message -eq 'SIGN_STORE_ACCESS') { $reason = 'SIGN_STORE_ACCESS' }
    if ($_.Exception.Message -eq 'SIGN_CERT_MISMATCH') { $reason = 'SIGN_CERT_MISMATCH' }
    if ($_.Exception.Message -eq 'Upload signing failed.') { $reason = 'SIGN_KEY_ACCESS' }
    if ($_.Exception.Message -eq 'Unexpected signed bundle certificate.') { $reason = 'SIGN_BUNDLE_CERT' }
    if ($_.Exception.Message -eq 'Passwörter fehlen.') { $reason = 'SIGN_EMPTY_FIELDS' }
    if ($_.Exception.Message -eq 'Signierung abgebrochen.') { $reason = 'SIGN_CANCELLED' }
    $location = [IO.Path]::GetFileName($_.InvocationInfo.ScriptName)
    $line = $_.InvocationInfo.ScriptLineNumber
    $type = $_.Exception.GetType().Name
    $diagnostic = "$reason | $location | Zeile $line | $type"
    Set-Content -LiteralPath $status -Value ("FAILED:" + $diagnostic)
    $message = switch ($reason) {
        'SIGN_STORE_PASSWORD' { 'Der Java-Keystore hat die Integritätsprüfung mit diesem Passwort abgelehnt. Benötigt wird das Passwort der Datei ShadowlessStudios.keystore.' }
        'SIGN_STORE_ACCESS' { 'keytool konnte den Keystore nicht öffnen. Bitte Laufwerk und Dateizugriff prüfen.' }
        'SIGN_CERT_MISMATCH' { 'Das Zertifikat im Keystore entspricht nicht der erwarteten Upload-Identität.' }
        'SIGN_KEY_ACCESS' { 'Der Keystore wurde geöffnet, aber die Signierung mit dem privaten Alias-Schlüssel ist fehlgeschlagen.' }
        'SIGN_BUNDLE_CERT' { 'Das signierte Bundle hat ein unerwartetes Zertifikat.' }
        'SIGN_EMPTY_FIELDS' { 'Mindestens ein Passwortfeld war leer.' }
        'SIGN_CANCELLED' { 'Die Eingabe wurde abgebrochen.' }
        default { 'Lokaler Konfigurations- oder Skriptfehler. Die Signierung wurde abgebrochen.' }
    }
    [Windows.Forms.MessageBox]::Show(($message + [Environment]::NewLine + $diagnostic), 'Parola') | Out-Null
}
