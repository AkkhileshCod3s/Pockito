// Dedicated Bluetooth worker script.
//
// Bluetooth discovery on Windows can block for a very long time (or forever)
// when a device is asleep or out of range. It used to run inside the shared
// system bridge, which froze media, volume, battery and Wi-Fi along with it
// and left the panel stuck on "Refreshing...". Running it in its own
// PowerShell process, with a timeout on every WinRT call, means a stuck
// Bluetooth call can only ever affect Bluetooth, and the process is simply
// restarted by bluetooth.js.
//
// NOTE: this is a JS template literal. Do not use backticks or dollar-brace
// sequences inside the PowerShell code below.
import { ASYNC_HELPERS, RADIO_INIT, RADIO_FUNCTIONS } from './ps-script.js';

const BT_NATIVE = `# --- Bluetooth Win32 helper (bthprops.cpl) -------------------------------------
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
  static extern uint BluetoothGetDeviceInfo(IntPtr hRadio, ref BLUETOOTH_DEVICE_INFO pbtdi);

  [DllImport("bthprops.cpl", SetLastError = true)]
  static extern uint BluetoothEnumerateInstalledServices(IntPtr hRadio, ref BLUETOOTH_DEVICE_INFO pbtdi, ref uint pcServiceInout, [Out] Guid[] pGuidServices);

  [DllImport("bthprops.cpl", SetLastError = true)]
  static extern uint BluetoothSetServiceState(IntPtr hRadio, ref BLUETOOTH_DEVICE_INFO pbtdi, ref Guid pGuidService, uint dwServiceFlags);

  static BLUETOOTH_DEVICE_INFO NewInfo() {
    return new BLUETOOTH_DEVICE_INFO { dwSize = (uint)Marshal.SizeOf(typeof(BLUETOOTH_DEVICE_INFO)) };
  }

  // scan=false: remembered/paired/connected devices only (instant).
  // scan=true: also runs a ~4s inquiry and returns unpaired devices nearby.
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
    var info = NewInfo();
    IntPtr h = BluetoothFindFirstDevice(ref sp, ref info);
    if (h == IntPtr.Zero) return list;
    try {
      do {
        list.Add(info);
        info = NewInfo();
      } while (BluetoothFindNextDevice(h, ref info));
    } finally {
      BluetoothFindDeviceClose(h);
    }
    return list;
  }

  public static bool IsConnected(ulong address) {
    var info = NewInfo();
    info.Address = address;
    if (BluetoothGetDeviceInfo(IntPtr.Zero, ref info) != 0) return false;
    return info.fConnected;
  }

  static readonly Guid[] FallbackServices = new Guid[] {
    new Guid("0000110b-0000-1000-8000-00805f9b34fb"), // AudioSink (A2DP)
    new Guid("0000111e-0000-1000-8000-00805f9b34fb"), // Handsfree (HFP)
    new Guid("00001108-0000-1000-8000-00805f9b34fb"), // Headset (HSP)
    new Guid("00001124-0000-1000-8000-00805f9b34fb"), // HID
    new Guid("0000110c-0000-1000-8000-00805f9b34fb"), // AVRCP target
  };

  static uint Apply(ref BLUETOOTH_DEVICE_INFO info, Guid[] services, uint flag) {
    uint lastErr = 1168;
    bool anyOk = false;
    foreach (var g in services) {
      var svc = g;
      uint r = BluetoothSetServiceState(IntPtr.Zero, ref info, ref svc, flag);
      if (r == 0) anyOk = true; else lastErr = r;
    }
    return anyOk ? 0u : lastErr;
  }

  // enable=true: toggles the device's services off and on again, which makes
  // Windows re-establish the link even when it believes it is still connected.
  public static uint SetDeviceServices(ulong address, bool enable) {
    var info = NewInfo();
    info.Address = address;
    BluetoothGetDeviceInfo(IntPtr.Zero, ref info); // fill name/class so the stack recognises the device
    info.dwSize = (uint)Marshal.SizeOf(typeof(BLUETOOTH_DEVICE_INFO));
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
    if (enable) {
      Apply(ref info, toUse, 0u);
      System.Threading.Thread.Sleep(250);
      return Apply(ref info, toUse, 1u);
    }
    return Apply(ref info, toUse, 0u);
  }
}
'@
  $script:btWin32Ok = $true
} catch { $script:btWin32Reason = "$_" }

$script:btWinRtOk = $false
try {
  [Windows.Devices.Enumeration.DeviceInformation,Windows.Devices.Enumeration,ContentType=WindowsRuntime] | Out-Null
  [Windows.Devices.Enumeration.DeviceInformationCollection,Windows.Devices.Enumeration,ContentType=WindowsRuntime] | Out-Null
  [Windows.Devices.Enumeration.DevicePairingResult,Windows.Devices.Enumeration,ContentType=WindowsRuntime] | Out-Null
  [Windows.Devices.Bluetooth.BluetoothDevice,Windows.Devices.Bluetooth,ContentType=WindowsRuntime] | Out-Null
  [Windows.Devices.Bluetooth.BluetoothLEDevice,Windows.Devices.Bluetooth,ContentType=WindowsRuntime] | Out-Null
  [Windows.Devices.Bluetooth.GenericAttributeProfile.GattDeviceServicesResult,Windows.Devices.Bluetooth,ContentType=WindowsRuntime] | Out-Null
  $script:btWinRtOk = $true
} catch {}

`;

