# Registers the Pluck helper for the current user. No admin rights needed.
#   .\install.ps1              install or repair
#   .\install.ps1 -Uninstall   remove the registration
param([switch]$Uninstall)
$ErrorActionPreference = 'Stop'

$name = 'com.pluck.host'
$hostDir = Join-Path $PSScriptRoot 'host'
$keys = 'Google\Chrome', 'BraveSoftware\Brave-Browser', 'Microsoft\Edge', 'Chromium' |
    ForEach-Object { "HKCU:\Software\$_\NativeMessagingHosts\$name" }

if ($Uninstall) {
    $keys | Where-Object { Test-Path $_ } | ForEach-Object { Remove-Item $_ }
    Write-Host 'Pluck helper removed. Remove the extension in your browser too.'
    return
}

function Find-Tool($exe, $wingetId) {
    $cmd = Get-Command $exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $cmd) {
        Write-Host "Installing $wingetId ..."
        winget install --id $wingetId -e --accept-source-agreements --accept-package-agreements | Out-Host
        $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
        $cmd = Get-Command $exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    }
    if (-not $cmd) { throw "$exe not found. Install it, open a new terminal and run this again." }
    $cmd.Source
}

function Write-Text($file, $text) { [IO.File]::WriteAllText((Join-Path $hostDir $file), $text) }

$node = Find-Tool 'node.exe' 'OpenJS.NodeJS.LTS'
$ytdlp = Find-Tool 'yt-dlp.exe' 'yt-dlp.yt-dlp'
$ffmpeg = Find-Tool 'ffmpeg.exe' 'Gyan.FFmpeg'
$downloads = (New-Object -ComObject Shell.Application).Namespace('shell:Downloads').Self.Path

# The ID is fixed by "key" in extension/manifest.json, so it is the same on every PC.
$id = 'ocflmdgmmemagoiomeogadekhckojjlo'

Write-Text 'config.json' (@{ ytdlp = $ytdlp; ffmpeg = $ffmpeg; downloads = $downloads } | ConvertTo-Json)
Write-Text 'host.bat' "@echo off`r`n`"$node`" `"%~dp0host.js`"`r`n"
Write-Text "$name.json" (@{
    name = $name; description = 'Pluck download helper'; type = 'stdio'
    path = (Join-Path $hostDir 'host.bat'); allowed_origins = @("chrome-extension://$id/")
} | ConvertTo-Json)

foreach ($key in $keys) {
    New-Item $key -Force | Out-Null
    Set-Item $key (Join-Path $hostDir "$name.json")
}

Write-Host "Helper ready. Files save to $downloads"
Write-Host "Now open chrome://extensions, turn on Developer mode, click Load unpacked and pick:"
Write-Host "  $(Join-Path $PSScriptRoot 'extension')"
