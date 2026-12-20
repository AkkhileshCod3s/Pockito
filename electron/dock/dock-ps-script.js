// PowerShell + inline C# bridge for the Pockito dock (Windows taskbar
// replacement). Isolated from electron/notch/. Speaks JSON-lines on stdin/stdout
// exactly like the notch bridge but pushes dock-specific events ('shell',
// 'windows', 'pins'). Kept in one JS template literal so it can be written to a
// temp .ps1 and spawned with -ExecutionPolicy Bypass, matching the notch style.
export const DOCK_PS_SCRIPT = `
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}

function Emit($obj) {
  [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress -Depth 8))
}

try { Add-Type -AssemblyName System.Drawing } catch {}

# --- Win32 dock core (P/Invoke) ----------------------------------------------
$script:dockOk = $false
$script:dockReason = ''
try {
  Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Collections.Concurrent;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class PockitoDock {
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int left, top, right, bottom; }

  [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

  [DllImport("user32.dll")]
  public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern void SwitchToThisWindow(IntPtr hWnd, bool fAltTab);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);
  [DllImport("user32.dll")] public static extern int GetWindowTextLength(IntPtr hWnd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);
  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")]
  public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int nIndex);
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")]
  public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint msg, IntPtr wParam, string lParam, uint fuFlags, uint uTimeout, out IntPtr lpdwResult);

  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, uint dwProcessId);
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern bool QueryFullProcessImageName(IntPtr hProcess, int dwFlags, StringBuilder lpExeName, ref int lpdwSize);
  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern bool CloseHandle(IntPtr hObject);

  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct SHFILEINFO {
    public IntPtr hIcon;
    public int iIcon;
    public uint dwAttributes;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string szDisplayName;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 80)] public string szTypeName;
  }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
  public static extern IntPtr SHGetFileInfo(string pszPath, uint dwFileAttributes, ref SHFILEINFO psfi, uint cbFileInfo, uint uFlags);
  [DllImport("user32.dll")] public static extern bool DestroyIcon(IntPtr hIcon);

  [StructLayout(LayoutKind.Sequential)]
  public struct APPBARDATA {
    public uint cbSize;
    public IntPtr hWnd;
    public uint uCallbackMessage;
    public uint uEdge;
    public RECT rc;
    public IntPtr lParam;
  }
  [DllImport("shell32.dll")]
  public static extern uint SHAppBarMessage(uint dwMessage, ref APPBARDATA abd);

  const int GW_OWNER = 4;
  const long WS_EX_TOOLWINDOW = 0x00000080L, WS_EX_APPWINDOW = 0x00040000L;

  // ---- shell hook (live window events + HSHELL_GETMINRECT genie) -------------
  [StructLayout(LayoutKind.Sequential)]
  struct WNDCLASSEX {
    public uint cbSize; public uint style;
    [MarshalAs(UnmanagedType.FunctionPtr)] public WndProc lpfnWndProc;
    public int cbClsExtra, cbWndExtra;
    public IntPtr hInstance, hIcon, hCursor, hbrBackground;
    [MarshalAs(UnmanagedType.LPWStr)] public string lpszMenuName, lpszClassName;
    public IntPtr hIconSm;
  }
  delegate IntPtr WndProc(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern ushort RegisterClassEx(ref WNDCLASSEX wc);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateWindowEx(uint exStyle, string cls, string title, uint style, int x, int y, int w, int h, IntPtr parent, IntPtr menu, IntPtr inst, IntPtr lp);
  [DllImport("user32.dll")] static extern IntPtr DefWindowProc(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] static extern int GetMessage(out MSG msg, IntPtr hWnd, uint min, uint max);
  [DllImport("user32.dll")] static extern bool TranslateMessage(ref MSG msg);
  [DllImport("user32.dll")] static extern IntPtr DispatchMessage(ref MSG msg);
  [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr hwnd; public uint message; public IntPtr wParam; public IntPtr lParam; public uint time; public int x, y; }
  [DllImport("user32.dll")] static extern bool RegisterShellHookWindow(IntPtr hWnd);

  [StructLayout(LayoutKind.Sequential)] struct MINRECT { public int fAnimated; public RECT rect; }

  const uint HSHELL_WINDOWCREATED = 1;
  const uint HSHELL_WINDOWDESTROYED = 2;
  const uint HSHELL_WINDOWACTIVATED = 4;
  const uint HSHELL_GETMINRECT = 5;
  const uint WM_SHELLHOOK = 0x0500;
  static readonly char TAB = (char)9;

  static IntPtr _hookHwnd = IntPtr.Zero;
  static WndProc _hookProc;
  static IntPtr _instance = IntPtr.Zero;
  static Thread _hookThread;
  static readonly ConcurrentDictionary<uint, RECT> _minRects = new ConcurrentDictionary<uint, RECT>();
  public static readonly ConcurrentQueue<string> Events = new ConcurrentQueue<string>();

  static IntPtr HookWndProc(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam) {
    if (msg == WM_SHELLHOOK) {
      // Shell hook model: wParam carries the HSHELL sub-code, lParam the context.
      uint code = (uint)(wParam.ToInt64() & 0xFFFF);
      IntPtr ctx = lParam;
      if (code == HSHELL_GETMINRECT) {
        // Which window is minimizing: prefer the hwnd if encoded in the upper word,
        // else the current foreground window (single minimize happens at a time).
        IntPtr target = (IntPtr)(wParam.ToInt64() >> 16);
        if (target == IntPtr.Zero) target = GetForegroundWindow();
        uint pid; GetWindowThreadProcessId(target, out pid);
        RECT r;
        if (_minRects.TryGetValue(pid, out r) && r.right > r.left && r.bottom > r.top) {
          if (ctx != IntPtr.Zero) {
            var mr = new MINRECT { fAnimated = 1, rect = r };
            Marshal.StructureToPtr(mr, ctx, true);
          }
          return (IntPtr)1;
        }
        return IntPtr.Zero;
      }
      string kind = null;
      if (code == HSHELL_WINDOWCREATED) kind = "created";
      else if (code == HSHELL_WINDOWDESTROYED) kind = "destroyed";
      else if (code == HSHELL_WINDOWACTIVATED) kind = "activated";
      if (kind != null) {
        uint pid; GetWindowThreadProcessId(ctx, out pid);
        string t = "";
        try { var sb = new StringBuilder(200); if (GetWindowText(ctx, sb, 200) > 0) t = sb.ToString(); } catch {}
        t = t.Replace(TAB.ToString(), " ").Replace("\\n", " ").Replace("\\r", " ");
        Events.Enqueue(kind + TAB + ctx.ToInt64().ToString() + TAB + pid.ToString() + TAB + t);
      }
      return IntPtr.Zero;
    }
    return DefWindowProc(hWnd, msg, wParam, lParam);
  }

  public static bool RegisterHook() {
    if (_hookHwnd != IntPtr.Zero) return true;
    try {
      _instance = Marshal.GetHINSTANCE(typeof(PockitoDock).Module);
      _hookProc = new WndProc(HookWndProc);
      var wc = new WNDCLASSEX();
      wc.cbSize = (uint)Marshal.SizeOf(typeof(WNDCLASSEX));
      wc.style = 0;
      wc.lpfnWndProc = _hookProc;
      wc.hInstance = _instance;
      wc.lpszClassName = "PockitoDockHook";
      ushort atom = RegisterClassEx(ref wc);
      if (atom == 0) return false;
      _hookHwnd = CreateWindowEx(0, "PockitoDockHook", "PockitoDockHook", 0, 0, 0, 0, 0, new IntPtr(-3), IntPtr.Zero, _instance, IntPtr.Zero);
      if (_hookHwnd == IntPtr.Zero) return false;
      return RegisterShellHookWindow(_hookHwnd);
    } catch { return false; }
  }

  static void HookLoop() {
    if (_hookHwnd == IntPtr.Zero) return;
    MSG m;
    while (GetMessage(out m, IntPtr.Zero, 0, 0) > 0) {
      TranslateMessage(ref m);
      DispatchMessage(ref m);
    }
  }

  public static bool StartHook() {
    if (!RegisterHook()) return false;
    if (_hookThread != null && _hookThread.IsAlive) return true;
    _hookThread = new Thread(new ThreadStart(HookLoop));
    _hookThread.IsBackground = true;
    _hookThread.SetApartmentState(ApartmentState.STA);
    _hookThread.Start();
    return true;
  }

  public static void SetRects(List<long[]> rects) {
    _minRects.Clear();
    if (rects == null) return;
    foreach (var r in rects) {
      if (r.Length < 5) continue;
      uint pid = (uint)r[0];
      _minRects[pid] = new RECT { left = (int)r[1], top = (int)r[2], right = (int)r[3], bottom = (int)r[4] };
    }
  }

  // ---- tray (taskbar) windows ------------------------------------------------
  public static List<IntPtr> TrayWindows() {
    var list = new List<IntPtr>();
    IntPtr t = FindWindow("Shell_TrayWnd", null);
    if (t != IntPtr.Zero) list.Add(t);
    EnumWindows((hwnd, lp) => {
      var sb = new StringBuilder(256);
      if (GetClassName(hwnd, sb, 256) > 0 && sb.ToString() == "Shell_SecondaryTrayWnd") list.Add(hwnd);
      return true;
    }, IntPtr.Zero);
    return list;
  }

  public static bool AnyTrayVisible() {
    foreach (var h in TrayWindows()) if (IsWindowVisible(h)) return true;
    return false;
  }

  public static void HideTray() {
    foreach (var h in TrayWindows()) {
      try {
        var abd = new APPBARDATA(); abd.cbSize = (uint)Marshal.SizeOf(typeof(APPBARDATA)); abd.hWnd = h; abd.lParam = (IntPtr)1;
        SHAppBarMessage(10 /*ABM_SETSTATE*/, ref abd);
      } catch {}
      try { ShowWindow(h, 0 /*SW_HIDE*/); } catch {}
    }
  }

  public static void WatchTray() {
    foreach (var h in TrayWindows()) {
      if (IsWindowVisible(h)) { try { ShowWindow(h, 0); } catch {} }
    }
  }

  public static int GetTrayState() {
    IntPtr h = FindWindow("Shell_TrayWnd", null);
    if (h == IntPtr.Zero) return 0;
    var abd = new APPBARDATA(); abd.cbSize = (uint)Marshal.SizeOf(typeof(APPBARDATA)); abd.hWnd = h;
    try { return (int)SHAppBarMessage(4 /*ABM_GETSTATE*/, ref abd); } catch { return 0; }
  }

  public static void RestoreTray(int origState) {
    foreach (var h in TrayWindows()) {
      try { ShowWindow(h, 4 /*SW_SHOWNA*/); } catch {}
      try {
        var abd = new APPBARDATA(); abd.cbSize = (uint)Marshal.SizeOf(typeof(APPBARDATA)); abd.hWnd = h;
        abd.lParam = (IntPtr)((origState & 1) != 0 ? 1 : 2);
        SHAppBarMessage(10 /*ABM_SETSTATE*/, ref abd);
      } catch {}
    }
    try {
      // Broadcast WM_SETTINGCHANGE so every app recalculates the work area now
      // (no dead gap where the taskbar used to be).
      EnumWindows((hwnd, lp) => {
        IntPtr x;
        try { SendMessageTimeout(hwnd, 0x001A /*WM_SETTINGCHANGE*/, IntPtr.Zero, "TrayState", 2 /*SMTO_ABORTIFHUNG*/, 200, out x); } catch {}
        return true;
      }, IntPtr.Zero);
    } catch {}
  }

  // ---- window snapshot -------------------------------------------------------
  public class WinItem {
    public long hwnd; public uint pid; public string exe; public string title; public bool min; public bool fg;
  }

  public static List<WinItem> ListWindows() {
    var result = new List<WinItem>();
    IntPtr fgH = GetForegroundWindow();
    EnumWindows((hWnd, lp) => {
      try {
        if (!IsWindowVisible(hWnd)) return true;
        if (GetWindow(hWnd, GW_OWNER) != IntPtr.Zero) return true;
        long ex = GetWindowLongPtr(hWnd, -20 /*GWL_EXSTYLE*/).ToInt64();
        if ((ex & WS_EX_TOOLWINDOW) != 0 && (ex & WS_EX_APPWINDOW) == 0) return true;
        int len = GetWindowTextLength(hWnd);
        if (len <= 0) return true;
        var sb = new StringBuilder(len + 1);
        GetWindowText(hWnd, sb, sb.Capacity);
        uint pid; GetWindowThreadProcessId(hWnd, out pid);
        result.Add(new WinItem {
          hwnd = hWnd.ToInt64(), pid = pid, exe = ExeForPid(pid), title = sb.ToString(),
          min = IsIconic(hWnd), fg = (hWnd == fgH)
        });
      } catch {}
      return true;
    }, IntPtr.Zero);
    return result;
  }

  public static string ExeForPid(uint pid) {
    if (pid == 0) return null;
    IntPtr h = OpenProcess(0x1000 /*PROCESS_QUERY_LIMITED_INFORMATION*/, false, pid);
    if (h == IntPtr.Zero) return null;
    try {
      var sb = new StringBuilder(1024); int size = sb.Capacity;
      if (QueryFullProcessImageName(h, 0, sb, ref size)) return sb.ToString();
      return null;
    } catch { return null; } finally { CloseHandle(h); }
  }

  public static void ActivateWindow(IntPtr hWnd) {
    if (IsIconic(hWnd)) ShowWindow(hWnd, 9 /*SW_RESTORE*/);
    try { SwitchToThisWindow(hWnd, true); } catch { try { SetForegroundWindow(hWnd); } catch {} }
  }
  public static void MinimizeWindow(IntPtr hWnd) { ShowWindow(hWnd, 6 /*SW_MINIMIZE*/); }
  public static void RestoreWindow(IntPtr hWnd) { ShowWindow(hWnd, 9 /*SW_RESTORE*/); try { SwitchToThisWindow(hWnd, true); } catch {} }
  public static IntPtr ForegroundWindow() { return GetForegroundWindow(); }

  public static void WinKey() {
    keybd_event(0x5B, 0, 0, UIntPtr.Zero);
    Thread.Sleep(45);
    keybd_event(0x5B, 0, 2, UIntPtr.Zero);
  }
  public static void WinPlusS() {
    keybd_event(0x5B, 0, 0, UIntPtr.Zero);
    Thread.Sleep(30);
    keybd_event(0x53, 0, 0, UIntPtr.Zero);
    Thread.Sleep(45);
    keybd_event(0x53, 0, 2, UIntPtr.Zero);
    keybd_event(0x5B, 0, 2, UIntPtr.Zero);
  }
  public static void EscKey() {
    keybd_event(0x1B, 0, 0, UIntPtr.Zero);
    Thread.Sleep(30);
    keybd_event(0x1B, 0, 2, UIntPtr.Zero);
  }

  public static void WinPlusA() {
    keybd_event(0x5B, 0, 0, UIntPtr.Zero);
    Thread.Sleep(30);
    keybd_event(0x41, 0, 0, UIntPtr.Zero);
    Thread.Sleep(45);
    keybd_event(0x41, 0, 2, UIntPtr.Zero);
    keybd_event(0x5B, 0, 2, UIntPtr.Zero);
  }

  public static bool AnchorForeground(int x, int y, int w, int h) {
    IntPtr fg = GetForegroundWindow();
    if (fg == IntPtr.Zero) return false;
    return SetWindowPos(fg, IntPtr.Zero, x, y, w, h, 0x0010 /*SWP_NOACTIVATE*/);
  }
}
'@
  $script:dockOk = $true
} catch { $script:dockReason = "$_" }

# --- icon -> base64 PNG (cached per source path) -----------------------------
$script:iconCache = @{}
function IconUrl($path) {
  if ([string]::IsNullOrWhiteSpace($path)) { return $null }
  if ($script:iconCache.ContainsKey($path)) { return $script:iconCache[$path] }
  $url = $null
  try {
    $shi = New-Object PockitoDock+SHFILEINFO
    $cb = [System.Runtime.InteropServices.Marshal]::SizeOf($shi)
    [void][PockitoDock]::SHGetFileInfo($path, 0, [ref]$shi, $cb, 0x110)  # SHGFI_ICON(0x100) | SHGFI_LARGEICON(0x0)
    if ($shi.hIcon -ne [IntPtr]::Zero) {
      $icon = [System.Drawing.Icon]::FromHandle($shi.hIcon)
      $bmp = $icon.ToBitmap()
      $ms = New-Object System.IO.MemoryStream
      $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
      $bytes = $ms.ToArray()
      $ms.Dispose(); $bmp.Dispose(); $icon.Dispose()
      [void][PockitoDock]::DestroyIcon($shi.hIcon)
      if ($bytes.Length -gt 0) { $url = "data:image/png;base64," + [Convert]::ToBase64String($bytes) }
    }
  } catch { $url = $null }
  $script:iconCache[$path] = $url
  return $url
}

# --- pinned-taskbar folder ---------------------------------------------------
function PinFolder {
  return (Join-Path $env:APPDATA 'Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\TaskBar')
}

function ResolveLnkTarget($lnk) {
  $target = $null
  try {
    $sh = New-Object -ComObject WScript.Shell
    $target = $sh.CreateShortcut($lnk).TargetPath
  } catch {}
  return $target
}

function PinsList {
  $dir = PinFolder
  $items = @()
  if (Test-Path $dir) {
    foreach ($f in @(Get-ChildItem -Path $dir -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -in '.lnk', '.url' })) {
      $p = $f.FullName
      $target = $null
      if ($f.Extension -eq '.lnk') { $target = ResolveLnkTarget $p }
      if ([string]::IsNullOrWhiteSpace($target)) { $target = $p }
      $iconPath = $p
      if ($f.Extension -eq '.lnk') { $iconPath = $target }
      $items += @{
        key = $p.ToLowerInvariant()
        name = $f.BaseName
        launch = $p
        target = $target
        iconPath = $iconPath
      }
    }
  }
  return @{ folder = $dir; pins = $items }
}

# --- windows snapshot with lazy icons ----------------------------------------
$script:sentIcon = @{}
function WindowsSnapshot {
  if (-not $script:dockOk) { return @{ ok = $false; windows = @() } }
  $wins = [PockitoDock]::ListWindows()
  $list = @()
  $fgHwnd = 0
  foreach ($w in $wins) {
    $exeKey = if ($w.exe) { $w.exe.ToLowerInvariant() } else { '' }
    $icon = $null
    if ($exeKey -ne '' -and -not $script:sentIcon.ContainsKey($exeKey)) {
      $icon = IconUrl $w.exe
      $script:sentIcon[$exeKey] = $true
    }
    if ($w.fg) { $fgHwnd = $w.hwnd }
    $item = @{ hwnd = $w.hwnd; pid = [int]$w.pid; exe = $w.exe; title = $w.title; min = [bool]$w.min; fg = [bool]$w.fg }
    if ($null -ne $icon) { $item.icon = $icon }
    $list += $item
  }
  return @{ ok = $true; windows = $list; foreground = $fgHwnd }
}

function Handle($req) {
  switch ($req.cmd) {
    'battery:get'     {
      $present = $false; $pct = $null; $charging = $false
      $b = $null
      try { $b = Get-CimInstance -ClassName Win32_Battery -ErrorAction Stop | Select-Object -First 1 } catch { $b = $null }
      if ($null -ne $b) {
        $present = $true
        $pct = [int]$b.EstimatedChargeRemaining
        $charging = ($b.BatteryStatus -eq 2)
      }
      return @{ present = $present; percent = $pct; charging = $charging }
    }
    'taskbar:state'   { return @{ state = [PockitoDock]::GetTrayState(); windows = @([PockitoDock]::TrayWindows()).Count } }
    'taskbar:hide'    { $orig = [PockitoDock]::GetTrayState(); [PockitoDock]::HideTray(); return @{ ok = $true; orig = $orig } }
    'taskbar:watch'   { [PockitoDock]::WatchTray(); return @{ ok = $true; hidden = -not [PockitoDock]::AnyTrayVisible() } }
    'taskbar:restore' { $o = 2; if ($null -ne $req.orig) { $o = [int]$req.orig }; [PockitoDock]::RestoreTray($o); return @{ ok = $true } }
    'hooks:start'     { return @{ ok = [bool]([PockitoDock]::StartHook()) } }
    'hooks:rects'     {
      if ($req.rects -is [array]) {
        $list = New-Object 'System.Collections.Generic.List[long[]]'
        foreach ($r in $req.rects) {
          $rx = [long]$r.x; $ry = [long]$r.y; $rw = [long]$r.w; $rh = [long]$r.h
          $list.Add([long[]]@([long]$r.pid, $rx, $ry, ($rx + $rw), ($ry + $rh)))
        }
        [PockitoDock]::SetRects($list)
      } else { [PockitoDock]::SetRects($null) }
      return @{ ok = $true }
    }
    'windows:list'    { return WindowsSnapshot }
    'icon:get'        { return @{ url = (IconUrl $req.path) } }
    'pins:list'       { return PinsList }
    'app:launch'      {
      if ([string]::IsNullOrWhiteSpace($req.path)) { throw 'Nothing to launch' }
      $p = $req.path
      if ($p -like '*.lnk') { $r = ResolveLnkTarget $p; if ($r -and (Test-Path $r)) { $p = $r } }
      Start-Process -FilePath $p -ErrorAction Stop | Out-Null
      return @{ ok = $true }
    }
    'win:activate'    { [PockitoDock]::ActivateWindow([IntPtr]$req.hwnd); return @{ ok = $true } }
    'win:minimize'    { [PockitoDock]::MinimizeWindow([IntPtr]$req.hwnd); return @{ ok = $true } }
    'win:restore'     { [PockitoDock]::RestoreWindow([IntPtr]$req.hwnd); return @{ ok = $true } }
    'start:toggle'    { [PockitoDock]::WinKey(); return @{ ok = $true } }
    'notif:panel'     { [PockitoDock]::WinPlusA(); return @{ ok = $true } }
    'search:open'     { [PockitoDock]::WinPlusS(); return @{ ok = $true } }
    'flyout:close'    { [PockitoDock]::EscKey(); return @{ ok = $true } }
    'flyout:anchor'   { return @{ ok = [bool]([PockitoDock]::AnchorForeground([int]$req.x, [int]$req.y, [int]$req.w, [int]$req.h)) } }
    'shell:foreground'{ return @{ hwnd = ([PockitoDock]::ForegroundWindow()).ToInt64() } }
    default { throw "Unknown dock command $($req.cmd)" }
  }
}

# --- Main loop ----------------------------------------------------------------
$queue = [System.Collections.Concurrent.BlockingCollection[string]]::new()
$readerPS = [powershell]::Create()
$readerPS.AddScript({
  param($q)
  $r = [Console]::In
  while ($true) {
    $line = $r.ReadLine()
    if ($null -eq $line) { break }
    $q.Add($line)
  }
  $q.Add('__EOF__')
}).AddArgument($queue) | Out-Null
$null = $readerPS.BeginInvoke()

if ($script:dockOk) { try { [void][PockitoDock]::StartHook() } catch { $script:dockReason = "hook: $_" } }

$lastSnap = [DateTime]::MinValue
$lastPinCheck = [DateTime]::MinValue
$script:pinsSig = $null
$snapMs = 1200
$pinCheckMs = 4000

Emit @{
  event = 'ready'
  caps = @{ dock = $script:dockOk }
  reasons = @{ dock = $script:dockReason }
}

while ($true) {
  try {
    $line = $null
    if ($queue.TryTake([ref]$line, 220)) {
      if ($line -eq '__EOF__') { exit }
      if ([string]::IsNullOrWhiteSpace($line)) { continue }
      $req = $null
      try { $req = $line | ConvertFrom-Json } catch { continue }
      try {
        $data = Handle $req
        Emit @{ id = $req.id; ok = $true; data = $data }
      } catch {
        Emit @{ id = $req.id; ok = $false; error = "$_" }
      }
    }

    # Drain shell-hook events; any of them dirty the window snapshot.
    $dirty = $false
    if ($script:dockOk) {
      $ev = $null
      while ([PockitoDock]::Events.TryDequeue([ref]$ev)) {
      $parts = $ev.Split([char]9)
        Emit @{ event = 'shell'; data = @{ type = $parts[0]; hwnd = [long]$parts[1]; pid = [int]$parts[2]; title = $(if ($parts.Count -ge 4) { $parts[3] } else { '' }) } }
        $dirty = $true
      }
    }

    $now = [DateTime]::UtcNow
    if ($script:dockOk -and ($dirty -or ($now - $lastSnap).TotalMilliseconds -ge $snapMs)) {
      $lastSnap = $now
      try { Emit @{ event = 'windows'; data = (WindowsSnapshot) } } catch { Emit @{ event = 'windows'; data = @{ ok = $false; windows = @() } } }
    }

    if (($now - $lastPinCheck).TotalMilliseconds -ge $pinCheckMs) {
      $lastPinCheck = $now
      $folder = PinFolder
      $sig = ''
      if (Test-Path $folder) {
        $sig = (@(Get-ChildItem -Path $folder -File -ErrorAction SilentlyContinue | ForEach-Object { $_.Name }) | Sort-Object) -join ';'
      }
      if ($sig -ne $script:pinsSig) {
        $script:pinsSig = $sig
        try { Emit @{ event = 'pins'; data = (PinsList) } } catch {}
      }
    }
  } catch { Start-Sleep -Milliseconds 150 }
}
`;
