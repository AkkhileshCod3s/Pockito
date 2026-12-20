const ASYNC_HELPERS = `$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}

function Emit($obj) {
  [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress -Depth 6))
}

# --- WinRT async helper -----------------------------------------------------
$script:asTask = $null
$script:asTaskAction = $null
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $script:asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
  })[0]
  $script:asTaskAction = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction'
  })[0]
} catch {}
function Await($op, $type, $timeoutMs = -1) {
  $m = $script:asTask.MakeGenericMethod($type)
  $t = $m.Invoke($null, @($op))
  if (-not $t.Wait([int]$timeoutMs)) { throw "Windows did not respond in time" }
  $t.Result
}
function AwaitAction($op) {
  $t = $script:asTaskAction.Invoke($null, @($op))
  $t.Wait(-1) | Out-Null
}

`;

const RADIO_INIT = `# --- Capability: Wi-Fi / Bluetooth radios (WinRT) -----------------------------
$script:radiosOk = $false; $script:radiosToggleOk = $false; $script:radiosReason = ''; $script:radios = $null
try {
  if ($null -eq $script:asTask) { throw 'WinRT async bridge unavailable' }
  [Windows.Devices.Radios.Radio,Windows.Devices.Radios,ContentType=WindowsRuntime] | Out-Null
  [Windows.Devices.Radios.RadioAccessStatus,Windows.Devices.Radios,ContentType=WindowsRuntime] | Out-Null
  [Windows.Devices.Radios.RadioState,Windows.Devices.Radios,ContentType=WindowsRuntime] | Out-Null
  try {
    $access = Await ([Windows.Devices.Radios.Radio]::RequestAccessAsync()) ([Windows.Devices.Radios.RadioAccessStatus]) 4000
    if ("$access" -eq 'Allowed') { $script:radiosToggleOk = $true }
    else { $script:radiosReason = "Radio toggle access denied ($access)" }
  } catch {
    $script:radiosReason = "$_"
  }
  $script:radios = Await ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]]) 3000
  if ($null -ne $script:radios) { $script:radiosOk = $true }
} catch { $script:radiosReason = "$_" }

`;

const RADIO_FUNCTIONS = `function RadioState($kind) {
  if (-not $script:radiosOk) { return @{ supported = $false; canToggle = $false; on = $false; reason = $script:radiosReason } }
  foreach ($r in $script:radios) {
    if ("$($r.Kind)" -eq $kind) {
      return @{
        supported = $true
        canToggle = ($script:radiosToggleOk -and "$($r.State)" -ne "Disabled")
        on = ("$($r.State)" -eq 'On')
        name = "$($r.Name)"
        reason = $(if ("$($r.State)" -eq "Disabled") { "Radio disabled by Windows or hardware" } elseif (-not $script:radiosToggleOk) { $script:radiosReason } else { $null })
      }
    }
  }
  return @{ supported = $false; canToggle = $false; on = $false; reason = "No $kind radio found on this device" }
}

function DndState {
  $p = 0
  try { $p = [int](Get-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\QuietHours' -Name Profile -ErrorAction Stop).Profile } catch {}
  return @{ supported = $true; on = ($p -ne 0); profile = $p }
}

function SetDnd($on) {
  $qh = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\QuietHours'
  $ns = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings'
  if (-not (Test-Path $qh)) { New-Item -Path $qh -Force | Out-Null }
  if (-not (Test-Path $ns)) { New-Item -Path $ns -Force | Out-Null }
  Set-ItemProperty -Path $qh -Name Profile -Value $(if ($on) { 2 } else { 0 }) -Type DWord
  Set-ItemProperty -Path $ns -Name NOC_GLOBAL_SETTING_TOASTS_ENABLED -Value $(if ($on) { 0 } else { 1 }) -Type DWord
  return DndState
}

`;

const TOGGLE_COMMANDS = `    'toggles:get' {
      return @{
        wifi = RadioState 'WiFi'
        bluetooth = RadioState 'Bluetooth'
        dnd = DndState
        airplane = @{ supported = $false; on = $false; reason = 'Windows exposes no stable airplane-mode API without admin rights' }
      }
    }
    'toggle:set' {
      if ($req.kind -eq 'dnd') { return SetDnd ([bool]$req.on) }
      if ($req.kind -ne 'wifi' -and $req.kind -ne 'bluetooth') { throw "Unsupported toggle $($req.kind)" }
      if (-not $script:radiosOk) { throw $script:radiosReason }
      if (-not $script:radiosToggleOk) { throw $(if ($script:radiosReason) { $script:radiosReason } else { 'Radio control denied by Windows' }) }
      $kind = $(if ($req.kind -eq 'wifi') { 'WiFi' } else { 'Bluetooth' })
      foreach ($r in $script:radios) {
        if ("$($r.Kind)" -eq $kind) {
          $state = $(if ($req.on) { [Windows.Devices.Radios.RadioState]::On } else { [Windows.Devices.Radios.RadioState]::Off })
          $res = Await ($r.SetStateAsync($state)) ([Windows.Devices.Radios.RadioAccessStatus]) 3000
          if ("$res" -ne 'Allowed') { throw "Radio change rejected ($res)" }
          # Allowed means Windows accepted the request. Confirm the hardware transition.
          $until = [DateTime]::UtcNow.AddMilliseconds(1500)
          while ($r.State -ne $state -and [DateTime]::UtcNow -lt $until) {
            Start-Sleep -Milliseconds 50
          }
          if ($r.State -ne $state) { throw "Windows did not confirm the $kind change. Check radio settings." }
          return RadioState $kind
        }
      }
      throw "No $kind radio found"
    }
`;

// Dedicated, blocking stdin reader while Quick Controls is open. No polling or device scans.
export const RADIO_SCRIPT = `
${ASYNC_HELPERS}
${RADIO_INIT}
${RADIO_FUNCTIONS}
function Handle($req) {
  switch ($req.cmd) {
${TOGGLE_COMMANDS}
    default { throw 'Unknown radio command' }
  }
}
Emit @{ event = 'ready' }
while ($null -ne ($line = [Console]::In.ReadLine())) {
  try { $req = $line | ConvertFrom-Json } catch { continue }
  try {
    $data = Handle $req
    Emit @{ id = $req.id; ok = $true; data = $data }
  } catch {
    Emit @{ id = $req.id; ok = $false; error = "$_" }
  }
}
`;

