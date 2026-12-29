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
    Set-Content -LiteralPath $status -Value 'FAILED'
    [Windows.Forms.MessageBox]::Show('Signierung abgebrochen oder fehlgeschlagen. Bitte Keystore-Zugang und Zertifikat prüfen.', 'Parola') | Out-Null
}
