# Local-only signing. Save signing.local.env to start; no password dialogs or uploads.
& (Join-Path $PSScriptRoot 'sign-emergency-local.ps1') -Wait
