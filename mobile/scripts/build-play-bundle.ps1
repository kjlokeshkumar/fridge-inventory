param(
    [switch]$Offline
)

$ErrorActionPreference = 'Stop'

$defaultSdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
if (-not $env:ANDROID_HOME -and (Test-Path $defaultSdk)) {
    $env:ANDROID_HOME = $defaultSdk
}
if (-not $env:ANDROID_SDK_ROOT -and $env:ANDROID_HOME) {
    $env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
}

$keyDirectory = Join-Path $HOME '.android'
$keystorePath = Join-Path $keyDirectory 'fridge-ai-upload.p12'
$passwordPath = Join-Path $keyDirectory 'fridge-ai-upload-password.sec'

if (-not (Test-Path $keystorePath)) {
    throw "Upload keystore not found at $keystorePath."
}

$mobileRoot = Split-Path -Parent $PSScriptRoot
$androidDirectory = Join-Path $mobileRoot 'android'
$gradleWrapper = Join-Path $androidDirectory 'gradlew.bat'

if (-not (Test-Path $gradleWrapper)) {
    throw "Android Gradle project not found. Run 'npx expo prebuild --platform android' in $mobileRoot first."
}

if (Test-Path $passwordPath) {
    $protectedPassword = [IO.File]::ReadAllText($passwordPath).Trim()
    try {
        $securePassword = ConvertTo-SecureString -String $protectedPassword -ErrorAction Stop
    }
    catch {
        Write-Warning 'The saved password is protected for a different Windows user. Enter the upload-key password from your password manager.'
        $securePassword = Read-Host 'Upload-key password' -AsSecureString
    }
}
else {
    $securePassword = Read-Host 'Upload-key password' -AsSecureString
}

$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)

try {
    $env:FRIDGE_AI_UPLOAD_KEYSTORE = $keystorePath
    $env:FRIDGE_AI_UPLOAD_STORE_PASSWORD =
        [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)

    Push-Location $androidDirectory
    try {
        $gradleArguments = @('--no-daemon')
        if ($Offline) {
            $gradleArguments += '--offline'
        }
        $gradleArguments += 'bundleRelease'

        & $gradleWrapper @gradleArguments
        if ($LASTEXITCODE -ne 0) {
            throw "Gradle failed to build the Play bundle (exit code $LASTEXITCODE)."
        }
    }
    finally {
        Pop-Location
    }
}
finally {
    Remove-Item Env:FRIDGE_AI_UPLOAD_KEYSTORE -ErrorAction SilentlyContinue
    Remove-Item Env:FRIDGE_AI_UPLOAD_STORE_PASSWORD -ErrorAction SilentlyContinue
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    $securePassword.Dispose()
}

Write-Output 'Signed Play bundle: mobile\android\app\build\outputs\bundle\release\app-release.aab'
