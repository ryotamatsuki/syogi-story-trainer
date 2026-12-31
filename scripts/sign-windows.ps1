param(
  [Parameter(Mandatory = $true)]
  [string]$CertificatePath,

  [Parameter(Mandatory = $true)]
  [securestring]$CertificatePassword,

  [string]$TimestampUrl = "http://timestamp.digicert.com",

  [string]$BundleDir = "src-tauri\target\release\bundle"
)

$ErrorActionPreference = "Stop"

$signtool = Get-Command signtool.exe -ErrorAction SilentlyContinue
if (-not $signtool) {
  throw "signtool.exe が見つかりません。Windows SDKをインストールしてください。"
}

$targets = Get-ChildItem -Path $BundleDir -Recurse -Include *.exe,*.msi
if ($targets.Count -eq 0) {
  throw "署名対象が見つかりません: $BundleDir"
}

$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($CertificatePassword)
try {
  $plainPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  foreach ($target in $targets) {
    & $signtool.Source sign /f $CertificatePath /p $plainPassword /tr $TimestampUrl /td sha256 /fd sha256 $target.FullName
    & $signtool.Source verify /pa /v $target.FullName
  }
}
finally {
  if ($bstr -ne [IntPtr]::Zero) {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
}
