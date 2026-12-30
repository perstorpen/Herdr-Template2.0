# Opens the PreV window on the laptop's own screen, or finds the one that is open. Never takes the keyboard.
# Called by app/fonster.mjs. Prints one line of JSON: { ok, nytt, skarm, fel, ... }.
#   -Vaxla                minimises the window when it is seen, else brings it forward or opens it (then also: minimerat)
#   -Hjalpare             stays while the window is there and half an hour after, and does the same at once when the server says so (docs/teknik.md, "The helper")
#   -Nyckelfil, -Version  the server's key file and version: with them the script leaves a helper behind
#   -Prov valj -Data <file>   only chooses a screen from sample data (dev/fonster.test.mjs)
#   -Prov skarmar             only lists the screens
param(
  [string]$Url = '',
  [string]$Titel = 'PreV',
  [string]$Profil = '',
  [string]$Edge = '',
  [switch]$Vaxla,
  [switch]$Hjalpare,
  [string]$Nyckelfil = '',
  [string]$Version = '',
  [string]$Prov = '',
  [string]$Data = ''
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false

function Svara($o) { [Console]::Out.WriteLine((ConvertTo-Json -InputObject $o -Compress -Depth 5)); exit 0 }
trap { try { [V]::Las($false) } catch { }; Svara @{ ok = $false; nytt = $false; skarm = 'annan'; fel = "Fönstret kunde inte öppnas: $($_.Exception.Message)" } }

# The built-in panel by how it is connected: internal, embedded DisplayPort or embedded UDI. Not by "primary", which the user can change.
# WMI says DISPLAY\ABC1234\5&1a2b3c&0&UID256_0, the screen says \\?\DISPLAY#ABC1234#5&1a2b3c&0&UID256#{guid}.
function Valj-Skarm($skarmar, $kopplingar) {
  $inbyggda = @($kopplingar | Where-Object { $_.aktiv -and (@(2147483648, 11, 13) -contains [int64]$_.teknik) } |
    ForEach-Object { ($_.namn -replace '_\d+$', '') -replace '\\', '#' })
  foreach ($s in $skarmar) {
    foreach ($i in $inbyggda) {
      if ("$($s.id)#".IndexOf("\$i#", [StringComparison]::OrdinalIgnoreCase) -ge 0) { return @{ namn = $s.namn; laptop = $true } }
    }
  }
  $p = @($skarmar | Where-Object { $_.primar })[0]
  if (-not $p) { $p = @($skarmar)[0] }
  if (-not $p) { return $null }
  return @{ namn = $p.namn; laptop = $false }
}

if ($Prov -eq 'valj') {
  $d = ConvertFrom-Json ([IO.File]::ReadAllText($Data))
  Svara @{ vald = (Valj-Skarm @($d.skarmar) @($d.kopplingar)) }
}

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public class VSkarm { public string namn, id; public bool primar; public int x, y, b, h; public IntPtr hm; }
public class VFonster { public IntPtr h; public string titel; public bool min; }

public static class V {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int l, t, r, b; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct MONITORINFOEX {
    public int cb; public RECT m, w; public uint flags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dev; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct DISPLAY_DEVICE {
    public int cb; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string DeviceName;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceString; public uint StateFlags;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceID;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceKey; }
  [StructLayout(LayoutKind.Sequential)] struct WINDOWPLACEMENT { public int length, flags, showCmd, a, b, c, d; public RECT r; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct STARTUPINFO {
    public int cb; public string res, desk, title; public int x, y, xs, ys, xc, yc, fill, flags; public short show, cb2;
    public IntPtr res2, i, o, e; }
  [StructLayout(LayoutKind.Sequential)] struct PROCESS_INFORMATION { public IntPtr p, t; public int pid, tid; }
  [StructLayout(LayoutKind.Sequential)] struct POINT { public int x, y; }
  delegate bool MonProc(IntPtr h, IntPtr dc, ref RECT r, IntPtr d);
  delegate bool WinProc(IntPtr h, IntPtr d);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] static extern bool EnumDisplayMonitors(IntPtr dc, IntPtr r, MonProc p, IntPtr d);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetMonitorInfo(IntPtr h, ref MONITORINFOEX i);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplayDevices(string d, uint n, ref DISPLAY_DEVICE o, uint f);
  [DllImport("user32.dll")] static extern bool EnumWindows(WinProc p, IntPtr d);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int k);
  [DllImport("user32.dll")] static extern bool LockSetForegroundWindow(uint c);
  [StructLayout(LayoutKind.Sequential)] struct MUS { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public int type; public MUS m; }
  [DllImport("user32.dll")] static extern uint SendInput(uint n, INPUT[] i, int s);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int hh, uint f);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool GetWindowPlacement(IntPtr h, ref WINDOWPLACEMENT p);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int n);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcess(string app,
    StringBuilder cmd, IntPtr a, IntPtr b, bool inh, uint f, IntPtr env, string dir, ref STARTUPINFO si, out PROCESS_INFORMATION pi);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);

  const uint NOSIZE = 1, NOMOVE = 2, NOACTIVATE = 0x10;
  static readonly IntPtr TOPMOST = new IntPtr(-1), NOTOPMOST = new IntPtr(-2);

  // Real pixels on every screen, however each is scaled.
  static void Dpi() { SetThreadDpiAwarenessContext(new IntPtr(-4)); }

  public static VSkarm[] Skarmar() {
    Dpi();
    var l = new List<VSkarm>();
    EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, delegate(IntPtr h, IntPtr dc, ref RECT r, IntPtr d) {
      var i = new MONITORINFOEX(); i.cb = Marshal.SizeOf(i);
      if (GetMonitorInfo(h, ref i)) {
        var dd = new DISPLAY_DEVICE(); dd.cb = Marshal.SizeOf(dd);
        string id = "";
        for (uint n = 0; EnumDisplayDevices(i.dev, n, ref dd, 1); n++) { if ((dd.StateFlags & 1) != 0) id = dd.DeviceID; dd.cb = Marshal.SizeOf(dd); }
        l.Add(new VSkarm { namn = i.dev, id = id, primar = (i.flags & 1) != 0, x = i.w.l, y = i.w.t, b = i.w.r - i.w.l, h = i.w.b - i.w.t, hm = h });
      }
      return true; }, IntPtr.Zero);
    return l.ToArray();
  }

  // The app windows of these processes: no pop-ups and no ordinary Edge windows (their title ends in "Microsoft Edge").
  public static VFonster[] Fonster(int[] pids) {
    var l = new List<VFonster>();
    EnumWindows(delegate(IntPtr h, IntPtr d) {
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (Array.IndexOf(pids, (int)pid) < 0 || !IsWindowVisible(h) || GetWindow(h, 4) != IntPtr.Zero) return true;
      var c = new StringBuilder(64); GetClassName(h, c, 64);
      var t = new StringBuilder(512); GetWindowText(h, t, 512);
      string s = t.ToString().Replace("\u200b", "");
      if (!c.ToString().StartsWith("Chrome_WidgetWin") || s.Length == 0 || s.EndsWith("Microsoft Edge")) return true;
      l.Add(new VFonster { h = h, titel = s, min = IsIconic(h) });
      return true; }, IntPtr.Zero);
    return l.ToArray();
  }

  // Starts a program minimised and inactive, so that it shows first when it lies in the right place.
  public static int Starta(string exe, string args, bool utanKonsol) {
    var si = new STARTUPINFO(); si.cb = Marshal.SizeOf(si); si.flags = 1; si.show = 7;
    PROCESS_INFORMATION pi;
    if (!CreateProcess(exe, new StringBuilder("\"" + exe + "\" " + args), IntPtr.Zero, IntPtr.Zero, false, utanKonsol ? 0x08000000u : 0u, IntPtr.Zero, null, ref si, out pi))
      throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
    CloseHandle(pi.p); CloseHandle(pi.t);
    return pi.pid;
  }

  // Windows lets only the program that had the last input decide who gets the keyboard. A mouse message that does nothing makes that us.
  static void FaRatt() { SendInput(1, new INPUT[1], Marshal.SizeOf(typeof(INPUT))); }
  // While locked no program can take the keyboard by itself; a click or a key of the user's own still moves it. Windows also lifts it then.
  public static void Las(bool pa) { if (pa) FaRatt(); LockSetForegroundWindow(pa ? 1u : 2u); }

  public static IntPtr Forgrund() { return GetForegroundWindow(); }

  // Fills the work area. A window has an unseen edge that must lie outside it, or a gap shows.
  static void Fyll(IntPtr h, VSkarm s) {
    for (int n = 0; n < 2; n++) {   // twice: the first move can change the window's scale and with it the unseen edge
      RECT w, v; int l = 0, t = 0, r = 0, b = 0;
      if (GetWindowRect(h, out w) && DwmGetWindowAttribute(h, 9, out v, Marshal.SizeOf(typeof(RECT))) == 0) {
        l = Math.Max(0, Math.Min(20, v.l - w.l)); t = Math.Max(0, Math.Min(20, v.t - w.t));
        r = Math.Max(0, Math.Min(20, w.r - v.r)); b = Math.Max(0, Math.Min(20, w.b - v.b)); }
      SetWindowPos(h, IntPtr.Zero, s.x - l, s.y - t, s.b + l + r, s.h + t + b, 4 | NOACTIVATE);
      Thread.Sleep(120);
    }
  }

  // On top of the other windows, without becoming the active one.
  static void Overst(IntPtr h) {
    SetWindowPos(h, TOPMOST, 0, 0, 0, 0, NOSIZE | NOMOVE | NOACTIVATE);
    SetWindowPos(h, NOTOPMOST, 0, 0, 0, 0, NOSIZE | NOMOVE | NOACTIVATE);
  }

  public static void Nytt(IntPtr h, VSkarm s) { Dpi(); ShowWindow(h, 4); Fyll(h, s); Overst(h); }

  // A window that is there keeps its place. Minimised: back, and full again if it was maximised. Behind others: to the top, unless
  // the window the user works in is on the same screen. `alltid`: to the top all the same, as the user asked for it.
  public static void Befintligt(IntPtr h, VSkarm[] skarmar, IntPtr forgrund, bool alltid) {
    Dpi();
    if (IsIconic(h)) {
      var p = new WINDOWPLACEMENT(); p.length = Marshal.SizeOf(p); GetWindowPlacement(h, ref p);
      ShowWindow(h, 4);
      if ((p.flags & 2) != 0) { IntPtr m = MonitorFromWindow(h, 2); foreach (var s in skarmar) if (s.hm == m) Fyll(h, s); }
      Overst(h);
    } else if (alltid || (forgrund != h && MonitorFromWindow(forgrund, 2) != MonitorFromWindow(h, 2))) Overst(h);
  }

  // Can the user see it? About half of it or more is on a screen with no other window over it.
  public static bool Syns(IntPtr h) {
    if (IsIconic(h)) return false;
    int[] p = Plats(h); int fria = 0; const int N = 12;
    for (int i = 0; i < N; i++) for (int j = 0; j < N; j++) {
      var q = new POINT { x = p[0] + p[2] * (2 * i + 1) / (2 * N), y = p[1] + p[3] * (2 * j + 1) / (2 * N) };
      if (GetAncestor(WindowFromPoint(q), 2) == h) fria++;
    }
    return fria * 2 >= N * N;
  }

  public static void Minimera(IntPtr h) { ShowWindow(h, 6); }

  public static string SkarmFor(IntPtr h, VSkarm[] skarmar) {
    Dpi(); IntPtr m = MonitorFromWindow(h, 2);
    foreach (var s in skarmar) if (s.hm == m) return s.namn;
    return "";
  }

  public static int[] Plats(IntPtr h) {
    Dpi(); RECT v; DwmGetWindowAttribute(h, 9, out v, Marshal.SizeOf(typeof(RECT)));
    return new[] { v.l, v.t, v.r - v.l, v.b - v.t };
  }

  // Watches for a while and gives the keyboard back if one of our processes took it. Returns how many times it was taken.
  // When the user goes to the window themselves (mouse button, Alt or the Windows key just before) it is theirs, and the watch ends.
  public static int Vakta(IntPtr fore, int[] pids, int ms) {
    int tagen = 0, sjalv = -1000;
    for (int t = 0; t < ms; t += 20) {
      foreach (int k in new[] { 1, 2, 0x12, 0x5B, 0x5C }) if ((GetAsyncKeyState(k) & 0x8000) != 0) sjalv = t;
      IntPtr nu = GetForegroundWindow(); uint pid; GetWindowThreadProcessId(nu, out pid);
      bool vart = Array.IndexOf(pids, (int)pid) >= 0;
      if (!vart && nu != IntPtr.Zero) fore = nu; // the user went on to another window: that is the one to give back to
      if (nu != fore && fore != IntPtr.Zero && vart) {
        if (t - sjalv < 600) return tagen;
        tagen++;
        FaRatt(); SetForegroundWindow(fore);
      }
      Thread.Sleep(20);
    }
    return tagen;
  }
}
'@