export const PS_SCRIPT = `
${ASYNC_HELPERS}
# --- Capability: media (SMTC via WinRT) --------------------------------------
$script:mediaOk = $false; $script:mediaReason = ''; $script:mgr = $null
try {
  if ($null -eq $script:asTask) { throw 'WinRT async bridge unavailable on this PowerShell version' }
  [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
  [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
  try { [Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null } catch {}
  $script:mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
  if ($null -eq $script:mgr) { throw 'No media session manager' }
  $script:mediaOk = $true
} catch { $script:mediaReason = "$_" }

# --- Capability: master volume (CoreAudio COM via inline C#) -----------------
$script:volOk = $false; $script:volReason = ''
try {
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int RegisterControlChangeNotify(IntPtr n);
  int UnregisterControlChangeNotify(IntPtr n);
  int GetChannelCount(out int c);
  int SetMasterVolumeLevel(float level, Guid ctx);
  int SetMasterVolumeLevelScalar(float level, Guid ctx);
  int GetMasterVolumeLevel(out float level);
  int GetMasterVolumeLevelScalar(out float level);
  int SetChannelVolumeLevel(uint ch, float level, Guid ctx);
  int SetChannelVolumeLevelScalar(uint ch, float level, Guid ctx);
  int GetChannelVolumeLevel(uint ch, out float level);
  int GetChannelVolumeLevelScalar(uint ch, out float level);
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, Guid ctx);
  int GetMute(out bool mute);
  int GetVolumeStepInfo(out uint step, out uint count);
  int VolumeStepUp(Guid ctx);
  int VolumeStepDown(Guid ctx);
  int QueryHardwareSupport(out uint mask);
  int GetVolumeRange(out float min, out float max, out float inc);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  int Activate(ref Guid iid, uint clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
  int OpenPropertyStore(uint access, out IntPtr props);
  int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
  int GetState(out uint state);
}
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  int EnumAudioEndpoints(int dataFlow, uint stateMask, out IntPtr devices);
  int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);
  int GetDevice(string id, out IMMDevice device);
  int RegisterEndpointNotificationCallback(IntPtr cb);
  int UnregisterEndpointNotificationCallback(IntPtr cb);
}
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }
public static class PockitoAudio {
  static IAudioEndpointVolume Vol() {
    var e = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
    IMMDevice dev; Marshal.ThrowExceptionForHR(e.GetDefaultAudioEndpoint(0, 1, out dev));
    var iid = typeof(IAudioEndpointVolume).GUID;
    object o; Marshal.ThrowExceptionForHR(dev.Activate(ref iid, 23, IntPtr.Zero, out o));
    return (IAudioEndpointVolume)o;
  }
  public static float Get() { float v; Marshal.ThrowExceptionForHR(Vol().GetMasterVolumeLevelScalar(out v)); return v; }
  public static bool GetMute() { bool m; Marshal.ThrowExceptionForHR(Vol().GetMute(out m)); return m; }
  public static void Set(float v) { Marshal.ThrowExceptionForHR(Vol().SetMasterVolumeLevelScalar(v, Guid.Empty)); }
  public static void SetMute(bool m) { Marshal.ThrowExceptionForHR(Vol().SetMute(m, Guid.Empty)); }
}
'@
  $script:volOk = $true
} catch { $script:volReason = "$_" }

# --- Capability: System power & battery status (Win32 + WinRT) ----------------
$script:powerWin32Ok = $false
try {
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
[StructLayout(LayoutKind.Sequential)]
public struct POCKITO_SYSTEM_POWER_STATUS {
  public byte ACLineStatus;
  public byte BatteryFlag;
  public byte BatteryLifePercent;
  public byte SystemStatusFlag;
  public int BatteryLifeTime;
  public int BatteryFullLifeTime;
}
public static class PockitoPower {
  [DllImport("kernel32.dll", SetLastError = true)]
  [return: MarshalAs(UnmanagedType.Bool)]
  public static extern bool GetSystemPowerStatus(out POCKITO_SYSTEM_POWER_STATUS s);
}
'@
  $script:powerWin32Ok = $true
} catch {}

$script:powerWinRtOk = $false
try {
  [Windows.System.Power.PowerManager,Windows.System.Power,ContentType=WindowsRuntime] | Out-Null
  [Windows.System.Power.EnergySaverStatus,Windows.System.Power,ContentType=WindowsRuntime] | Out-Null
  $script:powerWinRtOk = $true
} catch {}

$script:prevSaverThreshold = 20

# --- Capability: Wi-Fi native API (wlanapi.dll) -------------------------------
$script:wlanNativeOk = $false
try {
  Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class PockitoWlan {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct WLAN_INTERFACE_INFO {
    public Guid InterfaceGuid;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)]
    public string strInterfaceDescription;
    public int isState;
  }

  [StructLayout(LayoutKind.Sequential)]
  struct DOT11_SSID {
    public uint uSSIDLength;
    [MarshalAs(UnmanagedType.ByValArray, SizeConst = 32)]
    public byte[] ucSSID;
  }

  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct WLAN_AVAILABLE_NETWORK {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)]
    public string strProfileName;
    public DOT11_SSID dot11Ssid;
    public int dot11BssType;
    public uint uNumberOfBssids;
    [MarshalAs(UnmanagedType.Bool)] public bool bNetworkConnectable;
    public uint wlanNotConnectableReason;
    public uint uNumberOfPhyTypes;
    [MarshalAs(UnmanagedType.ByValArray, SizeConst = 8)]
    public int[] dot11PhyTypes;
    [MarshalAs(UnmanagedType.Bool)] public bool bMorePhyTypes;
    public uint wlanSignalQuality;
    [MarshalAs(UnmanagedType.Bool)] public bool bSecurityEnabled;
    public int dot11DefaultAuthAlgorithm;
    public int dot11DefaultCipherAlgorithm;
    public uint dwFlags;
    public uint dwReserved;
  }

  public class NetItem {
    public string Ssid;
    public string Profile;
    public int Signal;
    public bool Secured;
    public string Auth;
    public string Encryption;
    public bool Enterprise;
    public bool Saved;
    public bool Connected;
  }

  public class ScanResult {
    public bool Available;
    public string ConnectedSsid;
    public int? ConnectedSignal;
    public string ConnectedProfile;
    public List<NetItem> Networks = new List<NetItem>();
    public string Error;
  }

  [DllImport("wlanapi.dll")] static extern uint WlanOpenHandle(uint dwClientVersion, IntPtr pReserved, out uint pdwNegotiatedVersion, out IntPtr phClientHandle);
  [DllImport("wlanapi.dll")] static extern uint WlanCloseHandle(IntPtr hClientHandle, IntPtr pReserved);
  [DllImport("wlanapi.dll")] static extern uint WlanEnumInterfaces(IntPtr hClientHandle, IntPtr pReserved, out IntPtr ppInterfaceList);
  [DllImport("wlanapi.dll")] static extern uint WlanScan(IntPtr hClientHandle, ref Guid pInterfaceGuid, IntPtr pDot11Ssid, IntPtr pIeData, IntPtr pReserved);
  [DllImport("wlanapi.dll")] static extern uint WlanGetAvailableNetworkList(IntPtr hClientHandle, ref Guid pInterfaceGuid, uint dwFlags, IntPtr pReserved, out IntPtr ppAvailableNetworkList);
  [DllImport("wlanapi.dll")] static extern uint WlanDisconnect(IntPtr hClientHandle, ref Guid pInterfaceGuid, IntPtr pReserved);
  [DllImport("wlanapi.dll")] static extern void WlanFreeMemory(IntPtr pMemory);

  static string MapAuth(int auth) {
    switch (auth) {
      case 1: return "Open";
      case 2: return "Shared";
      case 3: return "WPA-Enterprise";
      case 4: return "WPA-Personal";
      case 6: return "WPA2-Enterprise";
      case 7: return "WPA2-Personal";
      case 8: return "WPA3-Enterprise";
      case 9: return "WPA3-Personal";
      case 10: return "OWE";
      case 11: return "WPA3-Enterprise";
      default: return auth > 1 ? "WPA2-Personal" : "Open";
    }
  }

  static string MapCipher(int cipher) {
    switch (cipher) {
      case 0: return "None";
      case 1: case 5: return "WEP";
      case 2: return "TKIP";
      case 4: case 6: case 8: case 9: case 10: return "AES";
      default: return "AES";
    }
  }

  public static ScanResult Query(bool triggerScan) {
    var res = new ScanResult();
    IntPtr h = IntPtr.Zero;
    IntPtr ifList = IntPtr.Zero;
    try {
      uint neg;
      uint rc = WlanOpenHandle(2, IntPtr.Zero, out neg, out h);
      if (rc != 0) { res.Error = "WlanOpenHandle failed (" + rc + ")"; return res; }
      rc = WlanEnumInterfaces(h, IntPtr.Zero, out ifList);
      if (rc != 0 || ifList == IntPtr.Zero) { res.Error = "No wireless interface"; return res; }
      int ifCount = Marshal.ReadInt32(ifList, 0);
      if (ifCount <= 0) { res.Error = "No wireless interface"; return res; }
      res.Available = true;
      int ifSize = Marshal.SizeOf(typeof(WLAN_INTERFACE_INFO));
      var guids = new List<Guid>();
      for (int i = 0; i < ifCount; i++) {
        IntPtr ifPtr = new IntPtr(ifList.ToInt64() + 8 + (long)i * ifSize);
        var info = (WLAN_INTERFACE_INFO)Marshal.PtrToStructure(ifPtr, typeof(WLAN_INTERFACE_INFO));
        guids.Add(info.InterfaceGuid);
      }
      if (triggerScan) {
        for (int i = 0; i < guids.Count; i++) {
          Guid g = guids[i];
          WlanScan(h, ref g, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
        }
        System.Threading.Thread.Sleep(1100);
      }
      var bySsid = new Dictionary<string, NetItem>(StringComparer.Ordinal);
      for (int i = 0; i < guids.Count; i++) {
        Guid g = guids[i];
        IntPtr netList = IntPtr.Zero;
        try {
          rc = WlanGetAvailableNetworkList(h, ref g, 0, IntPtr.Zero, out netList);
          if (rc != 0 || netList == IntPtr.Zero) {
            if (rc == 5) res.Error = "Enable Location Services in Windows Settings to scan nearby Wi-Fi networks";
            continue;
          }
          int netCount = Marshal.ReadInt32(netList, 0);
          int netSize = Marshal.SizeOf(typeof(WLAN_AVAILABLE_NETWORK));
          for (int j = 0; j < netCount; j++) {
            IntPtr netPtr = new IntPtr(netList.ToInt64() + 8 + (long)j * netSize);
            var n = (WLAN_AVAILABLE_NETWORK)Marshal.PtrToStructure(netPtr, typeof(WLAN_AVAILABLE_NETWORK));
            if (n.dot11Ssid.uSSIDLength == 0 || n.dot11Ssid.uSSIDLength > 32) continue;
            string ssid = Encoding.UTF8.GetString(n.dot11Ssid.ucSSID, 0, (int)n.dot11Ssid.uSSIDLength);
            if (string.IsNullOrWhiteSpace(ssid)) continue;
            bool isConn = (n.dwFlags & 1u) != 0;
            bool hasProf = (n.dwFlags & 2u) != 0 || !string.IsNullOrEmpty(n.strProfileName);
            int sig = (int)n.wlanSignalQuality;
            string auth = MapAuth(n.dot11DefaultAuthAlgorithm);
            string enc = MapCipher(n.dot11DefaultCipherAlgorithm);
            bool ent = (n.dot11DefaultAuthAlgorithm == 3 || n.dot11DefaultAuthAlgorithm == 6 || n.dot11DefaultAuthAlgorithm == 8 || n.dot11DefaultAuthAlgorithm == 11);
            if (isConn && res.ConnectedSsid == null) {
              res.ConnectedSsid = ssid;
              res.ConnectedSignal = sig;
              res.ConnectedProfile = n.strProfileName;
            }
            NetItem existing;
            if (bySsid.TryGetValue(ssid, out existing)) {
              if (isConn) existing.Connected = true;
              if (hasProf) { existing.Saved = true; if (!string.IsNullOrEmpty(n.strProfileName)) existing.Profile = n.strProfileName; }
              if (sig > existing.Signal) existing.Signal = sig;
            } else {
              bySsid[ssid] = new NetItem {
                Ssid = ssid,
                Profile = n.strProfileName ?? "",
                Signal = sig,
                Secured = n.bSecurityEnabled,
                Auth = auth,
                Encryption = enc,
                Enterprise = ent,
                Saved = hasProf,
                Connected = isConn
              };
            }
          }
        } finally {
          if (netList != IntPtr.Zero) WlanFreeMemory(netList);
        }
      }
      res.Networks.AddRange(bySsid.Values);
    } catch (Exception ex) {
      res.Error = ex.Message;
    } finally {
      if (ifList != IntPtr.Zero) WlanFreeMemory(ifList);
      if (h != IntPtr.Zero) WlanCloseHandle(h, IntPtr.Zero);
    }
    return res;
  }

  public static bool DisconnectAll() {
    IntPtr h = IntPtr.Zero;
    IntPtr ifList = IntPtr.Zero;
    try {
      uint neg;
      if (WlanOpenHandle(2, IntPtr.Zero, out neg, out h) != 0) return false;
      if (WlanEnumInterfaces(h, IntPtr.Zero, out ifList) != 0 || ifList == IntPtr.Zero) return false;
      int ifCount = Marshal.ReadInt32(ifList, 0);
      int ifSize = Marshal.SizeOf(typeof(WLAN_INTERFACE_INFO));
      bool any = false;
      for (int i = 0; i < ifCount; i++) {
        IntPtr ifPtr = new IntPtr(ifList.ToInt64() + 8 + (long)i * ifSize);
        var info = (WLAN_INTERFACE_INFO)Marshal.PtrToStructure(ifPtr, typeof(WLAN_INTERFACE_INFO));
        Guid g = info.InterfaceGuid;
        if (WlanDisconnect(h, ref g, IntPtr.Zero) == 0) any = true;
      }
      return any;
    } catch {
      return false;
    } finally {
      if (ifList != IntPtr.Zero) WlanFreeMemory(ifList);
      if (h != IntPtr.Zero) WlanCloseHandle(h, IntPtr.Zero);
    }
  }
}
'@
  $script:wlanNativeOk = $true
} catch {}

# --- Capability: Bluetooth Win32 helper (bthprops.cpl) ------------------------
$script:btWin32Ok = $false
try {
  Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public static class PockitoBt {
  [StructLayout(LayoutKind.Sequential)]
  public struct SYSTEMTIME {
    public ushort wYear, wMonth, wDayOfWeek, wDay, wHour, wMinute, wSecond, wMilliseconds;
  }

  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct BLUETOOTH_DEVICE_INFO {
    public uint dwSize;
    public ulong Address;
    public uint ulClassofDevice;
    [MarshalAs(UnmanagedType.Bool)] public bool fConnected;
    [MarshalAs(UnmanagedType.Bool)] public bool fRemembered;
    [MarshalAs(UnmanagedType.Bool)] public bool fAuthenticated;
    public SYSTEMTIME stLastSeen;
    public SYSTEMTIME stLastUsed;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 248)]
    public string szName;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct BLUETOOTH_DEVICE_SEARCH_PARAMS {
    public uint dwSize;
    [MarshalAs(UnmanagedType.Bool)] public bool fReturnAuthenticated;
    [MarshalAs(UnmanagedType.Bool)] public bool fReturnRemembered;
    [MarshalAs(UnmanagedType.Bool)] public bool fReturnUnknown;
    [MarshalAs(UnmanagedType.Bool)] public bool fReturnConnected;
    [MarshalAs(UnmanagedType.Bool)] public bool fIssueInquiry;
    public byte cTimeoutMultiplier;
    public IntPtr hRadio;
  }

  [DllImport("bthprops.cpl", SetLastError = true)]
  static extern IntPtr BluetoothFindFirstDevice(ref BLUETOOTH_DEVICE_SEARCH_PARAMS pbtsp, ref BLUETOOTH_DEVICE_INFO pbtdi);

  [DllImport("bthprops.cpl", SetLastError = true)]
  [return: MarshalAs(UnmanagedType.Bool)]
  static extern bool BluetoothFindNextDevice(IntPtr hFind, ref BLUETOOTH_DEVICE_INFO pbtdi);

  [DllImport("bthprops.cpl", SetLastError = true)]
  [return: MarshalAs(UnmanagedType.Bool)]
  static extern bool BluetoothFindDeviceClose(IntPtr hFind);

  [DllImport("bthprops.cpl", SetLastError = true)]
  static extern uint BluetoothEnumerateInstalledServices(IntPtr hRadio, ref BLUETOOTH_DEVICE_INFO pbtdi, ref uint pcServiceInout, [Out] Guid[] pGuidServices);

  [DllImport("bthprops.cpl", SetLastError = true)]
  static extern uint BluetoothSetServiceState(IntPtr hRadio, ref BLUETOOTH_DEVICE_INFO pbtdi, ref Guid pGuidService, uint dwServiceFlags);

  public static List<BLUETOOTH_DEVICE_INFO> ListDevices(bool scan) {
    var list = new List<BLUETOOTH_DEVICE_INFO>();
    var sp = new BLUETOOTH_DEVICE_SEARCH_PARAMS {
      dwSize = (uint)Marshal.SizeOf(typeof(BLUETOOTH_DEVICE_SEARCH_PARAMS)),
      fReturnAuthenticated = true,
      fReturnRemembered = true,
      fReturnUnknown = scan,
      fReturnConnected = true,
      fIssueInquiry = scan,
      cTimeoutMultiplier = (byte)(scan ? 3 : 0),
      hRadio = IntPtr.Zero
    };
    var info = new BLUETOOTH_DEVICE_INFO {
      dwSize = (uint)Marshal.SizeOf(typeof(BLUETOOTH_DEVICE_INFO))
    };
    IntPtr h = BluetoothFindFirstDevice(ref sp, ref info);
    if (h == IntPtr.Zero) return list;
    try {
      do {
        list.Add(info);
        info = new BLUETOOTH_DEVICE_INFO {
          dwSize = (uint)Marshal.SizeOf(typeof(BLUETOOTH_DEVICE_INFO))
        };
      } while (BluetoothFindNextDevice(h, ref info));
    } finally {
      BluetoothFindDeviceClose(h);
    }
    return list;
  }

  static readonly Guid[] FallbackServices = new Guid[] {
    new Guid("0000110b-0000-1000-8000-00805f9b34fb"), // AudioSink (A2DP)
    new Guid("0000111e-0000-1000-8000-00805f9b34fb"), // Handsfree (HFP)
    new Guid("00001108-0000-1000-8000-00805f9b34fb"), // Headset (HSP)
    new Guid("00001124-0000-1000-8000-00805f9b34fb"), // HumanInterfaceDevice (HID)
    new Guid("0000110c-0000-1000-8000-00805f9b34fb"), // AVRemoteControlTarget
  };

  public static uint SetDeviceServices(ulong address, bool enable) {
    var info = new BLUETOOTH_DEVICE_INFO {
      dwSize = (uint)Marshal.SizeOf(typeof(BLUETOOTH_DEVICE_INFO)),
      Address = address
    };
    uint count = 32;
    var guids = new Guid[count];
    uint err = BluetoothEnumerateInstalledServices(IntPtr.Zero, ref info, ref count, guids);
    Guid[] toUse;
    if (err == 0 && count > 0) {
      toUse = new Guid[count];
      Array.Copy(guids, toUse, (int)count);
    } else {
      toUse = FallbackServices;
    }
    uint flag = enable ? 1u : 0u;
    uint lastErr = 1168;
    bool anyOk = false;
    foreach (var g in toUse) {
      var svc = g;
      uint r = BluetoothSetServiceState(IntPtr.Zero, ref info, ref svc, flag);
      if (r == 0) anyOk = true;
      else lastErr = r;
    }
    return anyOk ? 0u : lastErr;
  }
}
'@
  $script:btWin32Ok = $true
} catch {}

$script:btWinRtOk = $false
try {
  [Windows.Devices.Enumeration.DeviceInformation,Windows.Devices.Enumeration,ContentType=WindowsRuntime] | Out-Null
  [Windows.Devices.Enumeration.DeviceInformationKind,Windows.Devices.Enumeration,ContentType=WindowsRuntime] | Out-Null
  [Windows.Devices.Bluetooth.BluetoothDevice,Windows.Devices.Bluetooth,ContentType=WindowsRuntime] | Out-Null
  [Windows.Devices.Bluetooth.BluetoothLEDevice,Windows.Devices.Bluetooth,ContentType=WindowsRuntime] | Out-Null
  $script:btWinRtOk = $true
} catch {}

# --- Capability: shell helpers (foreground window, key injection) -----------
$script:shellOk = $false
try {
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class PockitoShell {
  [DllImport("user32.dll")]
  public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")]
  public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  public static uint ForegroundPid() {
    uint pid; GetWindowThreadProcessId(GetForegroundWindow(), out pid); return pid;
  }
  public static void LiveCaptionsChord() {
    keybd_event(0x5B, 0, 0, UIntPtr.Zero);
    keybd_event(0x11, 0, 0, UIntPtr.Zero);
    keybd_event(0x4C, 0, 0, UIntPtr.Zero);
    System.Threading.Thread.Sleep(60);
    keybd_event(0x4C, 0, 2, UIntPtr.Zero);
    keybd_event(0x11, 0, 2, UIntPtr.Zero);
    keybd_event(0x5B, 0, 2, UIntPtr.Zero);
  }
}
'@
  $script:shellOk = $true
} catch {}

$script:drawingOk = $false
try { Add-Type -AssemblyName System.Drawing; $script:drawingOk = $true } catch {}
$script:zipOk = $false
try { Add-Type -AssemblyName System.IO.Compression.FileSystem; $script:zipOk = $true } catch {}

${RADIO_INIT}
# --- Feature helpers ----------------------------------------------------------
$script:thumbKey = ''; $script:thumbData = $null; $script:thumbSent = ''
function MediaThumb($props) {
  $key = "$($props.Title)|$($props.Artist)|$($props.AlbumTitle)"
  if ($key -eq $script:thumbKey) { return $script:thumbData }
  $script:thumbKey = $key
  $script:thumbData = $null
  try {
    $ref = $props.Thumbnail
    if ($null -ne $ref) {
      $ras = Await ($ref.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
      $net = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($ras)
      $ms = New-Object System.IO.MemoryStream
      $net.CopyTo($ms)
      $bytes = $ms.ToArray()
      $net.Dispose(); $ms.Dispose(); $ras.Dispose()
      if ($bytes.Length -gt 0 -and $bytes.Length -lt 800000) {
        $mime = 'image/jpeg'
        if ($bytes.Length -ge 4 -and $bytes[0] -eq 0x89 -and $bytes[1] -eq 0x50 -and $bytes[2] -eq 0x4E -and $bytes[3] -eq 0x47) { $mime = 'image/png' }
        elseif ($bytes.Length -ge 3 -and $bytes[0] -eq 0x47 -and $bytes[1] -eq 0x49 -and $bytes[2] -eq 0x46) { $mime = 'image/gif' }
        elseif ($bytes.Length -ge 12 -and $bytes[0] -eq 0x52 -and $bytes[1] -eq 0x49 -and $bytes[2] -eq 0x46 -and $bytes[3] -eq 0x46) { $mime = 'image/webp' }
        $script:thumbData = "data:$mime;base64," + [Convert]::ToBase64String($bytes)
      }
    }
  } catch {}
  return $script:thumbData
}

function MediaState {
  $s = $script:mgr.GetCurrentSession()
  if ($null -eq $s) { return @{ session = $false } }
  $props = Await $s.TryGetMediaPropertiesAsync() ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
  $pb = $s.GetPlaybackInfo()
  $tl = $s.GetTimelineProperties()
  $null = MediaThumb $props
  $thumb = $null
  if ($script:thumbKey -ne $script:thumbSent) {
    $thumb = $script:thumbData
    $script:thumbSent = $script:thumbKey
  }
  $startSec = $tl.StartTime.TotalSeconds
  $endSec = $tl.EndTime.TotalSeconds
  $durSec = [Math]::Max(0, $endSec - $startSec)
  return @{
    session = $true
    title = "$($props.Title)"
    artist = "$($props.Artist)"
    album = "$($props.AlbumTitle)"
    thumb = $thumb
    status = "$($pb.PlaybackStatus)"
    position = $tl.Position.TotalSeconds
    start = $startSec
    end = $endSec
    duration = $durSec
    canPlay = $pb.Controls.IsPlayEnabled
    canPause = $pb.Controls.IsPauseEnabled
    canNext = $pb.Controls.IsNextEnabled
    canPrev = $pb.Controls.IsPreviousEnabled
    canSeek = $pb.Controls.IsPlaybackPositionEnabled
    source = "$($s.SourceAppUserModelId)"
  }
}

function VolumeState {
  return @{ value = [PockitoAudio]::Get(); muted = [PockitoAudio]::GetMute() }
}

${RADIO_FUNCTIONS}
function GetSaverFlag {
  $saverOn = $false
  $saverStatus = 'Unknown'
  if ($script:powerWinRtOk) {
    try {
      $st = [Windows.System.Power.PowerManager]::EnergySaverStatus
      $saverStatus = "$st"
      if ($saverStatus -eq 'On') { $saverOn = $true }
    } catch {}
  }
  if ($script:powerWin32Ok) {
    try {
      $sp = New-Object POCKITO_SYSTEM_POWER_STATUS
      if ([PockitoPower]::GetSystemPowerStatus([ref]$sp)) {
        if ($sp.SystemStatusFlag -eq 1) { $saverOn = $true }
      }
    } catch {}
  }
  return @{ on = $saverOn; status = $saverStatus }
}

function BatteryState {
  $present = $false; $pct = $null; $charging = $false; $discharging = $false; $rt = $null
  $b = $null
  try { $b = Get-CimInstance -ClassName Win32_Battery -ErrorAction Stop | Select-Object -First 1 } catch { $b = $null }
  if ($null -ne $b) {
    $present = $true
    $pct = [int]$b.EstimatedChargeRemaining
    try {
      $st = Get-CimInstance -Namespace root\\wmi -ClassName BatteryStatus -ErrorAction Stop | Select-Object -First 1
      if ($st) { $charging = [bool]$st.Charging; $discharging = [bool]$st.Discharging }
    } catch {
      $charging = ($b.BatteryStatus -eq 2)
      $discharging = ($b.BatteryStatus -eq 1)
    }
    if ($b.EstimatedRunTime -and $b.EstimatedRunTime -gt 0 -and $b.EstimatedRunTime -lt 100000) { $rt = [int]$b.EstimatedRunTime }
  } elseif ($script:powerWin32Ok) {
    try {
      $sp = New-Object POCKITO_SYSTEM_POWER_STATUS
      if ([PockitoPower]::GetSystemPowerStatus([ref]$sp)) {
        if (($sp.BatteryFlag -band 128) -eq 0 -and $sp.BatteryLifePercent -le 100) {
          $present = $true
          $pct = [int]$sp.BatteryLifePercent
          $charging = ($sp.ACLineStatus -eq 1 -and (($sp.BatteryFlag -band 8) -ne 0 -or $pct -lt 100))
          $discharging = ($sp.ACLineStatus -eq 0)
          if ($sp.BatteryLifeTime -gt 0) { $rt = [int][Math]::Floor($sp.BatteryLifeTime / 60) }
        }
      }
    } catch {}
  }

  if (-not $present) {
    return @{ present = $false; saverOn = $false; saverSupported = $false; saverReason = 'No battery detected (AC power)' }
  }

  $sv = GetSaverFlag
  $saverSupported = $true
  $saverReason = $null
  if ($sv.status -eq 'Disabled' -and -not $sv.on -and $charging) {
    $saverReason = 'May require battery power on this Windows version'
  }
  return @{
    present = $true
    percent = $pct
    charging = $charging
    discharging = $discharging
    minutes = $rt
    saverOn = $sv.on
    saverSupported = $saverSupported
    saverStatus = $sv.status
    saverReason = $saverReason
  }
}

function SetBatterySaver($on) {
  $cur = BatteryState
  if (-not $cur.present) { throw 'No battery detected on this device' }
  $sub = 'de830923-a562-41af-a086-e3a2c6bad2da'
  $setting = 'e69653ca-cf7f-4f05-aa73-cb833fa90ad4'

  # Capture current DC threshold before forcing on so turning off can restore it.
  if ($on) {
    try {
      $q = @(powercfg /qh SCHEME_CURRENT $sub $setting 2>&1)
      foreach ($ln in $q) {
        if ("$ln" -match 'Current DC Power Setting Index:\\s*0x([0-9a-fA-F]+)') {
          $val = [Convert]::ToInt32($Matches[1], 16)
          if ($val -lt 100) { $script:prevSaverThreshold = $val }
        }
      }
    } catch {}
    $target = 100
  } else {
    $target = $script:prevSaverThreshold
    if ($null -eq $target -or $target -ge 100) { $target = 20 }
    if ($cur.percent -le $target) { $target = 0 }
  }

  $out1 = @(powercfg /setdcvalueindex SCHEME_CURRENT $sub $setting $target 2>&1)
  if ($LASTEXITCODE -ne 0) {
    throw ("Could not update battery saver setting: " + ($out1 -join ' '))
  }
  # Also set AC energy saver threshold (supported on Windows 11 24H2+; safe best-effort on older builds)
  try {
    $acVal = $(if ($on) { 100 } else { 0 })
    powercfg /setacvalueindex SCHEME_CURRENT $sub $setting $acVal 2>&1 | Out-Null
  } catch {}
  $out2 = @(powercfg /setactive SCHEME_CURRENT 2>&1)
  if ($LASTEXITCODE -ne 0) {
    throw ("Could not apply power scheme: " + ($out2 -join ' '))
  }
  Start-Sleep -Milliseconds 150
  $next = BatteryState
  if ($on -and -not $next.saverOn) {
    $next.saverNote = $(if ($next.charging -or -not $next.discharging) {
      'Threshold set to 100% — Windows activates battery saver once unplugged'
    } else {
      'Windows did not enter battery saver mode'
    })
  }
  return $next
}

# --- Wi-Fi helpers ------------------------------------------------------------
function GetWifiInterfaceInfo {
  if ($script:wlanNativeOk) {
    try {
      $q = [PockitoWlan]::Query($false)
      if ($q.Available) {
        return @{
          available = $true
          connected = ($null -ne $q.ConnectedSsid)
          ssid = $q.ConnectedSsid
          signal = $q.ConnectedSignal
          profile = $q.ConnectedProfile
          reason = $null
        }
      }
    } catch {}
  }
  $oldErr = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $out = @(netsh wlan show interfaces 2>&1)
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $oldErr
  }
  $text = ($out | ForEach-Object { "$_" }) -join "\`n"
  if ($code -ne 0 -or $text -match 'not found|no wireless interface|wlansvc|is not running') {
    return @{ available = $false; connected = $false; ssid = $null; signal = $null; reason = $(if ($text) { ($text -split "\`r?\`n" | Where-Object { $_.Trim() } | Select-Object -First 1) } else { 'Wi-Fi service unavailable' }) }
  }
  $curState = ''; $curSsid = $null; $curSig = $null
  $bestSsid = $null; $bestSig = $null; $connected = $false
  foreach ($ln in $out) {
    $s = "$ln"
    if ($s -match '^\\s*Name\\s*:\\s*(.+)$') {
      $curState = ''; $curSsid = $null; $curSig = $null
    } elseif ($s -match '^\\s*State\\s*:\\s*(.+)$') {
      $curState = $Matches[1].Trim().ToLowerInvariant()
      if ($curState -eq 'connected') { $connected = $true }
    } elseif ($s -match '^\\s*SSID\\s*:\\s*(.+)$') {
      $val = $Matches[1].Trim()
      if ($curState -eq 'connected' -and $val) { $curSsid = $val; $bestSsid = $val }
    } elseif ($s -match '^\\s*Signal\\s*:\\s*(\\d+)%') {
      $val = [int]$Matches[1]
      if ($curState -eq 'connected') { $curSig = $val; $bestSig = $val }
    }
  }
  return @{ available = $true; connected = $connected; ssid = $bestSsid; signal = $bestSig; reason = $null }
}

function GetSavedWifiProfiles {
  $profiles = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::Ordinal)
  $oldErr = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $out = @(netsh wlan show profiles 2>&1)
    foreach ($ln in $out) {
      if ("$ln" -match '^\\s*All User Profile\\s*:\\s*(.+)$') {
        $name = $Matches[1]
        if (-not [string]::IsNullOrWhiteSpace($name)) { $profiles.Add($name.TrimEnd("\`r")) | Out-Null }
      }
    }
  } catch {} finally {
    $ErrorActionPreference = $oldErr
  }
  return $profiles
}

function NetworkState {
  $online = $false
  try { $online = [System.Net.NetworkInformation.NetworkInterface]::GetIsNetworkConnected() } catch {}
  $wifi = GetWifiInterfaceInfo
  $eth = $false
  try {
    $eth = @([System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Where-Object {
      $_.OperationalStatus -eq [System.Net.NetworkInformation.OperationalStatus]::Up -and
      $_.NetworkInterfaceType -in @(
        [System.Net.NetworkInformation.NetworkInterfaceType]::Ethernet,
        [System.Net.NetworkInformation.NetworkInterfaceType]::GigabitEthernet,
        [System.Net.NetworkInformation.NetworkInterfaceType]::FastEthernetT,
        [System.Net.NetworkInformation.NetworkInterfaceType]::FastEthernetFx
      ) -and
      $_.Description -notmatch 'Virtual|Hyper-V|Bluetooth|Loopback|TAP|VPN|WAN Miniport|Wi-Fi|Wireless|802\\.11' -and
      $_.Name -notmatch 'vEthernet|Loopback|Bluetooth|Wi-Fi'
    }).Count -gt 0
  } catch {}
  if ($wifi.ssid -or $eth) { $online = $true }
  return @{
    online = $online
    ssid = $wifi.ssid
    signal = $wifi.signal
    ethernet = $eth
    wifiAvailable = $wifi.available
    wifiReason = $wifi.reason
  }
}

function WifiScan {
  $radio = RadioState 'WiFi'
  if (-not $radio.supported) {
    return @{ supported = $false; radioOn = $false; connectedSsid = $null; networks = @(); reason = $radio.reason }
  }
  if (-not $radio.on) {
    return @{ supported = $true; radioOn = $false; connectedSsid = $null; networks = @(); reason = 'Wi-Fi is turned off' }
  }

  # Primary path: native wlanapi.dll (structured UTF-8 SSIDs, signal, auth, saved profile flags)
  if ($script:wlanNativeOk) {
    try {
      $q = [PockitoWlan]::Query($true)
      if ($q.Available) {
        if ($q.Networks.Count -gt 0) {
          $items = @()
          foreach ($n in $q.Networks) {
            $items += @{
              ssid = $n.Ssid
              profile = $n.Profile
              signal = [int]$n.Signal
              auth = $n.Auth
              encryption = $n.Encryption
              secured = [bool]$n.Secured
              enterprise = [bool]$n.Enterprise
              saved = [bool]$n.Saved
              connected = [bool]$n.Connected
            }
          }
          $sorted = @($items | Sort-Object -Property @{ Expression = { if ($_.connected) { 0 } elseif ($_.saved) { 1 } else { 2 } } }, @{ Expression = { -$_.signal } }, @{ Expression = { $_.ssid } })
          return @{ supported = $true; radioOn = $true; connectedSsid = $q.ConnectedSsid; networks = $sorted }
        }
        if ($q.Error -and $q.Error -match 'Location Services') {
          return @{ supported = $false; radioOn = $true; connectedSsid = $q.ConnectedSsid; networks = @(); reason = $q.Error }
        }
      }
    } catch {}
  }

  $iface = GetWifiInterfaceInfo
  if (-not $iface.available) {
    return @{ supported = $false; radioOn = $true; connectedSsid = $null; networks = @(); reason = $iface.reason }
  }

  $oldErr = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $out = @(netsh wlan show networks mode=bssid 2>&1)
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $oldErr
  }
  $full = ($out | ForEach-Object { "$_" }) -join "\`n"
  if ($code -ne 0 -or $full -match 'location|Access is denied|not running|no wireless interface') {
    $msg = ($out | ForEach-Object { "$_" } | Where-Object { $_.Trim() } | Select-Object -First 2) -join ' '
    if ($full -match 'location') { $msg = 'Enable Location Services in Windows Settings to scan nearby Wi-Fi networks' }
    if (-not $msg) { $msg = 'Unable to scan Wi-Fi networks' }
    return @{ supported = $false; radioOn = $true; connectedSsid = $iface.ssid; networks = @(); reason = $msg }
  }

  $savedProfiles = GetSavedWifiProfiles
  $map = @{}
  $curSsid = $null; $curAuth = ''; $curEnc = ''; $curSig = $null

  function FlushNet {
    if ($null -eq $curSsid -or [string]::IsNullOrWhiteSpace($curSsid)) { return }
    $sigVal = $(if ($null -ne $curSig) { $curSig } else { 0 })
    $secured = ($curAuth -notmatch '^Open$')
    $enterprise = ($curAuth -match 'Enterprise|802\\.1X')
    if (-not $map.ContainsKey($curSsid) -or $sigVal -gt $map[$curSsid].signal) {
      $map[$curSsid] = @{
        ssid = $curSsid
        profile = $(if ($savedProfiles.Contains($curSsid)) { $curSsid } else { '' })
        signal = $sigVal
        auth = $curAuth
        encryption = $curEnc
        secured = $secured
        enterprise = $enterprise
        saved = $savedProfiles.Contains($curSsid)
        connected = ($iface.ssid -eq $curSsid)
      }
    }
  }

  foreach ($ln in $out) {
    $s = "$ln"
    if ($s -match '^\\s*SSID\\s+\\d+\\s*:\\s*(.*)$') {
      FlushNet
      $curSsid = $Matches[1].TrimEnd("\`r")
      $curAuth = ''; $curEnc = ''; $curSig = $null
    } elseif ($s -match '^\\s*Authentication\\s*:\\s*(.+)$') {
      $curAuth = $Matches[1].Trim()
    } elseif ($s -match '^\\s*Encryption\\s*:\\s*(.+)$') {
      $curEnc = $Matches[1].Trim()
    } elseif ($s -match '^\\s*Signal\\s*:\\s*(\\d+)%') {
      $v = [int]$Matches[1]
      if ($null -eq $curSig -or $v -gt $curSig) { $curSig = $v }
    }
  }
  FlushNet

  if ($iface.ssid -and -not $map.ContainsKey($iface.ssid)) {
    $map[$iface.ssid] = @{
      ssid = $iface.ssid
      profile = $iface.ssid
      signal = $(if ($null -ne $iface.signal) { $iface.signal } else { 100 })
      auth = ''
      encryption = ''
      secured = $true
      enterprise = $false
      saved = $savedProfiles.Contains($iface.ssid)
      connected = $true
    }
  }

  $list = @($map.Values | Sort-Object -Property @{ Expression = { if ($_.connected) { 0 } elseif ($_.saved) { 1 } else { 2 } } }, @{ Expression = { -$_.signal } }, @{ Expression = { $_.ssid } })
  return @{ supported = $true; radioOn = $true; connectedSsid = $iface.ssid; networks = $list }
}

function WifiConnect($ssid, $password, $auth, $encryption) {
  if ([string]::IsNullOrWhiteSpace($ssid)) { throw 'Network name is required' }
  $savedProfiles = GetSavedWifiProfiles
  $hasProfile = $savedProfiles.Contains($ssid)
  $hasPassword = -not [string]::IsNullOrEmpty($password)
  $isEnterprise = ("$auth" -match 'Enterprise|802\\.1X')

  if ($isEnterprise -and -not $hasProfile) {
    return @{ ok = $false; error = 'Enterprise (802.1X) networks must be connected via Windows Settings' }
  }

  if (-not $hasPassword -and -not $hasProfile) {
    $isOpen = ("$auth" -match '^Open$')
    if (-not $isOpen) {
      return @{ ok = $false; needsPassword = $true; error = 'Password required' }
    }
  }

  $oldErr = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $tmpXml = $null
  try {
    if ($hasPassword -or -not $hasProfile) {
      $escSsid = [System.Security.SecurityElement]::Escape($ssid)
      $xmlAuth = 'WPA2PSK'
      $xmlEnc = 'AES'
      $sharedKeyXml = ''
      if ("$auth" -match '^Open$' -and -not $hasPassword) {
        $xmlAuth = 'open'
        $xmlEnc = 'none'
      } else {
        if ("$auth" -match 'WPA3') { $xmlAuth = 'WPA3SAE' }
        elseif ("$auth" -match 'WPA-Personal|^WPA$') { $xmlAuth = 'WPAPSK' }
        if ("$encryption" -match 'TKIP') { $xmlEnc = 'TKIP' }
        $escPass = [System.Security.SecurityElement]::Escape($password)
        $sharedKeyXml = "<sharedKey><keyType>passPhrase</keyType><protected>false</protected><keyMaterial>$escPass</keyMaterial></sharedKey>"
      }
      $xml = @"
<?xml version="1.0"?>
<WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1">
  <name>$escSsid</name>
  <SSIDConfig><SSID><name>$escSsid</name></SSID></SSIDConfig>
  <connectionType>ESS</connectionType>
  <connectionMode>auto</connectionMode>
  <MSM>
    <security>
      <authEncryption>
        <authentication>$xmlAuth</authentication>
        <encryption>$xmlEnc</encryption>
        <useOneX>false</useOneX>
      </authEncryption>
      $sharedKeyXml
    </security>
  </MSM>
</WLANProfile>
"@
      $tmpXml = Join-Path $env:TEMP ("pockito-wlan-" + [Guid]::NewGuid().ToString('N') + ".xml")
      [System.IO.File]::WriteAllText($tmpXml, $xml, (New-Object System.Text.UTF8Encoding($false)))
      $addOut = @(netsh wlan add profile filename="$tmpXml" user=current 2>&1)
      if ($LASTEXITCODE -ne 0) {
        $msg = ($addOut | ForEach-Object { "$_" } | Where-Object { $_.Trim() }) -join ' '
        return @{ ok = $false; error = $(if ($msg) { $msg } else { 'Could not save Wi-Fi profile' }) }
      }
    }

    $connOut = @(netsh wlan connect name="$ssid" ssid="$ssid" 2>&1)
    if ($LASTEXITCODE -ne 0) {
      $msg = ($connOut | ForEach-Object { "$_" } | Where-Object { $_.Trim() }) -join ' '
      return @{ ok = $false; needsPassword = $hasProfile; error = $(if ($msg) { $msg } else { "Could not connect to $ssid" }) }
    }
  } finally {
    $ErrorActionPreference = $oldErr
    if ($tmpXml -and (Test-Path $tmpXml)) { Remove-Item -Path $tmpXml -Force -ErrorAction SilentlyContinue }
  }

  for ($i = 0; $i -lt 8; $i++) {
    Start-Sleep -Milliseconds 500
    $iface = GetWifiInterfaceInfo
    if ($iface.connected -and $iface.ssid -eq $ssid) {
      return @{ ok = $true; connected = $true; network = (NetworkState) }
    }
  }
  $net = NetworkState
  if ($net.ssid -eq $ssid) {
    return @{ ok = $true; connected = $true; network = $net }
  }
  return @{
    ok = $false
    needsPassword = $true
    error = "Couldn't connect to $ssid — check password or signal"
    network = $net
  }
}

function WifiDisconnect {
  if ($script:wlanNativeOk) {
    try { [PockitoWlan]::DisconnectAll() | Out-Null } catch {}
  }
  $oldErr = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    netsh wlan disconnect 2>&1 | Out-Null
  } finally {
    $ErrorActionPreference = $oldErr
  }
  Start-Sleep -Milliseconds 300
  return (NetworkState)
}

# --- Bluetooth helpers --------------------------------------------------------
function FormatBtAddr($addrUlong) {
  if (-not $addrUlong -or $addrUlong -eq 0) { return '' }
  return ([uint64]$addrUlong).ToString('X12')
}

function ParseBtAddr($hex) {
  if ([string]::IsNullOrWhiteSpace($hex)) { return [uint64]0 }
  $clean = ($hex -replace '[^0-9a-fA-F]', '')
  if ($clean.Length -eq 0) { return [uint64]0 }
  return [Convert]::ToUInt64($clean, 16)
}

function ExtractAddrFromId($id) {
  if ("$id" -match '([0-9a-fA-F]{2}(?::[0-9a-fA-F]{2}){5})$') {
    return ($Matches[1] -replace ':', '').ToUpperInvariant()
  }
  return ''
}

function BluetoothList($scan) {
  $radio = RadioState 'Bluetooth'
  if (-not $radio.supported) {
    return @{ supported = $false; radioOn = $false; connectedNames = @(); connectedName = $null; devices = @(); reason = $radio.reason }
  }
  if (-not $radio.on) {
    return @{ supported = $true; radioOn = $false; connectedNames = @(); connectedName = $null; devices = @(); reason = 'Bluetooth is turned off' }
  }

  $byKey = @{}

  if ($script:btWin32Ok) {
    try {
      $win32Devs = [PockitoBt]::ListDevices([bool]$scan)
      foreach ($d in $win32Devs) {
        $addrHex = FormatBtAddr $d.Address
        $name = "$($d.szName)".Trim()
        if (-not $name) { $name = $(if ($addrHex) { "Device $addrHex" } else { 'Bluetooth Device' }) }
        $key = $(if ($addrHex) { $addrHex } else { $name })
        $paired = [bool]($d.fAuthenticated -or $d.fRemembered)
        $byKey[$key] = @{
          id = ''
          address = $addrHex
          name = $name
          paired = $paired
          connected = [bool]$d.fConnected
          kind = 'classic'
        }
      }
    } catch {}
  }

  if ($script:btWinRtOk) {
    try {
      $props = [System.Collections.Generic.List[string]]::new()
      $props.Add('System.Devices.Aep.IsConnected')
      $props.Add('System.Devices.Aep.IsPaired')
      $props.Add('System.Devices.Aep.DeviceAddress')

      # 1. AssociationEndpoint query returns Classic + BLE paired & cached nearby devices with AEP properties
      $aepSelector = 'System.Devices.Aep.ProtocolId:="{e0cbf06c-cd8b-4647-bb8a-263b43f0f974}" OR System.Devices.Aep.ProtocolId:="{bb7bb05e-5972-42b5-94fc-76eaa7084d49}"'
      try {
        $aepDevs = Await ([Windows.Devices.Enumeration.DeviceInformation]::FindAllAsync($aepSelector, $props, [Windows.Devices.Enumeration.DeviceInformationKind]::AssociationEndpoint)) ([Windows.Devices.Enumeration.DeviceInformationCollection])
        foreach ($d in $aepDevs) {
          $name = "$($d.Name)".Trim()
          if (-not $name) { continue }
          $addrHex = ''
          try {
            $rawAddr = $d.Properties['System.Devices.Aep.DeviceAddress']
            if ($rawAddr) { $addrHex = ("$rawAddr" -replace '[^0-9a-fA-F]', '').ToUpperInvariant() }
          } catch {}
          if (-not $addrHex) { $addrHex = ExtractAddrFromId $d.Id }
          $isPaired = [bool]$d.Pairing.IsPaired
          try {
            $propPaired = $d.Properties['System.Devices.Aep.IsPaired']
            if ($null -ne $propPaired -and [bool]$propPaired) { $isPaired = $true }
          } catch {}
          if (-not $scan -and -not $isPaired) { continue }

          $isConn = $false
          try {
            $propConn = $d.Properties['System.Devices.Aep.IsConnected']
            if ($null -ne $propConn) { $isConn = [bool]$propConn }
          } catch {}
          $isBle = ("$($d.Id)" -like 'BluetoothLE#*')
          if (-not $isConn -and $isPaired -and $scan) {
            try {
              if ($isBle) {
                $ble = Await ([Windows.Devices.Bluetooth.BluetoothLEDevice]::FromIdAsync($d.Id)) ([Windows.Devices.Bluetooth.BluetoothLEDevice])
                if ($ble) {
                  if ("$($ble.ConnectionStatus)" -eq 'Connected') { $isConn = $true }
                  if (-not $addrHex -and $ble.BluetoothAddress) { $addrHex = FormatBtAddr $ble.BluetoothAddress }
                }
              } else {
                $bt = Await ([Windows.Devices.Bluetooth.BluetoothDevice]::FromIdAsync($d.Id)) ([Windows.Devices.Bluetooth.BluetoothDevice])
                if ($bt) {
                  if ("$($bt.ConnectionStatus)" -eq 'Connected') { $isConn = $true }
                  if (-not $addrHex -and $bt.BluetoothAddress) { $addrHex = FormatBtAddr $bt.BluetoothAddress }
                }
              }
            } catch {}
          }

          $key = $(if ($addrHex) { $addrHex } else { "$($d.Id)" })
          if ($byKey.ContainsKey($key)) {
            if (-not $byKey[$key].id) { $byKey[$key].id = "$($d.Id)" }
            if ($isConn) { $byKey[$key].connected = $true }
            if ($isPaired) { $byKey[$key].paired = $true }
            if ($isBle) { $byKey[$key].kind = 'ble' }
          } else {
            $byKey[$key] = @{
              id = "$($d.Id)"
              address = $addrHex
              name = $name
              paired = $isPaired
              connected = $isConn
              kind = $(if ($isBle) { 'ble' } else { 'classic' })
            }
          }
        }
      } catch {}

      # 2. Also check standard BluetoothDevice / BluetoothLEDevice paired selectors as fallback
      $selectors = @(
        @{ sel = [Windows.Devices.Bluetooth.BluetoothDevice]::GetDeviceSelectorFromPairingState($true); paired = $true; kind = 'classic' },
        @{ sel = [Windows.Devices.Bluetooth.BluetoothLEDevice]::GetDeviceSelectorFromPairingState($true); paired = $true; kind = 'ble' }
      )
      foreach ($entry in $selectors) {
        try {
          $devs = Await ([Windows.Devices.Enumeration.DeviceInformation]::FindAllAsync($entry.sel, $props)) ([Windows.Devices.Enumeration.DeviceInformationCollection])
          foreach ($d in $devs) {
            $name = "$($d.Name)".Trim()
            if (-not $name) { continue }
            $addrHex = ExtractAddrFromId $d.Id
            $isConn = $false
            if ($scan) {
              try {
                if ($entry.kind -eq 'ble') {
                  $ble = Await ([Windows.Devices.Bluetooth.BluetoothLEDevice]::FromIdAsync($d.Id)) ([Windows.Devices.Bluetooth.BluetoothLEDevice])
                  if ($ble) {
                    if ("$($ble.ConnectionStatus)" -eq 'Connected') { $isConn = $true }
                    if (-not $addrHex -and $ble.BluetoothAddress) { $addrHex = FormatBtAddr $ble.BluetoothAddress }
                  }
                } else {
                  $bt = Await ([Windows.Devices.Bluetooth.BluetoothDevice]::FromIdAsync($d.Id)) ([Windows.Devices.Bluetooth.BluetoothDevice])
                  if ($bt) {
                    if ("$($bt.ConnectionStatus)" -eq 'Connected') { $isConn = $true }
                    if (-not $addrHex -and $bt.BluetoothAddress) { $addrHex = FormatBtAddr $bt.BluetoothAddress }
                  }
                }
              } catch {}
            } else {
              try {
                $propConn = $d.Properties['System.Devices.Aep.IsConnected']
                if ($null -ne $propConn) { $isConn = [bool]$propConn }
              } catch {}
            }
            $key = $(if ($addrHex) { $addrHex } else { "$($d.Id)" })
            if ($byKey.ContainsKey($key)) {
              if (-not $byKey[$key].id) { $byKey[$key].id = "$($d.Id)" }
              if ($isConn) { $byKey[$key].connected = $true }
              $byKey[$key].paired = $true
            } else {
              $byKey[$key] = @{
                id = "$($d.Id)"
                address = $addrHex
                name = $name
                paired = $true
                connected = $isConn
                kind = $entry.kind
              }
            }
          }
        } catch {}
      }
    } catch {}
  }

  if (-not $script:btWin32Ok -and -not $script:btWinRtOk) {
    return @{ supported = $false; radioOn = $true; connectedNames = @(); connectedName = $null; devices = @(); reason = 'Bluetooth device API unavailable on this Windows build' }
  }

  $list = @($byKey.Values | Sort-Object -Property @{ Expression = { if ($_.connected) { 0 } elseif ($_.paired) { 1 } else { 2 } } }, @{ Expression = { $_.name } })
  $connectedNames = @($list | Where-Object { $_.connected } | ForEach-Object { $_.name } | Select-Object -Unique)
  return @{
    supported = $true
    radioOn = $true
    connectedNames = $connectedNames
    connectedName = $(if ($connectedNames.Count -gt 0) { $connectedNames[0] } else { $null })
    devices = $list
  }
}

function BluetoothState {
  $res = BluetoothList $false
  return @{
    supported = $res.supported
    radioOn = $res.radioOn
    connectedNames = $res.connectedNames
    connectedName = $res.connectedName
    reason = $res.reason
  }
}

function BluetoothConnect($id, $address, $paired) {
  $radio = RadioState 'Bluetooth'
  if (-not $radio.supported) { throw $radio.reason }
  if (-not $radio.on) { throw 'Turn on Bluetooth first' }

  if (-not $paired) {
    if (-not $script:btWinRtOk -or [string]::IsNullOrWhiteSpace($id)) {
      throw 'This device must be paired in Windows Settings first'
    }
    $di = Await ([Windows.Devices.Enumeration.DeviceInformation]::CreateFromIdAsync($id)) ([Windows.Devices.Enumeration.DeviceInformation])
    if ($null -eq $di) { throw 'Device not found' }
    if (-not $di.Pairing.IsPaired) {
      if (-not $di.Pairing.CanPair) { throw 'This device cannot be paired directly' }
      $pr = Await ($di.Pairing.PairAsync()) ([Windows.Devices.Enumeration.DevicePairingResult])
      if ("$($pr.Status)" -ne 'Paired' -and "$($pr.Status)" -ne 'AlreadyPaired') {
        throw "Pairing failed ($($pr.Status)) — try pairing in Windows Bluetooth Settings"
      }
    }
  }

  $addrNum = ParseBtAddr $address
  if ($addrNum -eq 0 -and $id) { $addrNum = ParseBtAddr (ExtractAddrFromId $id) }
  if ($script:btWin32Ok -and $addrNum -gt 0 -and "$id" -notlike 'BluetoothLE#*') {
    $rc = [PockitoBt]::SetDeviceServices($addrNum, $true)
    Start-Sleep -Milliseconds 600
    $list = BluetoothList $false
    $matched = $list.devices | Where-Object { ($address -and $_.address -eq $address) -or ($id -and $_.id -eq $id) } | Select-Object -First 1
    if ($matched -and $matched.connected) {
      return @{ ok = $true; connected = $true; bluetooth = $list }
    }
    if ($rc -eq 0) {
      return @{ ok = $true; connected = [bool]$matched.connected; bluetooth = $list }
    }
    return @{ ok = $false; error = "Device did not respond (ensure it is powered on and in range)"; bluetooth = $list }
  }

  if ($script:btWinRtOk -and -not [string]::IsNullOrWhiteSpace($id) -and "$id" -like 'BluetoothLE#*') {
    try {
      $ble = Await ([Windows.Devices.Bluetooth.BluetoothLEDevice]::FromIdAsync($id)) ([Windows.Devices.Bluetooth.BluetoothLEDevice])
      if ($ble) {
        try {
          [Windows.Devices.Bluetooth.GenericAttributeProfile.GattDeviceServicesResult,Windows.Devices.Bluetooth,ContentType=WindowsRuntime] | Out-Null
          $gatt = Await ($ble.GetGattServicesAsync()) ([Windows.Devices.Bluetooth.GenericAttributeProfile.GattDeviceServicesResult])
        } catch {}
        Start-Sleep -Milliseconds 400
        $list = BluetoothList $false
        $matched = $list.devices | Where-Object { ($id -and $_.id -eq $id) -or ($address -and $_.address -eq $address) } | Select-Object -First 1
        if ($matched -and $matched.connected) {
          return @{ ok = $true; connected = $true; bluetooth = $list }
        }
      }
    } catch {}
  }

  $list = BluetoothList $false
  return @{ ok = $false; error = 'Device did not respond — ensure it is powered on and in range'; bluetooth = $list }
}

function BluetoothDisconnect($id, $address) {
  $addrNum = ParseBtAddr $address
  if ($addrNum -eq 0 -and $id) { $addrNum = ParseBtAddr (ExtractAddrFromId $id) }
  if ($script:btWin32Ok -and $addrNum -gt 0) {
    [PockitoBt]::SetDeviceServices($addrNum, $false) | Out-Null
    Start-Sleep -Milliseconds 400
    $list = BluetoothList $false
    return @{ ok = $true; bluetooth = $list }
  }
  return @{ ok = $false; error = 'Disconnect unavailable for this device' }
}

function DisksState {
  $list = @()
  $disks = Get-CimInstance -ClassName Win32_LogicalDisk -Filter "DriveType=3" -ErrorAction Stop
  foreach ($d in $disks) {
    $list += @{
      drive = "$($d.DeviceID)"
      label = "$($d.VolumeName)"
      size = [long]$d.Size
      free = [long]$d.FreeSpace
    }
  }
  return @{ drives = $list }
}

function BrightnessState {
  try {
    $b = Get-CimInstance -Namespace root\\wmi -ClassName WmiMonitorBrightness -ErrorAction Stop | Select-Object -First 1
    if ($null -eq $b) { throw 'No monitor brightness interface' }
    return @{ supported = $true; value = [int]$b.CurrentBrightness }
  } catch {
    return @{ supported = $false; value = 50; reason = 'Brightness control is not exposed by this display (common on desktop monitors)' }
  }
}

function SetBrightness($value) {
  $v = [int][Math]::Max(0, [Math]::Min(100, $value))
  $m = Get-CimInstance -Namespace root\\wmi -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop | Select-Object -First 1
  if ($null -eq $m) { throw 'No monitor brightness interface' }
  Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{ Timeout = 1; Brightness = [byte]$v } | Out-Null
  return BrightnessState
}

function ForegroundState {
  if (-not $script:shellOk) { throw 'Shell helpers unavailable' }
  $fgPid = [PockitoShell]::ForegroundPid()
  if ($fgPid -eq 0) { return @{ pid = 0; name = ''; title = '' } }
  $name = ''; $title = ''
  try {
    $p = Get-Process -Id $fgPid -ErrorAction Stop
    $name = "$($p.ProcessName)"
    $title = "$($p.MainWindowTitle)"
  } catch {}
  return @{ pid = [int]$fgPid; name = $name; title = $title }
}

function ProcessNames {
  $names = @(Get-Process | Select-Object -ExpandProperty ProcessName -Unique)
  return @{ names = $names }
}

function ClipboardFiles {
  $paths = @()
  try { $paths = @(Get-Clipboard -Format FileDropList -ErrorAction Stop | ForEach-Object { "$($_.FullName)" }) } catch {}
  return @{ paths = $paths }
}

function Handle($req) {
  switch ($req.cmd) {
    'media:action' {
      if (-not $script:mediaOk) { throw $script:mediaReason }
      $s = $script:mgr.GetCurrentSession()
      if ($null -eq $s) { throw 'No active media session' }
      $op = $null
      switch ($req.action) {
        'toggle' { $op = $s.TryTogglePlayPauseAsync() }
        'play'   { $op = $s.TryPlayAsync() }
        'pause'  { $op = $s.TryPauseAsync() }
        'next'   { $op = $s.TrySkipNextAsync() }
        'prev'   { $op = $s.TrySkipPreviousAsync() }
        'seek'   { $op = $s.TryChangePlaybackPositionAsync([long]$req.ticks) }
        default  { throw "Unknown media action $($req.action)" }
      }
      return @{ done = (Await $op ([bool])) }
    }
    'volume:get'  { if (-not $script:volOk) { throw $script:volReason }; return VolumeState }
    'volume:set'  { if (-not $script:volOk) { throw $script:volReason }; [PockitoAudio]::Set([float]$req.value); return VolumeState }
    'volume:mute' { if (-not $script:volOk) { throw $script:volReason }; $m = $(if ($null -ne $req.muted) { [bool]$req.muted } else { [bool]$req.on }); [PockitoAudio]::SetMute($m); return VolumeState }
${TOGGLE_COMMANDS}
    'battery:get'       { return BatteryState }
    'battery:saver-set' { return SetBatterySaver ([bool]$req.on) }
    'network:get'       { return NetworkState }
    'wifi:scan'         { return WifiScan }
    'wifi:connect'      { return WifiConnect $req.ssid $req.password $req.auth $req.encryption }
    'wifi:disconnect'   { return WifiDisconnect }
    'bt:state'          { return BluetoothState }
    'bt:list'           { return BluetoothList ([bool]$req.scan) }
    'bt:connect'        { return BluetoothConnect "$($req.deviceId)" "$($req.address)" ([bool]$req.paired) }
    'bt:disconnect'     { return BluetoothDisconnect "$($req.deviceId)" "$($req.address)" }
    'disks:get'         { return DisksState }
    'brightness:get'    { return BrightnessState }
    'brightness:set'    { return SetBrightness ([int]$req.value) }
    'foreground:get'    { return ForegroundState }
    'processes:names'   { return ProcessNames }
    'clipboard:files'   { return ClipboardFiles }
    'livecaptions:toggle' {
      if (-not $script:shellOk) { throw 'Shell helpers unavailable' }
      [PockitoShell]::LiveCaptionsChord()
      return @{ done = $true }
    }
    default { throw "Unknown command $($req.cmd)" }
  }
}

# --- Main loop -----------------------------------------------------------------
# Peek() on redirected stdin misses late-arriving data in PS 5.1, so a blocking
# reader runspace feeds a concurrent queue instead.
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
$readerHandle = $readerPS.BeginInvoke()
$lastMedia = [DateTime]::MinValue
Emit @{
  event = 'ready'
  caps = @{ media = $script:mediaOk; volume = $script:volOk; radios = $script:radiosOk; dnd = $true; battery = $true; network = $true; bluetooth = ($script:btWin32Ok -or $script:btWinRtOk); shell = $script:shellOk }
  reasons = @{ media = $script:mediaReason; volume = $script:volReason; radios = $script:radiosReason }
}
while ($true) {
  try {
    $line = $null
    # Wake immediately for commands. Otherwise sleep until the next media sample.
    $waitMs = if ($script:mediaOk) { [int][Math]::Max(0.0, 1000.0 - ([DateTime]::UtcNow - $lastMedia).TotalMilliseconds) } else { -1 }
    if ($queue.TryTake([ref]$line, $waitMs)) {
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
    if ($script:mediaOk) {
      $now = [DateTime]::UtcNow
      if (($now - $lastMedia).TotalMilliseconds -ge 1000) {
        $lastMedia = $now
        try { Emit @{ event = 'media'; data = (MediaState) } }
        catch { Emit @{ event = 'media'; data = @{ session = $false } } }
      }
    }
  } catch { Start-Sleep -Milliseconds 120 }
}
`;
