$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$apps = @("HoTroTuyenDungVincons", "1-phong-van", "2-nhap-lieu", "3-cap-ma", "4-tong-hop")
$appFolders = @{
  "HoTroTuyenDungVincons" = "00-HoTroTuyenDungVincons"
  "1-phong-van" = "01-VINCONS-Phong-van"
  "2-nhap-lieu" = "02-VINCONS-Nhap-lieu"
  "3-cap-ma" = "03-VINCONS-Cap-ma"
  "4-tong-hop" = "04-VINCONS-Tong-hop"
}
$releaseDir = Join-Path $root "release"
$bundleName = "HoTroTuyenDungVincons"
$bundleDir = Join-Path $releaseDir $bundleName
$zipPath = Join-Path $releaseDir ($bundleName + ".zip")

Write-Host "VINCONS - dong goi 4 phan mem portable" -ForegroundColor Cyan
Write-Host "Key/API va du lieu trong thu muc data se KHONG duoc dong goi." -ForegroundColor Yellow

New-Item -ItemType Directory -Force -Path $releaseDir | Out-Null
if (Test-Path $bundleDir) { Remove-Item -LiteralPath $bundleDir -Recurse -Force }
if (Test-Path $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
New-Item -ItemType Directory -Force -Path $bundleDir | Out-Null

foreach ($app in $apps) {
  $appDir = Join-Path $root $app
  if (!(Test-Path $appDir)) {
    Write-Host "Bo qua ${app}: khong thay thu muc" -ForegroundColor Yellow
    continue
  }

  Write-Host ""
  Write-Host "== $app ==" -ForegroundColor Cyan
  Push-Location $appDir
  try {
    if (!(Test-Path "node_modules")) {
      Write-Host "Cai dependencies..."
      npm install
    }
    Write-Host "Build portable..."
    npm run dist

    $dist = Join-Path $appDir "dist"
    if (Test-Path $dist) {
      Get-ChildItem $dist -File -Include "*.exe", "*.zip", "*.7z" | ForEach-Object {
        Copy-Item $_.FullName -Destination $bundleDir -Force
      }
      $unpacked = Join-Path $dist "win-unpacked"
      if (Test-Path $unpacked) {
        $target = Join-Path $bundleDir $appFolders[$app]
        if (Test-Path $target) { Remove-Item -LiteralPath $target -Recurse -Force }
        Copy-Item -LiteralPath $unpacked -Destination $target -Recurse -Force
      }
    }
  } finally {
    Pop-Location
  }
}

Copy-Item (Join-Path $root "HUONG_DAN_SU_DUNG_HoTroTuyenDungVincons.md") -Destination $bundleDir -Force
Copy-Item (Join-Path $root "HUONG_DAN_SU_DUNG_HoTroTuyenDungVincons.txt") -Destination $bundleDir -Force
Copy-Item (Join-Path $root "DONG_GOI_GUI_NGUOI_KHAC.md") -Destination $bundleDir -Force

Compress-Archive -Path (Join-Path $bundleDir "*") -DestinationPath $zipPath -Force

Write-Host ""
Write-Host "Xong. Thu muc gui: $bundleDir" -ForegroundColor Green
Write-Host "File nen gui: $zipPath" -ForegroundColor Green
Write-Host "Nguoi nhan mo app -> Cai dat -> tu nhap API key/Facebook token cua ho." -ForegroundColor Green