function Las-Kopplingar {
  try {
    @(Get-CimInstance -Namespace root\wmi -ClassName WmiMonitorConnectionParams |
      ForEach-Object { @{ namn = $_.InstanceName; teknik = [int64]$_.VideoOutputTechnology; aktiv = [bool]$_.Active } })
  } catch { }   # some PCs refuse the question: then the main screen
}
$skarmar = [V]::Skarmar()
if (-not $skarmar.Count) { Svara @{ ok = $false; nytt = $false; skarm = 'annan'; fel = 'Windows har ingen skärm igång.' } }

if ($Prov -eq 'skarmar') {
  $kopplingar = @(Las-Kopplingar)
  $val = Valj-Skarm $skarmar $kopplingar
  Svara @{ vald = $val; skarmar = @($skarmar | ForEach-Object { @{ namn = $_.namn; id = $_.id; primar = $_.primar; plats = @($_.x, $_.y, $_.b, $_.h) } }); kopplingar = $kopplingar }
}

if (-not $Edge) {
  $Edge = @(${env:ProgramFiles(x86)}, $env:ProgramFiles, $env:LOCALAPPDATA) | Where-Object { $_ } |
    ForEach-Object { Join-Path $_ 'Microsoft\Edge\Application\msedge.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
}
if (-not $Edge -or -not (Test-Path -LiteralPath $Edge)) {
  Svara @{ ok = $false; nytt = $false; skarm = 'annan'; fel = 'Microsoft Edge hittades inte på datorn.' }
}
if (-not $Profil) { $Profil = Join-Path $env:LOCALAPPDATA 'PreV\edge' }

# The main process of the Edge that runs with our own profile folder. The user's other Edge windows never match.
$monster = '--user-data-dir="?' + [regex]::Escape($Profil) + '\\?"?(\s|$)'
function Hitta-Processer {
  @(Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" -Property ProcessId, CommandLine |
    Where-Object { $_.CommandLine -and $_.CommandLine -match $monster -and $_.CommandLine -notmatch '\s--type=' } | ForEach-Object { [int]$_.ProcessId })
}
function Hitta-Fonster($ids) {
  if (-not $ids.Count) { return $null }
  $f = @([V]::Fonster([int[]]$ids))
  $r = @($f | Where-Object { $_.titel -like "*$Titel*" })[0]
  if (-not $r) { $r = $f[0] }
  return $r
}

# Starts Edge with a window of ours in the right place. Fills in $ids and $tagen. Nothing back when no window came.
$EdgeKomInte = @{ ok = $false; nytt = $false; skarm = 'annan'; fel = 'Edge startade, men inget fönster kom inom 20 sekunder.' }
function Oppna-Ny($skarmar, $val, $fore) {
  if (-not (Test-Path -LiteralPath $Profil)) {
    # Its own mark, so that ta-bort.ps1 never removes a folder that something else has made.
    [void](New-Item -ItemType Directory -Force -Path $Profil)
    [IO.File]::WriteAllText((Join-Path $Profil 'prev-profil.txt'), 'PreV')
    # a new profile: no welcome page, no sign-in with the Windows account, no sidebar
    [void](New-Item -ItemType Directory -Force -Path (Join-Path $Profil 'Default'))
    $pref = '{"browser":{"has_seen_welcome_page":true,"show_hub_apps_tower":false},"signin":{"allowed":false,"allowed_on_next_startup":false},"fre":{"has_user_seen_fre":true},"credentials_enable_service":false}'
    [IO.File]::WriteAllText((Join-Path $Profil 'Default\Preferences'), $pref)
  }
  $argument = "--app=`"$Url`" --user-data-dir=`"$Profil`" --no-first-run --no-default-browser-check --disable-sync " +
    '--disable-background-mode --hide-crash-restore-bubble --disable-features=msImplicitSignin,msEdgeSidebarV2,Translate'
  $nyPid = [V]::Starta($Edge, $argument, $false)
  $script:ids = @($script:ids + $nyPid | Select-Object -Unique)
  $f = $null
  $slut = [DateTime]::Now.AddSeconds(20)
  while (-not $f -and [DateTime]::Now -lt $slut) {
    $script:tagen += [V]::Vakta($fore, [int[]]$script:ids, 60)
    $f = Hitta-Fonster $script:ids
  }
  if (-not $f) { return $null }
  $mal = @($skarmar | Where-Object { $_.namn -eq $val.namn })[0]
  [V]::Nytt($f.h, $mal)
  $f
}
# What the caller gets to know about a window that is there.
function Beskriv($f, $ids, $skarmar, $val) {
  @{ ok = $true; nytt = $false; skarm = $(if ($val.laptop -and [V]::SkarmFor($f.h, $skarmar) -eq $val.namn) { 'laptop' } else { 'annan' })
    pid = $ids[0]; hwnd = $f.h.ToInt64(); plats = [V]::Plats($f.h); varMinimerat = $f.min }
}

# The helper: a script that stays. Starting PowerShell, compiling the code above and asking for the processes takes more than a second, and that is
# done here once. It holds a request to the server open and gets one line per order: {"id":1,"vaxla":true}. An empty line is a sign of life.
if ($Hjalpare) {
  $port = ([Uri]$Url).Port
  $ensam = New-Object System.Threading.Mutex $false, "Local\PreV-hjalpare-$port"
  try { if (-not $ensam.WaitOne(15000)) { exit 0 } } catch [System.Threading.AbandonedMutexException] { }
  $las = New-Object System.Threading.Mutex $false, 'Local\PreV-fonster'
  [Net.ServicePointManager]::Expect100Continue = $false
  $nyckel = [IO.File]::ReadAllText($Nyckelfil).Trim()
  function Fraga($vag, $ms) {
    $r = [Net.WebRequest]::Create("$($Url.TrimEnd('/'))$vag")
    $r.Proxy = $null; $r.Timeout = 5000; $r.ReadWriteTimeout = $ms
    $r.Headers['X-Nyckel'] = $nyckel; $r.Headers['X-PreV'] = '1'
    $r
  }
  function Skicka($o) {
    $r = Fraga '/api/hjalpare' 5000
    $r.Method = 'POST'; $r.ContentType = 'application/json'
    $b = [Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -InputObject $o -Compress -Depth 5))
    $s = $r.GetRequestStream(); $s.Write($b, 0, $b.Length); $s.Close()
    $svar = $r.GetResponse()
    try { ConvertFrom-Json (New-Object IO.StreamReader $svar.GetResponseStream()).ReadToEnd() } finally { $svar.Close() }
  }
  function Skicka-Svar($id, $o) { [void](Skicka @{ id = $id; svar = $o }) }
  $kopplingar = @(Las-Kopplingar)
  $ids = @(Hitta-Processer)
  $tagen = 0
  $sist = [DateTime]::Now   # when the window was last there
  # Looks for the process anew only when the window is not among the ones known: that question is the slow one.
  function Mitt-Fonster {
    $f = Hitta-Fonster $script:ids
    if (-not $f) { $script:ids = @(Hitta-Processer); $f = Hitta-Fonster $script:ids }
    if ($f) { $script:sist = [DateTime]::Now }
    $f
  }
  # Asked every few seconds, so without the slow question. A process that has no window any more is forgotten: Windows may give its number to another.
  function Behovs {
    if (Hitta-Fonster $script:ids) { $script:sist = [DateTime]::Now } else { $script:ids = @() }
    ([DateTime]::Now - $script:sist).TotalMinutes -lt 30
  }
  $f = Mitt-Fonster
  if ($f) { [void][V]::Syns($f.h) }   # the first call of everything is slow
  while (Behovs) {
    try {
      $lasare = New-Object IO.StreamReader (Fraga "/api/hjalpare?v=$Version" 15000).GetResponse().GetResponseStream()
      while ($null -ne ($rad = $lasare.ReadLine())) {
        if (-not $rad) { if (-not (Behovs) -and (Skicka @{ slut = $true }).ok) { exit 0 }; continue }   # an order may be on its way: the server decides
        $order = ConvertFrom-Json $rad
        $fick = $true
        try { $fick = $las.WaitOne(3000) } catch [System.Threading.AbandonedMutexException] { }
        if (-not $fick) { Skicka-Svar $order.id @{ ok = $false; fel = 'En annan chatt håller på att öppna fönstret.' }; continue }
        try {
          $f = Mitt-Fonster
          $fore = [V]::Forgrund()
          [V]::Las($true)
          if (-not $f) {
            $skarmar = [V]::Skarmar(); $kopplingar = @(Las-Kopplingar)
            $val = Valj-Skarm $skarmar $kopplingar
            $f = Oppna-Ny $skarmar $val $fore
            if (-not $f) { Skicka-Svar $order.id $EdgeKomInte; continue }
            $o = Beskriv $f $ids $skarmar $val; $o.nytt = $true
            Skicka-Svar $order.id $o
            [void][V]::Vakta($fore, [int[]]$ids, 1200)
          } elseif ($order.vaxla -and [V]::Syns($f.h)) {
            [V]::Minimera($f.h)
            Skicka-Svar $order.id @{ ok = $true; nytt = $false; minimerat = $true; skarm = 'annan'; pid = $ids[0]; hwnd = $f.h.ToInt64() }
          } else {
            $skarmar = [V]::Skarmar()
            [V]::Befintligt($f.h, $skarmar, $fore, [bool]$order.vaxla)
            Skicka-Svar $order.id (Beskriv $f $ids $skarmar (Valj-Skarm $skarmar $kopplingar))
            [void][V]::Vakta($fore, [int[]]$ids, 300)
          }
        } finally { [V]::Las($false); $las.ReleaseMutex() }
      }
    } catch {
      $e = $_.Exception
      while ($e -and $e -isnot [Net.WebException]) { $e = $e.InnerException }
      if ($e.Response -and [int]$e.Response.StatusCode -in 403, 409) { exit 0 }   # a newer PreV, or another helper: this one is not wanted
      if (-not $e.Response -and -not (Hitta-Fonster $ids)) { exit 0 }   # neither server nor window: PreV is off
    } finally { if ($lasare) { $lasare.Dispose(); $lasare = $null } }
    Start-Sleep -Milliseconds 1000
  }
  exit 0
}
function Lamna-Hjalpare {
  if (-not $Nyckelfil -or -not $Version) { return }
  try {
    $a = "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Hjalpare -Url `"$Url`" -Titel `"$Titel`" -Profil `"$Profil`" -Edge `"$Edge`" -Nyckelfil `"$Nyckelfil`" -Version $Version"
    [void][V]::Starta((Join-Path $PSHOME 'powershell.exe'), $a, $true)
  } catch { }   # without it everything works, only slower
}

