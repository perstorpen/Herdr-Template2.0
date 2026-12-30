# Makes the shortcut "PreV". Called by app/fonster.mjs. Prints one line of JSON: { ok, fil, fel }.
# The shortcut starts WSL if it is not running and runs the command there. wslg.exe is WSL's own starter without a black window;
# it stays, unseen, for as long as the command runs, and that keeps WSL awake.
param(
  [Parameter(Mandatory)][string]$Distro,
  [Parameter(Mandatory)][string]$Kommando,
  [Parameter(Mandatory)][string]$Ikon,
  [string]$Mapp = [Environment]::GetFolderPath('Desktop'),
  [string]$Ikonmapp = (Join-Path $env:LOCALAPPDATA 'PreV')
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
try {
  $wslg = @("$env:ProgramFiles\WSL\wslg.exe", "$env:SystemRoot\System32\wslg.exe") | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
  $i_wsl = "-d $Distro --cd ~ -- bash -lc `"$Kommando`""
  if ($wslg) { $program = $wslg; $argument = $i_wsl }
  else { $program = "$env:SystemRoot\System32\conhost.exe"; $argument = "--headless `"$env:SystemRoot\System32\wsl.exe`" $i_wsl" }

  # the icon must lie on the Windows side: the WSL folder is out of reach until WSL runs
  [void](New-Item -ItemType Directory -Force -Path $Ikonmapp)
  $ikonfil = Join-Path $Ikonmapp 'prev.ico'
  Copy-Item -LiteralPath $Ikon -Destination $ikonfil -Force

  $fil = Join-Path $Mapp 'PreV.lnk'
  $l = (New-Object -ComObject WScript.Shell).CreateShortcut($fil)
  if ((Test-Path -LiteralPath $fil) -and -not ($l.Arguments -like '*-- bash -lc "*"' -and $l.TargetPath -match '\\(wslg|conhost)\.exe$')) {
    throw 'det finns redan en annan genväg som heter PreV.'
  }
  $l.TargetPath = $program
  $l.Arguments = $argument
  $l.WorkingDirectory = $env:USERPROFILE
  $l.IconLocation = "$ikonfil,0"
  $l.WindowStyle = 7
  $l.Description = 'Visar det chattarna har gjort'
  $l.Save()
  # Windows keeps the old picture of an icon file it has seen: ask it to read them again (SHCNE_ASSOCCHANGED). Only looks, so no failure counts
  try {
    Add-Type -Namespace PreV -Name Skal -MemberDefinition '[DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, uint f, IntPtr a, IntPtr b);'
    [PreV.Skal]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)
  } catch { }
  $svar = @{ ok = $true; fil = $fil; program = $program; argument = $argument }
} catch { $svar = @{ ok = $false; fel = "Genvägen kunde inte skapas: $($_.Exception.Message)" } }
[Console]::Out.WriteLine((ConvertTo-Json -InputObject $svar -Compress))
