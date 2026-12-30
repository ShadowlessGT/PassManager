$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$out=Join-Path $root 'android\app\build\p017-upgrade-fixtures'
New-Item -ItemType Directory -Force -Path $out | Out-Null
Push-Location (Join-Path $root 'android')
try {
  foreach($version in @(37,39,40,41)) {
    $options=@(':app:assembleDebug','-Pp017Lab')
    if($version -eq 41){$options+='-Pp017Candidate'} else {$options+="-Pp016UpgradeTestVersion=$version"}
    & .\gradlew.bat @options
    if($LASTEXITCODE -ne 0){throw "Synthetic build failed: $version"}
    Copy-Item -LiteralPath 'app\build\outputs\apk\debug\app-debug.apk' -Destination (Join-Path $out "synthetic-v$version.apk")
  }
} finally {Pop-Location}
