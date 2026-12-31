# Installs release\Inkhorn-Setup-Windows-x64.exe silently, checks what it put where, runs the installed program, then uninstalls it.
# Used by .github/workflows/build.yml on the Windows runner.
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
function Ok($what) { Write-Host "  ✓ $what" }
function Fail($what) { Write-Host "  ✗ $what"; exit 1 }
function Entry { Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue | Get-ItemProperty | Where-Object { $_.DisplayName -like 'Inkhorn*' } }

$p = Start-Process 'release\Inkhorn-Setup-Windows-x64.exe' -ArgumentList '/S' -Wait -PassThru
if ($p.ExitCode -ne 0) { Fail "the installer ended with $($p.ExitCode)" }
Ok 'silent install'

$e = Entry
if (-not $e) { Fail 'no entry in Settings → Apps (uninstall registry)' }
Ok "listed in Settings → Apps as '$($e.DisplayName)' $($e.DisplayVersion), by '$($e.Publisher)'"
if (-not $e.UninstallString -or -not $e.QuietUninstallString) { Fail 'the entry has no uninstall command' }
if (-not $e.DisplayIcon) { Fail 'the entry has no icon' }
$dir = $e.InstallLocation
if (-not $dir) { $dir = Split-Path ($e.UninstallString -replace '^"([^"]+)".*$', '$1') }
Ok "installed in $dir"

foreach ($f in 'Inkhorn.exe', 'Uninstall Inkhorn.exe', 'resources\app.asar', 'resources\licences\THIRD-PARTY-LICENSES.txt', 'resources\dictionaries\en-US-10-2.bdic', 'ffmpeg.dll') {
  if (-not (Test-Path (Join-Path $dir $f))) { Fail "missing $f" }
}
Ok 'program, runtime, dictionaries and licences are all there'

$menu = @("$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Inkhorn.lnk", "$env:ProgramData\Microsoft\Windows\Start Menu\Programs\Inkhorn.lnk") | Where-Object { Test-Path $_ }
if (-not $menu) { Fail 'no Start menu shortcut' }
$lnk = (New-Object -ComObject WScript.Shell).CreateShortcut(@($menu)[0])
if ($lnk.TargetPath -notlike '*Inkhorn.exe') { Fail "the Start menu shortcut points at $($lnk.TargetPath)" }
Ok "Start menu shortcut → $($lnk.TargetPath)"

# Start the installed program and leave it running for a while, as someone double-clicking it would.
$app = Start-Process (Join-Path $dir 'Inkhorn.exe') -PassThru
Start-Sleep -Seconds 20
if ($app.HasExited) { Fail "the installed program stopped by itself with $($app.ExitCode)" }
Ok 'the installed program starts and keeps running'
Get-Process -Name Inkhorn -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 3

# Drive it as the end-to-end tests do.
$env:INKHORN_EXE = Join-Path $dir 'Inkhorn.exe'
npm run e2e -- write safety
if ($LASTEXITCODE -ne 0) { Fail 'the end-to-end tests failed on the installed program' }
Remove-Item Env:INKHORN_EXE

# The uninstaller copies itself elsewhere and carries on, so wait for it to finish.
$u = Start-Process (Join-Path $dir 'Uninstall Inkhorn.exe') -ArgumentList '/S' -Wait -PassThru
if ($u.ExitCode -ne 0) { Fail "the uninstaller ended with $($u.ExitCode)" }
for ($i = 0; $i -lt 60 -and ((Test-Path (Join-Path $dir 'Inkhorn.exe')) -or (Entry)); $i++) { Start-Sleep -Seconds 1 }
if (Test-Path (Join-Path $dir 'Inkhorn.exe')) { Fail 'the program is still there after uninstalling' }
if (Entry) { Fail 'still listed in Settings → Apps after uninstalling' }
if ($menu | Where-Object { Test-Path $_ }) { Fail 'the Start menu shortcut is still there' }
Ok 'silent uninstall removed the program, its shortcut and its entry'
Write-Host 'The Windows installer works.'
