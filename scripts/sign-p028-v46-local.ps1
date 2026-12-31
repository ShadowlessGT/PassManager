param([string]$SigningVault=(Join-Path $env:LOCALAPPDATA 'ShadowlessPlayAutomation\parola-signing.dpapi.json'))
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
Push-Location $root
$b1=[IntPtr]::Zero;$b2=[IntPtr]::Zero;$temp=$null
try {
  $source=Join-Path $root 'android\app\build\outputs\bundle\release\app-release.aab'
  $dest=Join-Path $root 'tools\play-release\out\Parola-v0.7.28-vc46-P028-SIGNED.aab'
  if(Test-Path -LiteralPath $dest){throw 'V46 signed output already exists. No file overwritten.'}
  & python scripts/verify-p028-candidate.py $source | Out-Null
  if($LASTEXITCODE -ne 0){throw 'Candidate verification failed.'}
  if(!(Test-Path -LiteralPath $SigningVault)){throw 'DPAPI signing configuration unavailable.'}
  $data=Get-Content -LiteralPath $SigningVault -Raw -Encoding UTF8 | ConvertFrom-Json
  if($data.format -ne 1 -or $data.alias -ne 'parola' -or $data.certificateSha1 -ne '541D17691DE2793AB4370B829B014B9A73AF8506' -or
     !(Test-Path -LiteralPath $data.keyStore)){throw 'Unexpected signing identity.'}
  if(!$env:JAVA_HOME){$env:JAVA_HOME='C:\Program Files\Android\Android Studio\jbr'}
  $jarsigner=Join-Path $env:JAVA_HOME 'bin\jarsigner.exe';$keytool=Join-Path $env:JAVA_HOME 'bin\keytool.exe'
  $temp=Join-Path (Split-Path -Parent $source) ('p028-signed-'+[guid]::NewGuid().ToString('N')+'.aab')
  $store=ConvertTo-SecureString $data.storePasswordDPAPI;$key=ConvertTo-SecureString $data.keyPasswordDPAPI
  $b1=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($store);$b2=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($key)
  $env:PAROLA_EMERGENCY_STORE=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($b1)
  $env:PAROLA_EMERGENCY_KEY=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($b2)
  & $jarsigner -keystore $data.keyStore -storepass:env PAROLA_EMERGENCY_STORE -keypass:env PAROLA_EMERGENCY_KEY `
    -digestalg SHA-256 -sigalg SHA256withRSA -signedjar $temp $source parola | Out-Null
  if($LASTEXITCODE -ne 0){throw 'Signing failed.'}
  & $jarsigner -verify $temp | Out-Null
  if($LASTEXITCODE -ne 0){throw 'Signature verification failed.'}
  # Windows PowerShell treats native stderr warnings as terminating errors.
  # Capture both streams explicitly; keytool may warn about a self-signed cert.
  $psi=New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName=$keytool
  $psi.Arguments='-J-Duser.language=en -printcert -jarfile "'+$temp+'"'
  $psi.UseShellExecute=$false
  $psi.RedirectStandardOutput=$true
  $psi.RedirectStandardError=$true
  $psi.CreateNoWindow=$true
  $proc=[System.Diagnostics.Process]::Start($psi)
  $stdout=$proc.StandardOutput.ReadToEndAsync()
  $stderr=$proc.StandardError.ReadToEndAsync()
  $proc.WaitForExit()
  $cert=$stdout.Result+"`n"+$stderr.Result
  $code=$proc.ExitCode
  $proc.Dispose()
  if($code -ne 0){throw 'Certificate inspection failed.'}
  $match=[regex]::Match($cert,'(?i)\bSHA256:\s*([0-9a-f:]+)')
  if(!$match.Success -or $match.Groups[1].Value.Replace(':','').ToUpperInvariant() -ne
    'A8A469040A767DA4F30AF2AF7CFB0136BE8EAF2833133D8B0447100C1FCD3E43'){throw 'Unexpected upload certificate.'}
  & python scripts/verify-p028-candidate.py $temp --require-signature | Out-Null
  if($LASTEXITCODE -ne 0){throw 'Signed candidate verification failed.'}
  Move-Item -LiteralPath $temp -Destination $dest
  Write-Output ('SIGNED_AAB='+$dest)
  Write-Output ('SHA256='+(Get-FileHash -LiteralPath $dest -Algorithm SHA256).Hash)
  Write-Output 'Upload certificate verified. No upload or installation performed.'
} finally {
  if($temp -and (Test-Path -LiteralPath $temp)){Remove-Item -LiteralPath $temp}
  Remove-Item Env:PAROLA_EMERGENCY_STORE,Env:PAROLA_EMERGENCY_KEY -ErrorAction SilentlyContinue
  if($b1 -ne [IntPtr]::Zero){[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b1)}
  if($b2 -ne [IntPtr]::Zero){[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b2)}
  Pop-Location
}

