[CmdletBinding()]
param(
    [string]$KeystorePath = (Join-Path $env:USERPROFILE 'SouqStyleDebug.keystore')
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Get-KeytoolPath {
    $command = Get-Command keytool -ErrorAction SilentlyContinue
    if ($command) {
        return $command.Source
    }

    $candidates = @()
    if ($env:JAVA_HOME) {
        $candidates += (Join-Path $env:JAVA_HOME 'bin\keytool.exe')
    }
    if ($env:ProgramFiles) {
        $candidates += (Join-Path $env:ProgramFiles 'Android\Android Studio\jbr\bin\keytool.exe')
    }
    if ($env:LOCALAPPDATA) {
        $candidates += (Join-Path $env:LOCALAPPDATA 'Programs\Android Studio\jbr\bin\keytool.exe')
    }

    foreach ($candidate in $candidates) {
        if (Test-Path -LiteralPath $candidate -PathType Leaf) {
            return $candidate
        }
    }

    throw "لم يتم العثور على keytool. ثبّت Android Studio/JDK أو عيّن JAVA_HOME إلى مجلد JDK."
}

$KeystorePath = [System.IO.Path]::GetFullPath($KeystorePath)
$directory = Split-Path -Parent $KeystorePath
if (-not (Test-Path -LiteralPath $directory -PathType Container)) {
    New-Item -ItemType Directory -Path $directory -Force | Out-Null
}

$keytool = Get-KeytoolPath

if (Test-Path -LiteralPath $KeystorePath -PathType Leaf) {
    Write-Host "يوجد ملف مفتاح مسبق. سأتحقق منه وأعيد استخدامه دون استبداله."
    & $keytool -list -keystore $KeystorePath -storepass android -alias androiddebugkey *> $null
    if ($LASTEXITCODE -ne 0) {
        throw "الملف الموجود لا يحتوي مفتاح Debug صالحًا بالإعدادات المطلوبة. لن أستبدله تلقائيًا."
    }
}
else {
    Write-Host "إنشاء مفتاح Debug ثابت محليًا..."
    & $keytool -genkeypair -v -keystore $KeystorePath -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US" -noprompt
    if ($LASTEXITCODE -ne 0) {
        throw "فشل إنشاء ملف مفتاح Debug."
    }
}

# Confirm the expected alias and store password before copying the encoded bytes.
& $keytool -list -keystore $KeystorePath -storepass android -alias androiddebugkey *> $null
if ($LASTEXITCODE -ne 0) {
    throw "تعذر التحقق من مفتاح Debug بعد إنشائه."
}

$base64 = [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($KeystorePath))
Set-Clipboard -Value $base64

Write-Host ""
Write-Host "تم التحقق من مفتاح Debug ونسخ قيمة Base64 إلى الحافظة."
Write-Host "المفتاح المحلي: $KeystorePath"
Write-Host "الخطوة التالية: افتح إعدادات أسرار GitHub Actions للمستودع."
Write-Host "اسم السر: ANDROID_DEBUG_KEYSTORE_BASE64"
Write-Host "ألصق قيمة الحافظة في السر ثم احفظه."
Write-Host ""
Write-Warning "لا ترسل قيمة Base64 في المحادثة، ولا ترفع ملف keystore إلى GitHub."
Write-Host "احتفظ بنسخة احتياطية آمنة من ملف keystore؛ ستحتاج الملف نفسه لتوقيع تحديثات APK القادمة."
