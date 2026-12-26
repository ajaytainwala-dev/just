# JUST (Java Utility Suite & TUI) CLI setup for Windows (PowerShell).
# Downloads the latest release and installs `just` (and a `desk` alias) onto the user PATH.
#
# Usage:
#   irm https://github.com/ajaytainwala-dev/just/releases/latest/download/just-cli-setup-windows.ps1 | iex
#   .\just-cli-setup-windows.ps1
[CmdletBinding()]
param(
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA "Desk\bin"),
  [string]$Repo = "ajaytainwala-dev/just"
)

$ErrorActionPreference = "Stop"

Write-Host "=== JUST CLI setup (Windows) ===" -ForegroundColor Cyan

$api = "https://api.github.com/repos/$Repo/releases/latest"
Write-Host "Resolving latest release…"
$release = Invoke-RestMethod -Headers @{ Accept = "application/vnd.github+json" } -Uri $api
$tag = $release.tag_name
$ver = $tag.TrimStart('v')
Write-Host "Latest release: $tag"

$shareRoot = Join-Path $env:LOCALAPPDATA "Desk"
$portableRoot = Join-Path $shareRoot "portable"
$tuiDest = Join-Path $InstallDir "desk-tui.exe"
$destExe = Join-Path $InstallDir "just.exe"
$destDeskExe = Join-Path $InstallDir "desk.exe"

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
$tmp = Join-Path $env:TEMP ("just-setup-" + [guid]::NewGuid().ToString("n"))
New-Item -ItemType Directory -Force -Path $tmp | Out-Null

function Try-Download([string]$name) {
  $url = "https://github.com/$Repo/releases/download/$tag/$name"
  try {
    $out = Join-Path $tmp $name
    Invoke-WebRequest -Uri $url -OutFile $out -UseBasicParsing
    return $out
  } catch {
    return $null
  }
}

$assetPath = $null
foreach ($name in @(
  "just-portable-windows.zip",
  "desk-portable-windows.zip",
  "just-portable.zip",
  "desk-portable.zip",
  "JUST-Setup-$ver.exe",
  "Desk-Setup-$ver.exe",
  "just.exe",
  "desk.exe",
  "just-native-windows.exe",
  "desk-native-windows.exe",
  "desk-native-windows-latest",
  "desk-native-windows-latest.exe"
)) {
  Write-Host "Trying $name…"
  $assetPath = Try-Download $name
  if ($assetPath) { break }
}

if (-not $assetPath) {
  throw "No matching release asset found for Windows. See https://github.com/$Repo/releases/tag/$tag"
}

