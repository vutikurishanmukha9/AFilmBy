[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [string]$ExecutablePath,

    [switch]$LocalTestIdentity,

    [ValidatePattern('^[1-9][0-9]{0,4}\.(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.0$')]
    [string]$PackageVersion,

    [string]$MakeAppxPath
)

$ErrorActionPreference = 'Stop'
$repository = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$executable = Get-Item -LiteralPath $ExecutablePath
if ($executable.Name -cne 'a-filmby.exe' -or $executable.PSIsContainer -or $executable.Length -le 0) {
    throw 'Provide the Windows x64 release executable a-filmby.exe built from this checkout.'
}

if (-not $MakeAppxPath) {
    $makeAppxOnPath = Get-Command -Name 'MakeAppx.exe' -CommandType Application -ErrorAction SilentlyContinue
    if ($makeAppxOnPath) {
        $MakeAppxPath = $makeAppxOnPath.Source
    } else {
        $sdkBin = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
        if (Test-Path -LiteralPath $sdkBin -PathType Container) {
            $MakeAppxPath = Get-ChildItem -LiteralPath $sdkBin -Directory |
                Where-Object { $_.Name -match '^\d+\.\d+\.\d+\.\d+$' } |
                Sort-Object { [version]$_.Name } -Descending |
                ForEach-Object { Join-Path $_.FullName 'x64\MakeAppx.exe' } |
                Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } |
                Select-Object -First 1
        }
    }
}
if (-not $MakeAppxPath -or -not (Test-Path -LiteralPath $MakeAppxPath -PathType Leaf)) {
    throw 'MakeAppx.exe was not found. Install the Windows SDK or pass -MakeAppxPath.'
}
$MakeAppxPath = (Resolve-Path -LiteralPath $MakeAppxPath).Path

[xml]$manifest = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'AppxManifest.xml')
$package = $manifest.DocumentElement
if ($LocalTestIdentity) {
    $package.Identity.SetAttribute('Name', 'AFilmBy.LocalTest')
    $package.Identity.SetAttribute('Publisher', 'CN=A Film By Local Test')
    $package.Properties.PublisherDisplayName = 'A Film By Local Test'
    $package.Properties.DisplayName = 'A FILM BY (local test)'
    $package.Applications.Application.VisualElements.SetAttribute('DisplayName', $package.Properties.DisplayName)
}
if ($PackageVersion) {
    if ([int[]]($PackageVersion.Split('.')) -gt 65535) {
        throw 'MSIX version components must fit in 16 bits.'
    }
    $package.Identity.SetAttribute('Version', $PackageVersion)
}

$packageFiles = [ordered]@{
    'a-filmby.exe' = $executable.FullName
    'Assets\Square44x44Logo.png' = Join-Path $PSScriptRoot 'Assets/Square44x44Logo.png'
    'Assets\Square150x150Logo.png' = Join-Path $PSScriptRoot 'Assets/Square150x150Logo.png'
    'Assets\StoreLogo.png' = Join-Path $PSScriptRoot 'Assets/StoreLogo.png'
    'LICENSE.txt' = Join-Path $repository 'LICENSE'
    'Notices\Inter.txt' = Join-Path $repository 'node_modules/@fontsource-variable/inter/LICENSE'
    'Notices\CourierPrime.txt' = Join-Path $repository 'node_modules/@fontsource/courier-prime/LICENSE'
    'Notices\NotoSansDevanagari.txt' = Join-Path $repository 'node_modules/@fontsource/noto-sans-devanagari/LICENSE'
    'Notices\NotoSansTelugu.txt' = Join-Path $repository 'node_modules/@fontsource/noto-sans-telugu/LICENSE'
    'Notices\PDFjs.txt' = Join-Path $repository 'node_modules/pdfjs-dist/LICENSE'
}
foreach ($path in $packageFiles.Values) {
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
        throw "Missing package input: $path"
    }
}

$outputDirectory = Join-Path $repository 'artifacts/msix'
$outputDirectory = (New-Item -ItemType Directory -Path $outputDirectory -Force).FullName
$staging = (New-Item -ItemType Directory -Path (Join-Path $outputDirectory ([guid]::NewGuid().ToString('N')))).FullName
$payload = Join-Path $staging 'payload'
$fileName = '{0}-{1}-x64.msix' -f $package.Identity.Name, $package.Identity.Version
$temporaryPackage = Join-Path $staging $fileName
$destination = Join-Path $outputDirectory $fileName

try {
    New-Item -ItemType Directory -Path $payload | Out-Null
    New-Item -ItemType Directory -Path (Join-Path $payload 'Assets'), (Join-Path $payload 'Notices') | Out-Null
    $manifest.Save((Join-Path $payload 'AppxManifest.xml'))
    foreach ($file in $packageFiles.GetEnumerator()) {
        Copy-Item -LiteralPath $file.Value -Destination (Join-Path $payload $file.Key)
    }
    & $MakeAppxPath pack /d $payload /p $temporaryPackage
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $temporaryPackage -PathType Leaf) -or
        (Get-Item -LiteralPath $temporaryPackage).Length -eq 0) {
        throw "MakeAppx failed with exit code $LASTEXITCODE."
    }
    Move-Item -LiteralPath $temporaryPackage -Destination $destination -Force
    Write-Host "Created unsigned package: $destination"
} finally {
    $resolvedStaging = (Resolve-Path -LiteralPath $staging).Path
    if ((Split-Path -Parent $resolvedStaging) -eq $outputDirectory) {
        Remove-Item -LiteralPath $resolvedStaging -Recurse -Force
    }
}
