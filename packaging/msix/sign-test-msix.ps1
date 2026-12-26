[CmdletBinding()]
param([Parameter(Mandatory)][string]$PackagePath)

$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_ACTIONS -ne 'true') {
    throw 'Use this test-signing script on a disposable GitHub-hosted Windows runner.'
}

$package = Get-Item -LiteralPath $PackagePath
if ($package.Name -notlike 'AFilmBy.LocalTest-*.msix') {
    throw 'The test-signing script accepts only packages created with the local test identity.'
}
$sdkBin = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
$signTool = Get-ChildItem -LiteralPath $sdkBin -Directory |
    Where-Object { $_.Name -match '^\d+\.\d+\.\d+\.\d+$' } |
    Sort-Object { [version]$_.Name } -Descending |
    ForEach-Object { Join-Path $_.FullName 'x64\signtool.exe' } |
    Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } |
    Select-Object -First 1
if (-not $signTool) { throw 'The Windows SDK SignTool was not found.' }

$directory = New-Item -ItemType Directory -Path (Join-Path $env:RUNNER_TEMP 'afilmby-msix-test') -Force
$signedPackage = Join-Path $directory.FullName 'AFilmBy.LocalTest-signed.msix'
Copy-Item -LiteralPath $package.FullName -Destination $signedPackage
$certificate = New-SelfSignedCertificate -Type CodeSigningCert -Subject 'CN=A Film By Local Test' `
    -CertStoreLocation 'Cert:\CurrentUser\My' -KeyExportPolicy NonExportable -NotAfter (Get-Date).AddDays(7)
$certificatePath = Join-Path $directory.FullName 'AFilmBy.LocalTest.cer'
Export-Certificate -Cert $certificate -FilePath $certificatePath | Out-Null
Import-Certificate -FilePath $certificatePath -CertStoreLocation 'Cert:\LocalMachine\TrustedPeople' | Out-Null
& $signTool sign /sha1 $certificate.Thumbprint /fd SHA256 $signedPackage
if ($LASTEXITCODE -ne 0) { throw 'Signing the test MSIX failed.' }
& $signTool verify /pa $signedPackage
if ($LASTEXITCODE -ne 0) { throw 'The test MSIX signature did not validate.' }
