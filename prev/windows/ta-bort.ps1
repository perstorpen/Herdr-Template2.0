# Takes away what PreV has put in Windows: closes its window, then the shortcut and its own folder. Prints one line of JSON.
param([string]$Mapp = [Environment]::GetFolderPath('Desktop'), [string]$Rot = (Join-Path $env:LOCALAPPDATA 'PreV'))
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
try {
  $monster = '--user-data-dir="?' + [regex]::Escape((Join-Path $Rot 'edge')) + '\\?"?(\s|$)'
  function Hitta { @(Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -match $monster -and $_.CommandLine -notmatch '\s--type=' }) }
  foreach ($p in (Hitta)) { [void](Get-Process -Id $p.ProcessId).CloseMainWindow() }
  for ($n = 0; $n -lt 40 -and (Hitta).Count; $n++) { Start-Sleep -Milliseconds 250 }
  if ((Hitta).Count) { throw 'fönstret gick inte att stänga. Stäng det själv och försök igen.' }

  $fil = Join-Path $Mapp 'PreV.lnk'
  # only our own shortcut, not another one with the same name
  if (Test-Path -LiteralPath $fil) {
    $l = (New-Object -ComObject WScript.Shell).CreateShortcut($fil)
    if ($l.Arguments -like '*-- bash -lc "prev --oppna --vanta"' -and $l.TargetPath -match '\\(wslg|conhost)\.exe$') { Remove-Item -LiteralPath $fil }
  }
  # the same for the folder: only with the mark that fonster.ps1 puts in it
  $egen = Test-Path -LiteralPath (Join-Path $Rot 'edge\prev-profil.txt')
  foreach ($d in $(if ($egen) { 'edge', 'prev.ico' } else { @() })) {
    $s = Join-Path $Rot $d
    for ($n = 0; (Test-Path -LiteralPath $s); $n++) {
      try { Remove-Item -LiteralPath $s -Recurse -Force } catch { if ($n -ge 10) { throw }; Start-Sleep -Milliseconds 300 }   # Edge lets go of its files a little later
    }
  }
  if ((Test-Path -LiteralPath $Rot) -and -not (Get-ChildItem -LiteralPath $Rot -Force)) { Remove-Item -LiteralPath $Rot }
  $svar = @{ ok = $true }
} catch { $svar = @{ ok = $false; fel = "$($_.Exception.Message)" } }
[Console]::Out.WriteLine((ConvertTo-Json -InputObject $svar -Compress))