if ($assetPath -like "*.zip") {
  $extract = Join-Path $tmp "extract"
  Expand-Archive -Path $assetPath -DestinationPath $extract -Force
  $launcher = Get-ChildItem -Path $extract -Recurse -Include "just.cmd", "desk.cmd" | Select-Object -First 1
  $exe = Get-ChildItem -Path $extract -Recurse -Filter "*.exe" | Where-Object {
    $_.Name -eq "just.exe" -or $_.Name -eq "desk.exe"
  } | Select-Object -First 1
  if ($exe -and (Test-Path (Join-Path $exe.Directory.FullName "..\runtime\bin\java.exe"))) {
    $srcRoot = Split-Path $exe.Directory.FullName -Parent
    if (Test-Path $portableRoot) { Remove-Item $portableRoot -Recurse -Force }
    Copy-Item $srcRoot $portableRoot -Recurse -Force
  } elseif ($launcher) {
    if (Test-Path $portableRoot) { Remove-Item $portableRoot -Recurse -Force }
    $srcRoot = Split-Path (Split-Path $launcher.FullName -Parent) -Parent
    Copy-Item $srcRoot $portableRoot -Recurse -Force
  } elseif ($exe) {
    Copy-Item $exe.FullName $destExe -Force
    Copy-Item $exe.FullName $destDeskExe -Force
  } else {
    throw "Zip did not contain just.cmd, desk.cmd, just.exe, or desk.exe"
  }

  if (Test-Path $portableRoot) {
    $bundledTui = Get-ChildItem -Path (Join-Path $portableRoot "bin") -Filter "desk-tui*" -ErrorAction SilentlyContinue |
      Select-Object -First 1
    if (-not $bundledTui) {
      foreach ($tuiName in @("just-tui-windows.exe", "desk-tui-windows.exe")) {
        $tuiAsset = Try-Download $tuiName
        if ($tuiAsset) {
          Copy-Item $tuiAsset (Join-Path $portableRoot "bin\desk-tui.exe") -Force
          $bundledTui = Get-Item (Join-Path $portableRoot "bin\desk-tui.exe")
          break
        }
      }
      if (-not $bundledTui) {
        Write-Warning "TUI binary not available — TUI launch may fail until it is installed."
      }
    }
    $tuiPath = Join-Path $portableRoot "bin\desk-tui.exe"
    $portableCmd = Join-Path $portableRoot "bin\desk.cmd"
    if (Test-Path (Join-Path $portableRoot "bin\just.cmd")) {
      $portableCmd = Join-Path $portableRoot "bin\just.cmd"
    }
    foreach ($wrapperName in @("just.cmd", "desk.cmd")) {
      @"
@echo off
setlocal
if not defined DESK_TUI if exist "$tuiPath" set "DESK_TUI=$tuiPath"
"$portableCmd" %*
"@ | Set-Content -Encoding ASCII (Join-Path $InstallDir $wrapperName)
    }
    $destExe = Join-Path $InstallDir "just.cmd"
    if ($bundledTui) {
      Copy-Item $bundledTui.FullName $tuiDest -Force
      Write-Host "Installed TUI: $tuiDest"
    }
  }
} elseif ($assetPath -like "*.exe" -and ((Split-Path $assetPath -Leaf) -like "JUST-Setup*" -or (Split-Path $assetPath -Leaf) -like "Desk-Setup*")) {
  Write-Host "Launching GUI installer…"
  Start-Process -FilePath $assetPath -Wait
  Write-Host "GUI installer finished."
  exit 0
} else {
  Copy-Item $assetPath $destExe -Force
  Copy-Item $assetPath $destDeskExe -Force
}

# Fetch standalone TUI when the portable zip did not already include it.
if (-not (Test-Path $tuiDest)) {
  $tuiPath = $null
  foreach ($tuiName in @("just-tui-windows.exe", "desk-tui-windows.exe")) {
    Write-Host "Trying $tuiName…"
    $tuiPath = Try-Download $tuiName
    if ($tuiPath) { break }
  }
  if ($tuiPath) {
    New-Item -ItemType Directory -Force -Path (Split-Path $tuiDest -Parent) | Out-Null
    Copy-Item $tuiPath $tuiDest -Force
    if (Test-Path (Join-Path $shareRoot "portable\bin")) {
      Copy-Item $tuiPath (Join-Path $shareRoot "portable\bin\desk-tui.exe") -Force
    }
    Write-Host "Installed TUI: $tuiDest"
  } else {
    Write-Host "Warning: TUI binary not found — interactive 'just' needs DESK_TUI." -ForegroundColor Yellow
  }
}

# User PATH
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if (-not $userPath) { $userPath = "" }
$parts = $userPath -split ";" | Where-Object { $_ -and $_.Trim() -ne "" }
if ($parts -notcontains $InstallDir) {
  $newPath = ($parts + $InstallDir) -join ";"
  [Environment]::SetEnvironmentVariable("Path", $newPath, "User")
  $env:Path = "$InstallDir;$env:Path"
  Write-Host "Added to user PATH: $InstallDir"
}

Write-Host ""
Write-Host "Installed: $destExe (alias: desk)" -ForegroundColor Green
Write-Host "Open a new terminal, then run: just version"
Write-Host "Done."
