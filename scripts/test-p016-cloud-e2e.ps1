$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$env:JAVA_HOME='C:\Program Files\Android\Android Studio\jbr'
if(!(Test-Path (Join-Path $env:JAVA_HOME 'bin\java.exe'))){throw 'Android Studio JDK fehlt'}
$env:PATH=(Join-Path $env:JAVA_HOME 'bin')+';'+$env:PATH
Set-Location $root
& firebase.cmd emulators:exec --project demo-parola-p016-e2e --config firebase.p016-emulator.json --only auth,firestore 'node scripts/test-p016-cloud-e2e.mjs'
if($LASTEXITCODE -ne 0){throw ('P0.16 E2E failed: '+$LASTEXITCODE)}