# One at a time: two chats that show something at the same moment must not get a window each.
$las = New-Object System.Threading.Mutex $false, 'Local\PreV-fonster'
$fick = $true
try { $fick = $las.WaitOne(30000) } catch [System.Threading.AbandonedMutexException] { }
if (-not $fick) { Svara @{ ok = $false; nytt = $false; skarm = 'annan'; fel = 'En annan chatt håller på att öppna fönstret.' } }

$fore = [V]::Forgrund()
[V]::Las($true)
$ids = @(Hitta-Processer)
$f = Hitta-Fonster $ids
if ($Vaxla -and $f -and [V]::Syns($f.h)) {
  [V]::Minimera($f.h)
  [V]::Las($false)
  $las.ReleaseMutex()
  Lamna-Hjalpare
  Svara @{ ok = $true; nytt = $false; minimerat = $true; skarm = 'annan'; pid = $ids[0]; hwnd = $f.h.ToInt64() }
}
$val = Valj-Skarm $skarmar @(Las-Kopplingar)
$nytt = -not $f
$tagen = 0
if ($nytt) {
  $f = Oppna-Ny $skarmar $val $fore
  if (-not $f) { [V]::Las($false); $las.ReleaseMutex(); Svara $EdgeKomInte }
} else {
  [V]::Befintligt($f.h, $skarmar, $fore, [bool]$Vaxla)
}
$tagen += [V]::Vakta($fore, [int[]]$ids, $(if ($nytt) { 1200 } else { 200 }))
[V]::Las($false)
$las.ReleaseMutex()
Lamna-Hjalpare
$svar = Beskriv $f $ids $skarmar $val
$svar.nytt = $nytt; $svar.fokusTaget = $tagen; $svar.fokusFore = $fore.ToInt64(); $svar.fokusEfter = [V]::Forgrund().ToInt64()
Svara $svar
