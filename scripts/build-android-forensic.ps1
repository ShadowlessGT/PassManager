param([switch]$UnitTests)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (-not $env:JAVA_HOME) {
    $jbr = 'C:\Program Files\Android\Android Studio\jbr'
    if (-not (Test-Path (Join-Path $jbr 'bin\java.exe'))) { throw 'Set JAVA_HOME to JDK 21.' }
    $env:JAVA_HOME = $jbr
}
if (-not $env:ANDROID_HOME) {
    $sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
    if (-not (Test-Path $sdk)) { throw 'Set ANDROID_HOME to the Android SDK.' }
    $env:ANDROID_HOME = $sdk
}
Push-Location (Join-Path $root 'android')
try {
    $tasks = @(':app:assembleDebug')
    if ($UnitTests) { $tasks += ':app:testDebugUnitTest' }
    & .\gradlew.bat @tasks --console=plain
    if ($LASTEXITCODE -ne 0) { throw "Gradle failed with exit code $LASTEXITCODE" }
} finally { Pop-Location }
