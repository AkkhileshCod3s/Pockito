// PowerShell script run by the persistent system bridge. One process serves
// every OS feature; each capability is probed in its own try/catch so a failure
// disables only that widget. Protocol: JSON lines in (commands) / out (replies
// and push events).

export const PS_SCRIPT = `
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}

function Emit($obj) {
  [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress -Depth 6))
}

# --- WinRT async helper -----------------------------------------------------
$script:asTask = $null
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $script:asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
  })[0]
} catch {}
function Await($op, $type) {
  $m = $script:asTask.MakeGenericMethod($type)
  $t = $m.Invoke($null, @($op))
  $t.Wait(-1) | Out-Null
  $t.Result
}

# --- Capability: media (SMTC via WinRT) --------------------------------------
$script:mediaOk = $false; $script:mediaReason = ''; $script:mgr = $null
try {
  if ($null -eq $script:asTask) { throw 'WinRT async bridge unavailable on this PowerShell version' }
  [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
  [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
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

# --- Capability: Wi-Fi / Bluetooth radios (WinRT) -----------------------------
$script:radiosOk = $false; $script:radiosReason = ''; $script:radios = $null
try {
  if ($null -eq $script:asTask) { throw 'WinRT async bridge unavailable' }
  [Windows.Devices.Radios.Radio,Windows.Devices.Radios,ContentType=WindowsRuntime] | Out-Null
  [Windows.Devices.Radios.RadioAccessStatus,Windows.Devices.Radios,ContentType=WindowsRuntime] | Out-Null
  [Windows.Devices.Radios.RadioState,Windows.Devices.Radios,ContentType=WindowsRuntime] | Out-Null
  $access = Await ([Windows.Devices.Radios.Radio]::RequestAccessAsync()) ([Windows.Devices.Radios.RadioAccessStatus])
  if ("$access" -ne 'Allowed') { throw "Radio access denied ($access)" }
  $script:radios = Await ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]])
  $script:radiosOk = $true
} catch { $script:radiosReason = "$_" }

# --- Feature helpers ----------------------------------------------------------
function MediaState {
  $s = $script:mgr.GetCurrentSession()
  if ($null -eq $s) { return @{ session = $false } }
  $props = Await $s.TryGetMediaPropertiesAsync() ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
  $pb = $s.GetPlaybackInfo()
  $tl = $s.GetTimelineProperties()
  return @{
    session = $true
    title = "$($props.Title)"
    artist = "$($props.Artist)"
    status = "$($pb.PlaybackStatus)"
    position = $tl.Position.TotalSeconds
    start = $tl.StartTime.TotalSeconds
    end = $tl.EndTime.TotalSeconds
    canPlay = $pb.Controls.IsPlayEnabled
    canPause = $pb.Controls.IsPauseEnabled
    canNext = $pb.Controls.IsNextEnabled
    canPrev = $pb.Controls.IsPreviousEnabled
    canSeek = $pb.IsPlaybackPositionEnabled
    source = "$($s.SourceAppUserModelId)"
  }
}

function VolumeState {
  return @{ value = [PockitoAudio]::Get(); muted = [PockitoAudio]::GetMute() }
}

function RadioState($kind) {
  if (-not $script:radiosOk) { return @{ supported = $false; on = $false; reason = $script:radiosReason } }
  foreach ($r in $script:radios) {
    if ("$($r.Kind)" -eq $kind) {
      return @{ supported = $true; on = ("$($r.State)" -eq 'On'); name = "$($r.Name)" }
    }
  }
  return @{ supported = $false; on = $false; reason = "No $kind radio found on this device" }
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

function BatteryState {
  $b = Get-CimInstance -ClassName Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($null -eq $b) { return @{ present = $false } }
  $charging = $false; $discharging = $false
  try {
    $st = Get-CimInstance -Namespace root\\wmi -ClassName BatteryStatus -ErrorAction Stop | Select-Object -First 1
    if ($st) { $charging = [bool]$st.Charging; $discharging = [bool]$st.Discharging }
  } catch {
    $charging = ($b.BatteryStatus -eq 2)
    $discharging = ($b.BatteryStatus -eq 1)
  }
  $rt = $null
  if ($b.EstimatedRunTime -and $b.EstimatedRunTime -gt 0 -and $b.EstimatedRunTime -lt 100000) { $rt = [int]$b.EstimatedRunTime }
  return @{ present = $true; percent = [int]$b.EstimatedChargeRemaining; charging = $charging; discharging = $discharging; minutes = $rt }
}

function NetworkState {
  $online = $false
  try { $online = [System.Net.NetworkInformation.NetworkInterface]::GetIsNetworkConnected() } catch {}
  $ssid = $null; $signal = $null
  try {
    $out = @(netsh wlan show interfaces 2>&1)
    foreach ($ln in $out) {
      $s = "$ln"
      if ($s -match '^\\s*SSID\\s*:\\s*(.+)$') { $ssid = $Matches[1].Trim() }
      elseif ($s -match '^\\s*Signal\\s*:\\s*(\\d+)%') { $signal = [int]$Matches[1] }
    }
  } catch {}
  $eth = $false
  try { $eth = @(Get-CimInstance Win32_NetworkAdapter -Filter 'NetConnectionStatus=2 AND AdapterTypeId=0' -ErrorAction Stop).Count -gt 0 } catch {}
  if ($ssid -or $eth) { $online = $true }
  return @{ online = $online; ssid = $ssid; signal = $signal; ethernet = $eth }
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
    'volume:mute' { if (-not $script:volOk) { throw $script:volReason }; [PockitoAudio]::SetMute([bool]$req.on); return VolumeState }
    'toggles:get' {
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
      $kind = $(if ($req.kind -eq 'wifi') { 'WiFi' } else { 'Bluetooth' })
      foreach ($r in $script:radios) {
        if ("$($r.Kind)" -eq $kind) {
          $state = $(if ($req.on) { [Windows.Devices.Radios.RadioState]::On } else { [Windows.Devices.Radios.RadioState]::Off })
          $res = Await $r.SetStateAsync($state) ([Windows.Devices.Radios.RadioAccessStatus])
          if ("$res" -ne 'Allowed') { throw "Radio change rejected ($res)" }
          return RadioState $kind
        }
      }
      throw "No $kind radio found"
    }
    'battery:get' { return BatteryState }
    'network:get' { return NetworkState }
    default { throw "Unknown command $($req.cmd)" }
  }
}

# --- Main loop -----------------------------------------------------------------
# Peek() on redirected stdin misses late-arriving data in PS 5.1, so a blocking
# reader runspace feeds a concurrent queue instead.
$queue = [System.Collections.Concurrent.ConcurrentQueue[string]]::new()
$readerPS = [powershell]::Create()
$readerPS.AddScript({
  param($q)
  $r = [Console]::In
  while ($true) {
    $line = $r.ReadLine()
    if ($null -eq $line) { break }
    $q.Enqueue($line)
  }
  $q.Enqueue('__EOF__')
}).AddArgument($queue) | Out-Null
$readerHandle = $readerPS.BeginInvoke()
$lastMedia = [DateTime]::MinValue
Emit @{
  event = 'ready'
  caps = @{ media = $script:mediaOk; volume = $script:volOk; radios = $script:radiosOk; dnd = $true; battery = $true; network = $true }
  reasons = @{ media = $script:mediaReason; volume = $script:volReason; radios = $script:radiosReason }
}
while ($true) {
  try {
    $line = $null
    while ($queue.TryDequeue([ref]$line)) {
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
  } catch {}
  Start-Sleep -Milliseconds 120
}
`;