const BT_FUNCTIONS = `# --- Bluetooth helpers --------------------------------------------------------
function FormatBtAddr($addrUlong) {
  if (-not $addrUlong) { return '' }
  return ([uint64]$addrUlong).ToString('X12')
}

function ParseBtAddr($hex) {
  if ([string]::IsNullOrWhiteSpace($hex)) { return [uint64]0 }
  $clean = ($hex -replace '[^0-9a-fA-F]', '')
  if ($clean.Length -eq 0 -or $clean.Length -gt 16) { return [uint64]0 }
  return [Convert]::ToUInt64($clean, 16)
}

# Device ids look like Bluetooth#Bluetooth<radio>-<device> / BluetoothLE#BluetoothLE<radio>-<device>.
# The device address is always the LAST aa:bb:cc:dd:ee:ff group.
function ExtractAddrFromId($id) {
  if ("$id" -match '([0-9a-fA-F]{2}(:[0-9a-fA-F]{2}){5})$') {
    return ($Matches[1] -replace ':', '').ToUpperInvariant()
  }
  return ''
}

function BtFindAll($selector, $props, $timeoutMs) {
  try {
    return Await ([Windows.Devices.Enumeration.DeviceInformation]::FindAllAsync($selector, $props)) ([Windows.Devices.Enumeration.DeviceInformationCollection]) $timeoutMs
  } catch { return @() }
}

function BtTypeFromCod($cod) {
  if (-not $cod) { return '' }
  $major = ([int]$cod -shr 8) -band 0x1F
  $minor = ([int]$cod -shr 2) -band 0x3F
  switch ($major) {
    1 { return 'Computer' }
    2 { return 'Phone' }
    3 { return 'Network' }
    4 {
      switch ($minor) {
        1 { return 'Headset' }
        2 { return 'Headset' }
        4 { return 'Microphone' }
        5 { return 'Speaker' }
        6 { return 'Headphones' }
        7 { return 'Portable audio' }
        8 { return 'Car audio' }
        10 { return 'Hi-fi audio' }
        default { return 'Audio' }
      }
    }
    5 {
      $sub = ([int]$cod -shr 6) -band 0x3
      if ($sub -eq 1) { return 'Keyboard' }
      if ($sub -eq 2) { return 'Mouse' }
      return 'Gamepad / input'
    }
    6 { return 'Imaging' }
    7 { return 'Wearable' }
    8 { return 'Toy' }
    9 { return 'Health' }
    default { return '' }
  }
}

function BtTypeFromCategory($cat) {
  $c = "$cat".ToLowerInvariant()
  if (-not $c) { return '' }
  if ($c -match 'headphone') { return 'Headphones' }
  if ($c -match 'headset|handsfree|earbud|earphone') { return 'Headset' }
  if ($c -match 'speaker|loudspeaker|soundbar') { return 'Speaker' }
  if ($c -match 'microphone') { return 'Microphone' }
  if ($c -match 'keyboard') { return 'Keyboard' }
  if ($c -match 'mouse|pointing') { return 'Mouse' }
  if ($c -match 'gamepad|joystick|game') { return 'Gamepad / input' }
  if ($c -match 'watch|wearable') { return 'Wearable' }
  if ($c -match 'phone') { return 'Phone' }
  if ($c -match 'computer|laptop|desktop') { return 'Computer' }
  if ($c -match 'tv|display|video') { return 'TV / display' }
  if ($c -match 'audio') { return 'Audio' }
  return ''
}

function BtAdd($byKey, $addr, $id, $name, $paired, $connected, $kind, $type = '') {
  $name = "$name".Trim()
  $key = $(if ($addr) { $addr } elseif ($id) { "$id" } else { $name })
  if (-not $key) { return }
  if ($byKey.ContainsKey($key)) {
    $e = $byKey[$key]
    if (-not $e.id -and $id) { $e.id = "$id" }
    if (-not $e.address -and $addr) { $e.address = $addr }
    if ($connected) { $e.connected = $true }
    if ($paired) { $e.paired = $true }
    if ($kind -eq 'ble' -and $id -like 'BluetoothLE#*') { $e.kind = 'ble' }
    if ($name -and $e.unnamed) { $e.name = $name; $e.unnamed = $false }
    if ($type -and -not $e.type) { $e.type = $type }
  } else {
    $unnamed = (-not $name)
    if ($unnamed) {
      $tail = $(if ($addr.Length -ge 4) { $addr.Substring($addr.Length - 4) } else { $addr })
      $name = $(if ($type) { "$type ($tail)" } else { "Unknown device ($tail)" })
    }
    $byKey[$key] = @{ id = $(if ($id) { "$id" } else { '' }); address = $addr; name = $name; paired = [bool]$paired; connected = [bool]$connected; kind = $kind; type = "$type"; unnamed = $unnamed }
  }
}

# Nearby (unpaired) devices, Classic and Bluetooth LE, using DeviceWatchers that run for a
# short, fixed time. Unlike FindAllAsync this can never block longer than $ms.
function BtDiscoverNearby($byKey, $ms) {
  if (-not $script:btWinRtOk) { return }
  $props = [System.Collections.Generic.List[string]]::new()
  $props.Add('System.Devices.Aep.IsConnected')
  $props.Add('System.Devices.Aep.IsPaired')
  $props.Add('System.Devices.Aep.Category')
  $props.Add('System.Devices.Aep.DeviceAddress')
  $watchers = @()
  $ids = @()
  try {
    $sels = @()
    try { $sels += @{ sel = [Windows.Devices.Bluetooth.BluetoothDevice]::GetDeviceSelectorFromPairingState($false); kind = 'classic' } } catch {}
    try { $sels += @{ sel = [Windows.Devices.Bluetooth.BluetoothLEDevice]::GetDeviceSelectorFromPairingState($false); kind = 'ble' } } catch {}
    # Association-endpoint watchers see everything nearby, the same list Windows shows in "Add a device".
    $aepKind = [Windows.Devices.Enumeration.DeviceInformationKind]::AssociationEndpoint
    $sels += @{ sel = 'System.Devices.Aep.ProtocolId:="{e0cbf06c-cd8b-4647-bb8a-263b43f0f974}"'; kind = 'classic'; aep = $true }
    $sels += @{ sel = 'System.Devices.Aep.ProtocolId:="{bb7bb05e-5972-42b5-94fc-76eaa7084d49}"'; kind = 'ble'; aep = $true }
    foreach ($entry in $sels) {
      try {
        if ($entry.aep) { $w = [Windows.Devices.Enumeration.DeviceInformation]::CreateWatcher($entry.sel, $props, $aepKind) }
        else { $w = [Windows.Devices.Enumeration.DeviceInformation]::CreateWatcher($entry.sel, $props) }
        $sid = 'pockito-bt-' + $entry.kind + '-' + [Guid]::NewGuid().ToString('N')
        Register-ObjectEvent -InputObject $w -EventName Added -SourceIdentifier $sid | Out-Null
        $w.Start()
        $watchers += $w
        $ids += $sid
      } catch {}
    }
    $until = [DateTime]::UtcNow.AddMilliseconds($ms)
    while ([DateTime]::UtcNow -lt $until) {
      Start-Sleep -Milliseconds 250
      foreach ($ev in @(Get-Event -ErrorAction SilentlyContinue | Where-Object { $_.SourceIdentifier -like 'pockito-bt-*' })) {
        try {
          $d = $ev.SourceEventArgs
          if ($d) {
            $kind = $(if ($ev.SourceIdentifier -like 'pockito-bt-ble-*') { 'ble' } else { 'classic' })
            $addr = ExtractAddrFromId $d.Id
            $isPaired = $false; $isConn = $false; $cat = ''
            try { if ($d.Pairing -and $d.Pairing.IsPaired) { $isPaired = $true } } catch {}
            try { $v = $d.Properties['System.Devices.Aep.IsPaired']; if ($null -ne $v -and [bool]$v) { $isPaired = $true } } catch {}
            try { $v = $d.Properties['System.Devices.Aep.IsConnected']; if ($null -ne $v) { $isConn = [bool]$v } } catch {}
            try { $v = $d.Properties['System.Devices.Aep.Category']; if ($null -ne $v) { $cat = (@($v) -join ' ') } } catch {}
            if (-not $addr) { try { $v = $d.Properties['System.Devices.Aep.DeviceAddress']; if ($v) { $addr = ("$v" -replace '[^0-9a-fA-F]', '').ToUpperInvariant() } } catch {} }
            BtAdd $byKey $addr "$($d.Id)" "$($d.Name)" $isPaired $isConn $kind (BtTypeFromCategory $cat)
          }
        } catch {}
        Remove-Event -EventIdentifier $ev.EventIdentifier -ErrorAction SilentlyContinue
      }
    }
  } finally {
    foreach ($w in $watchers) { try { if ($w.Status -eq 'Started' -or $w.Status -eq 'EnumerationCompleted') { $w.Stop() } } catch {} }
    foreach ($sid in $ids) {
      try { Unregister-Event -SourceIdentifier $sid -ErrorAction SilentlyContinue } catch {}
    }
    try { Get-Event -ErrorAction SilentlyContinue | Where-Object { $_.SourceIdentifier -like 'pockito-bt-*' } | Remove-Event -ErrorAction SilentlyContinue } catch {}
  }
}

function BluetoothList($scan) {
  $radio = RadioState 'Bluetooth'
  if (-not $radio.supported) {
    return @{ supported = $false; radioOn = $false; connectedNames = @(); connectedName = $null; devices = @(); reason = $radio.reason }
  }
  if (-not $radio.on) {
    return @{ supported = $true; radioOn = $false; connectedNames = @(); connectedName = $null; devices = @(); reason = 'Bluetooth is turned off' }
  }
  if (-not $script:btWin32Ok -and -not $script:btWinRtOk) {
    return @{ supported = $false; radioOn = $true; connectedNames = @(); connectedName = $null; devices = @(); reason = 'Bluetooth device API unavailable on this Windows build' }
  }

  $byKey = @{}
  $errors = @()

  # 1. Win32: instant for paired devices, ~4s inquiry when scanning.
  if ($script:btWin32Ok) {
    try {
      foreach ($d in [PockitoBt]::ListDevices([bool]$scan)) {
        $addr = FormatBtAddr $d.Address
        $paired = [bool]($d.fAuthenticated -or $d.fRemembered)
        BtAdd $byKey $addr '' "$($d.szName)" $paired ([bool]$d.fConnected) 'classic' (BtTypeFromCod $d.ulClassofDevice)
      }
    } catch { $errors += "$_" }
  }

  # 2. WinRT paired lists. Cheap (cached) queries with a hard timeout each.
  #    These also cover Bluetooth LE devices that the Win32 API cannot see.
  if ($script:btWinRtOk) {
    $props = [System.Collections.Generic.List[string]]::new()
    $props.Add('System.Devices.Aep.IsConnected')
    $props.Add('System.Devices.Aep.IsPaired')
    $sels = @()
    try { $sels += @{ sel = [Windows.Devices.Bluetooth.BluetoothDevice]::GetDeviceSelectorFromPairingState($true); kind = 'classic' } } catch {}
    try { $sels += @{ sel = [Windows.Devices.Bluetooth.BluetoothLEDevice]::GetDeviceSelectorFromPairingState($true); kind = 'ble' } } catch {}
    foreach ($entry in $sels) {
      $devs = BtFindAll $entry.sel $props 6000
      foreach ($d in $devs) {
        $addr = ExtractAddrFromId $d.Id
        $isConn = $false
        try {
          $pc = $d.Properties['System.Devices.Aep.IsConnected']
          if ($null -ne $pc) { $isConn = [bool]$pc }
        } catch {}
        BtAdd $byKey $addr "$($d.Id)" "$($d.Name)" $true $isConn $entry.kind
      }
    }
  }

  # 3. Nearby unpaired devices (scan only): ~5s of live discovery for Classic + LE.
  if ($scan) {
    try { BtDiscoverNearby $byKey 8000 } catch { $errors += "$_" }
  }

  $list = @($byKey.Values | Sort-Object -Property @{ Expression = { if ($_.connected) { 0 } elseif ($_.paired) { 1 } else { 2 } } }, @{ Expression = { [bool]$_.unnamed } }, @{ Expression = { $_.name } })
  $connectedNames = @($list | Where-Object { $_.connected } | ForEach-Object { $_.name } | Select-Object -Unique)
  $res = @{
    supported = $true
    radioOn = $true
    connectedNames = $connectedNames
    connectedName = $(if ($connectedNames.Count -gt 0) { $connectedNames[0] } else { $null })
    devices = $list
  }
  if ($list.Count -eq 0) {
    $res.reason = $(if ($errors.Count -gt 0) { 'Bluetooth lookup failed: ' + $errors[0] } elseif ($scan) { 'No devices found nearby. Put your device in pairing mode and try again.' } else { 'No paired devices. Pair one in Windows Settings, or press Scan.' })
  }
  return $res
}

# Cheap status for the tile subtitle: radio + connected paired devices, no WinRT enumeration.
function BluetoothState {
  $radio = RadioState 'Bluetooth'
  if (-not $radio.supported) {
    return @{ supported = $false; radioOn = $false; connectedNames = @(); connectedName = $null; reason = $radio.reason }
  }
  if (-not $radio.on) {
    return @{ supported = $true; radioOn = $false; connectedNames = @(); connectedName = $null; reason = 'Bluetooth is turned off' }
  }
  $names = @()
  if ($script:btWin32Ok) {
    try {
      foreach ($d in [PockitoBt]::ListDevices($false)) {
        if ($d.fConnected) {
          $n = "$($d.szName)".Trim()
          if ($n) { $names += $n }
        }
      }
    } catch {}
  }
  $names = @($names | Select-Object -Unique)
  return @{
    supported = $true
    radioOn = $true
    connectedNames = $names
    connectedName = $(if ($names.Count -gt 0) { $names[0] } else { $null })
    reason = $null
  }
}

function BtIsConnected($id, $addrNum, $kind) {
  if ($addrNum -gt 0 -and $script:btWin32Ok -and $kind -ne 'ble') {
    try { if ([PockitoBt]::IsConnected($addrNum)) { return $true } } catch {}
  }
  if ($script:btWinRtOk -and $id) {
    try {
      if ($id -like 'BluetoothLE#*') {
        $ble = Await ([Windows.Devices.Bluetooth.BluetoothLEDevice]::FromIdAsync($id)) ([Windows.Devices.Bluetooth.BluetoothLEDevice]) 4000
        if ($ble) { $c = ("$($ble.ConnectionStatus)" -eq 'Connected'); $ble.Dispose(); return $c }
      } else {
        $bt = Await ([Windows.Devices.Bluetooth.BluetoothDevice]::FromIdAsync($id)) ([Windows.Devices.Bluetooth.BluetoothDevice]) 4000
        if ($bt) { $c = ("$($bt.ConnectionStatus)" -eq 'Connected'); $bt.Dispose(); return $c }
      }
    } catch {}
  }
  return $false
}

function BtWaitConnected($id, $addrNum, $kind, $want, $maxMs) {
  $until = [DateTime]::UtcNow.AddMilliseconds($maxMs)
  do {
    if ((BtIsConnected $id $addrNum $kind) -eq $want) { return $true }
    Start-Sleep -Milliseconds 400
  } while ([DateTime]::UtcNow -lt $until)
  return ((BtIsConnected $id $addrNum $kind) -eq $want)
}

function BluetoothConnect($id, $address, $paired) {
  $radio = RadioState 'Bluetooth'
  if (-not $radio.supported) { throw $radio.reason }
  if (-not $radio.on) { throw 'Turn on Bluetooth first' }

  $addrNum = ParseBtAddr $address
  if ($addrNum -eq 0 -and $id) { $addrNum = ParseBtAddr (ExtractAddrFromId $id) }
  $isBle = ("$id" -like 'BluetoothLE#*')

  # Pair first when the device is only nearby (found by Scan).
  if (-not $paired) {
    if (-not $script:btWinRtOk) { throw 'This device must be paired in Windows Settings first' }
    $di = $null
    if ($id) {
      $di = Await ([Windows.Devices.Enumeration.DeviceInformation]::CreateFromIdAsync($id)) ([Windows.Devices.Enumeration.DeviceInformation]) 8000
    } elseif ($addrNum -gt 0) {
      $dev = Await ([Windows.Devices.Bluetooth.BluetoothDevice]::FromBluetoothAddressAsync($addrNum)) ([Windows.Devices.Bluetooth.BluetoothDevice]) 8000
      if ($dev) { $di = $dev.DeviceInformation; $id = "$($dev.DeviceId)" }
    }
    if ($null -eq $di) { throw 'Device not found. Make sure it is in pairing mode' }
    if (-not $di.Pairing.IsPaired) {
      if (-not $di.Pairing.CanPair) { throw 'This device cannot be paired here. Pair it in Windows Bluetooth settings' }
      $pr = Await ($di.Pairing.PairAsync()) ([Windows.Devices.Enumeration.DevicePairingResult]) 20000
      $ps = "$($pr.Status)"
      if ($ps -ne 'Paired' -and $ps -ne 'AlreadyPaired') {
        throw "Pairing failed ($ps). Try pairing in Windows Bluetooth settings"
      }
    }
  }

  if ($isBle) {
    if (-not $script:btWinRtOk -or -not $id) { throw 'Could not open this Bluetooth LE device' }
    $ble = Await ([Windows.Devices.Bluetooth.BluetoothLEDevice]::FromIdAsync($id)) ([Windows.Devices.Bluetooth.BluetoothLEDevice]) 8000
    if ($null -eq $ble) { throw 'Could not open this Bluetooth LE device' }
    try {
      # Asking for GATT services makes Windows open the link.
      $null = Await ($ble.GetGattServicesAsync()) ([Windows.Devices.Bluetooth.GenericAttributeProfile.GattDeviceServicesResult]) 10000
    } catch {}
    $ble.Dispose()
    $ok = BtWaitConnected $id $addrNum 'ble' $true 4000
  } else {
    if (-not $script:btWin32Ok -or $addrNum -le 0) { throw 'Bluetooth address unknown. Pair the device in Windows Settings first' }
    $rc = [PockitoBt]::SetDeviceServices($addrNum, $true)
    $ok = BtWaitConnected $id $addrNum 'classic' $true 8000
    if (-not $ok -and $rc -ne 0) {
      $list = BluetoothList $false
      return @{ ok = $false; error = "Windows could not connect (code $rc). Check the device is on and in range"; bluetooth = $list }
    }
  }

  $list = BluetoothList $false
  if ($ok) { return @{ ok = $true; connected = $true; bluetooth = $list } }
  return @{ ok = $false; error = 'Device did not respond. Make sure it is powered on and in range'; bluetooth = $list }
}

function BluetoothDisconnect($id, $address) {
  $addrNum = ParseBtAddr $address
  if ($addrNum -eq 0 -and $id) { $addrNum = ParseBtAddr (ExtractAddrFromId $id) }
  $isBle = ("$id" -like 'BluetoothLE#*')
  if ($isBle) {
    # Windows has no API to drop a Bluetooth LE link while apps hold it.
    return @{ ok = $false; error = 'Bluetooth LE devices disconnect from the device or Windows Settings' }
  }
  if (-not $script:btWin32Ok -or $addrNum -le 0) { return @{ ok = $false; error = 'Disconnect unavailable for this device' } }
  $rc = [PockitoBt]::SetDeviceServices($addrNum, $false)
  $null = BtWaitConnected $id $addrNum 'classic' $false 5000
  $list = BluetoothList $false
  return @{ ok = $true; disconnected = $true; code = $rc; bluetooth = $list }
}

`;

export const BT_SCRIPT = `
${ASYNC_HELPERS}
${RADIO_INIT}
${RADIO_FUNCTIONS}
${BT_NATIVE}
${BT_FUNCTIONS}
function Handle($req) {
  switch ($req.cmd) {
    'bt:state'      { return BluetoothState }
    'bt:list'       { return BluetoothList ([bool]$req.scan) }
    'bt:connect'    { return BluetoothConnect "$($req.deviceId)" "$($req.address)" ([bool]$req.paired) }
    'bt:disconnect' { return BluetoothDisconnect "$($req.deviceId)" "$($req.address)" }
    default { throw 'Unknown Bluetooth command' }
  }
}
Emit @{ event = 'ready' }
while ($null -ne ($line = [Console]::In.ReadLine())) {
  if ([string]::IsNullOrWhiteSpace($line)) { continue }
  try { $req = $line | ConvertFrom-Json } catch { continue }
  try {
    $data = Handle $req
    Emit @{ id = $req.id; ok = $true; data = $data }
  } catch {
    Emit @{ id = $req.id; ok = $false; error = "$_" }
  }
}
`;
