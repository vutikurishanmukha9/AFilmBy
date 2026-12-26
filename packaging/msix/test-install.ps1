[CmdletBinding()]
param([Parameter(Mandatory)][string]$PackagePath)

$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_ACTIONS -ne 'true') {
    throw 'Run this test on a disposable GitHub-hosted Windows runner.'
}

$testDirectory = Join-Path $env:RUNNER_TEMP 'afilmby-msix-test'
$installerDirectory = Join-Path $testDirectory 'standalone'
$installer = Join-Path $testDirectory 'AFilmBy-windows-x64-setup.exe'
$signedPackage = Join-Path $testDirectory 'AFilmBy.LocalTest-signed.msix'
$workspaceDirectory = Join-Path $env:APPDATA 'com.afilmby.writer'
$workspacePath = Join-Path $workspaceDirectory 'workspace.json'
$projectTitle = 'Windows Package Migration Test'

if ((Test-Path -LiteralPath $workspaceDirectory) -or (Get-Process -Name 'a-filmby' -ErrorAction SilentlyContinue)) {
    throw 'The test requires a clean Windows user profile with no running copy of A FILM BY.'
}
$package = Get-Item -LiteralPath $PackagePath
if ($package.Name -notlike 'AFilmBy.LocalTest-*.msix') {
    throw 'The test accepts only packages created with the local test identity.'
}

Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
function Wait-ProjectWindow {
    $deadline = (Get-Date).AddSeconds(65)
    do {
        foreach ($application in Get-Process -Name 'a-filmby' -ErrorAction SilentlyContinue) {
            if ($application.MainWindowHandle -eq 0) { continue }
            $window = [Windows.Automation.AutomationElement]::FromHandle($application.MainWindowHandle)
            $buttonCondition = [Windows.Automation.PropertyCondition]::new(
                [Windows.Automation.AutomationElement]::ControlTypeProperty,
                [Windows.Automation.ControlType]::Button
            )
            $buttons = $window.FindAll([Windows.Automation.TreeScope]::Descendants, $buttonCondition)
            foreach ($button in $buttons) {
                if ($button.Current.Name -like "$projectTitle*") { return $application }
            }
        }
        Start-Sleep -Seconds 1
    } while ((Get-Date) -lt $deadline)
    throw "The running application did not show '$projectTitle' in Recent projects."
}

function Close-TestApplication {
    param([System.Diagnostics.Process]$Application)
    if ($Application -and -not $Application.HasExited) {
        if (-not $Application.CloseMainWindow() -or -not $Application.WaitForExit(10000)) {
            Stop-Process -Id $Application.Id -Force -ErrorAction SilentlyContinue
            $Application.WaitForExit(5000) | Out-Null
        }
    }
}

New-Item -ItemType Directory -Path $testDirectory | Out-Null
Copy-Item -LiteralPath $package.FullName -Destination $signedPackage
$sdkBin = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
$signTool = Get-ChildItem -LiteralPath $sdkBin -Directory |
    Where-Object { $_.Name -match '^\d+\.\d+\.\d+\.\d+$' } |
    Sort-Object { [version]$_.Name } -Descending |
    ForEach-Object { Join-Path $_.FullName 'x64\signtool.exe' } |
    Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } |
    Select-Object -First 1
if (-not $signTool) { throw 'The Windows SDK SignTool was not found.' }

$subject = 'CN=A Film By Local Test'
$certificate = New-SelfSignedCertificate -Type CodeSigningCert -Subject $subject `
    -CertStoreLocation 'Cert:\CurrentUser\My' -KeyExportPolicy NonExportable -NotAfter (Get-Date).AddDays(7)
$certificatePath = Join-Path $testDirectory 'AFilmBy.LocalTest.cer'
Export-Certificate -Cert $certificate -FilePath $certificatePath | Out-Null
Import-Certificate -FilePath $certificatePath -CertStoreLocation 'Cert:\LocalMachine\TrustedPeople' | Out-Null
& $signTool sign /sha1 $certificate.Thumbprint /fd SHA256 $signedPackage
if ($LASTEXITCODE -ne 0) { throw 'Signing the test MSIX failed.' }
& $signTool verify /pa $signedPackage
if ($LASTEXITCODE -ne 0) { throw 'The test MSIX signature did not validate.' }

$release = 'https://github.com/vutikurishanmukha9/AFilmBy/releases/download/v0.1.1'
foreach ($file in @('AFilmBy-windows-x64-setup.exe', 'AFilmBy-windows-x64-setup.exe.sha256')) {
    & curl.exe --fail --silent --show-error --location --retry 2 "$release/$file" --output (Join-Path $testDirectory $file)
    if ($LASTEXITCODE -ne 0) { throw "Could not download the standalone release asset $file." }
}
$expected = ((Get-Content -Raw -LiteralPath "$installer.sha256").Trim() -split '\s+')[0]
if ($expected -notmatch '^[0-9a-fA-F]{64}$' -or (Get-FileHash -LiteralPath $installer).Hash -ne $expected) {
    throw 'The standalone installer did not match its published SHA-256 checksum.'
}
$setup = Start-Process -FilePath $installer -ArgumentList "/S /D=$installerDirectory" -Wait -PassThru
if ($setup.ExitCode -ne 0) { throw "The standalone installer failed with exit code $($setup.ExitCode)." }

New-Item -ItemType Directory -Path $workspaceDirectory -Force | Out-Null
$project = @{
    version = 1
    id = 'migration-legacy'
    title = $projectTitle
    template = 'Short film'
    updatedAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    blocks = @(@{ kind = 'scene'; id = 'test-scene'; text = 'INT. STUDIO - DAY' })
    titlePage = @()
    notes = 'A fictional project for the Windows migration test.'
    sceneNotes = @{}
}
$workspace = @{ version = 1; activeId = $project.id; projects = @($project); theme = 'light'; zoom = 100 }
[IO.File]::WriteAllText($workspacePath, ($workspace | ConvertTo-Json -Depth 10), [Text.UTF8Encoding]::new($false))
$workspaceHash = (Get-FileHash -LiteralPath $workspacePath).Hash

$standalone = Start-Process -FilePath (Join-Path $installerDirectory 'a-filmby.exe') -PassThru
try {
    $null = Wait-ProjectWindow
    Write-Host 'The standalone release showed the test project.'
} finally {
    Close-TestApplication -Application $standalone
}

Add-AppxPackage -Path $signedPackage
$installed = Get-AppxPackage -Name 'AFilmBy.LocalTest'
if (-not $installed) { throw 'The signed test package was not registered for the current user.' }
Write-Host "Installed signed package $($installed.PackageFullName)."

try {
    $appId = "$($installed.PackageFamilyName)!Writer"
    Start-Process -FilePath explorer.exe -ArgumentList "shell:AppsFolder\$appId"
    $packaged = Wait-ProjectWindow
    Write-Host 'The installed MSIX showed the same standalone project.'
    if ((Get-FileHash -LiteralPath $workspacePath).Hash -ne $workspaceHash) {
        throw 'The MSIX launch modified the original standalone workspace.'
    }
} finally {
    foreach ($testProcess in Get-Process -Name 'a-filmby' -ErrorAction SilentlyContinue) {
        Close-TestApplication -Application $testProcess
    }
}
