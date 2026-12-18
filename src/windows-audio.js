const { spawn } = require("child_process");
const readline = require("readline");
const { getPowerShellExecutable } = require("./windows-process");

const AUDIO_INTEROP = `
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;

[ComImport]
[Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
class AudioDeviceEnumeratorComObject {}

[ComImport]
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioDeviceEnumerator {
  void EnumAudioEndpoints(int dataFlow, int stateMask, out IntPtr devices);
  void GetDefaultAudioEndpoint(int dataFlow, int role, out IAudioDevice device);
  void GetDevice([MarshalAs(UnmanagedType.LPWStr)] string id, out IAudioDevice device);
  void RegisterEndpointNotificationCallback(IntPtr callback);
  void UnregisterEndpointNotificationCallback(IntPtr callback);
}

[ComImport]
[Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioDeviceCollection {
  void GetCount(out int count);
  void Item(int index, out IAudioDevice device);
}

[ComImport]
[Guid("870AF99C-171D-4F9E-AF0D-E63DF40C2BC9")]
class AudioPolicyConfigComObject {}

[ComImport]
[Guid("F8679F50-850A-41CF-9C72-430F290290C8")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioPolicyConfig {
  void GetMixFormat([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr format);
  void GetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string id, [MarshalAs(UnmanagedType.Bool)] bool isDefault, IntPtr format);
  void ResetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string id);
  void SetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr format, IntPtr mixFormat);
  void GetProcessingPeriod([MarshalAs(UnmanagedType.LPWStr)] string id, [MarshalAs(UnmanagedType.Bool)] bool isDefault, IntPtr period, IntPtr defaultPeriod);
  void SetProcessingPeriod([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr period);
  void GetShareMode([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr mode);
  void SetShareMode([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr mode);
  void GetPropertyValue([MarshalAs(UnmanagedType.LPWStr)] string id, [MarshalAs(UnmanagedType.Bool)] bool fxStore, IntPtr key, IntPtr value);
  void SetPropertyValue([MarshalAs(UnmanagedType.LPWStr)] string id, [MarshalAs(UnmanagedType.Bool)] bool fxStore, IntPtr key, IntPtr value);
  [PreserveSig]
  int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role);
  void SetEndpointVisibility([MarshalAs(UnmanagedType.LPWStr)] string id, [MarshalAs(UnmanagedType.Bool)] bool visible);
}

[ComImport]
[Guid("D666063F-1587-4E43-81F1-B948E807363F")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioDevice {
  void Activate(ref Guid iid, uint classContext, IntPtr activationParams, out IAudioEndpointVolume endpointVolume);
  void OpenPropertyStore(uint access, out IPropertyStore propertyStore);
  void GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
}

[ComImport]
[Guid("D666063F-1587-4E43-81F1-B948E807363F")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioDeviceSessions {
  void Activate(ref Guid iid, uint classContext, IntPtr activationParams, out IAudioSessionManager2 sessionManager);
  void OpenPropertyStore(uint access, out IPropertyStore propertyStore);
  void GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
}

[ComImport]
[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionManager2 {
  void GetAudioSessionControl(ref Guid audioSessionGuid, uint streamFlags, out IAudioSessionControl sessionControl);
  void GetSimpleAudioVolume(ref Guid audioSessionGuid, uint streamFlags, out ISimpleAudioVolume audioVolume);
  void GetSessionEnumerator(out IAudioSessionEnumerator sessionEnumerator);
  void RegisterSessionNotification(IntPtr notification);
  void UnregisterSessionNotification(IntPtr notification);
  void RegisterDuckNotification([MarshalAs(UnmanagedType.LPWStr)] string sessionId, IntPtr notification);
  void UnregisterDuckNotification(IntPtr notification);
}

[ComImport]
[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionEnumerator {
  void GetCount(out int count);
  void GetSession(int index, out IAudioSessionControl2 sessionControl);
}

[ComImport]
[Guid("F4B1A599-7266-4319-A8CA-E70ACB11E8CD")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionControl {
  void GetState(out int state);
  void GetDisplayName([MarshalAs(UnmanagedType.LPWStr)] out string displayName);
  void SetDisplayName([MarshalAs(UnmanagedType.LPWStr)] string displayName, ref Guid eventContext);
  void GetIconPath([MarshalAs(UnmanagedType.LPWStr)] out string iconPath);
  void SetIconPath([MarshalAs(UnmanagedType.LPWStr)] string iconPath, ref Guid eventContext);
  void GetGroupingParam(out Guid groupingId);
  void SetGroupingParam(ref Guid groupingId, ref Guid eventContext);
  void RegisterAudioSessionNotification(IntPtr notification);
  void UnregisterAudioSessionNotification(IntPtr notification);
}

[ComImport]
[Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionControl2 {
  void GetState(out int state);
  void GetDisplayName([MarshalAs(UnmanagedType.LPWStr)] out string displayName);
  void SetDisplayName([MarshalAs(UnmanagedType.LPWStr)] string displayName, ref Guid eventContext);
  void GetIconPath([MarshalAs(UnmanagedType.LPWStr)] out string iconPath);
  void SetIconPath([MarshalAs(UnmanagedType.LPWStr)] string iconPath, ref Guid eventContext);
  void GetGroupingParam(out Guid groupingId);
  void SetGroupingParam(ref Guid groupingId, ref Guid eventContext);
  void RegisterAudioSessionNotification(IntPtr notification);
  void UnregisterAudioSessionNotification(IntPtr notification);
  void GetSessionIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string sessionId);
  void GetSessionInstanceIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string sessionInstanceId);
  void GetProcessId(out uint processId);
  void IsSystemSoundsSession();
  void SetDuckingPreference([MarshalAs(UnmanagedType.Bool)] bool optOut);
}

[ComImport]
[Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISimpleAudioVolume {
  void SetMasterVolume(float level, ref Guid eventContext);
  void GetMasterVolume(out float level);
  void SetMute([MarshalAs(UnmanagedType.Bool)] bool muted, ref Guid eventContext);
  void GetMute([MarshalAs(UnmanagedType.Bool)] out bool muted);
}

[ComImport]
[Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IPropertyStore {
  void GetCount(out uint count);
  void GetAt(uint index, out PROPERTYKEY key);
  void GetValue(ref PROPERTYKEY key, out PROPVARIANT value);
}

[ComImport]
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  void RegisterControlChangeNotify(IntPtr notify);
  void UnregisterControlChangeNotify(IntPtr notify);
  void GetChannelCount(out uint channelCount);
  void SetMasterVolumeLevel(float level, ref Guid eventContext);
  void SetMasterVolumeLevelScalar(float level, ref Guid eventContext);
  void GetMasterVolumeLevel(out float level);
  void GetMasterVolumeLevelScalar(out float level);
  void SetChannelVolumeLevel(uint channel, float level, ref Guid eventContext);
  void SetChannelVolumeLevelScalar(uint channel, float level, ref Guid eventContext);
  void GetChannelVolumeLevel(uint channel, out float level);
  void GetChannelVolumeLevelScalar(uint channel, out float level);
  void SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid eventContext);
  void GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
}

[StructLayout(LayoutKind.Sequential)]
struct PROPERTYKEY {
  public Guid formatId;
  public uint propertyId;
}

[StructLayout(LayoutKind.Explicit, Size = 24)]
struct PROPVARIANT {
  [FieldOffset(0)] public ushort type;
  [FieldOffset(8)] public IntPtr pointer;
}

public static class SidekickAudio {
  const uint CLSCTX_ALL = 23;
  const uint STGM_READ = 0;
  static readonly Guid EndpointVolumeId = new Guid("5CDF2C82-841E-4546-9722-0CF74078229A");
  static readonly Guid AudioSessionManagerId = new Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F");
  static readonly PROPERTYKEY FriendlyNameKey = new PROPERTYKEY {
    formatId = new Guid("A45C254E-DF1C-4EFD-8020-67D146A850E0"),
    propertyId = 14
  };
  [DllImport("ole32.dll")]
  static extern int PropVariantClear(ref PROPVARIANT value);

  static IAudioDevice GetDevice(int flow) {
    var enumerator = (IAudioDeviceEnumerator)new AudioDeviceEnumeratorComObject();
    IAudioDevice device;
    enumerator.GetDefaultAudioEndpoint(flow, 0, out device);
    return device;
  }

  static string GetDeviceId(IAudioDevice device) {
    string id;
    device.GetId(out id);
    return id;
  }

  static string GetName(IAudioDevice device) {
    IPropertyStore store;
    device.OpenPropertyStore(STGM_READ, out store);
    PROPVARIANT value;
    var key = FriendlyNameKey;
    store.GetValue(ref key, out value);
    var name = value.type == 31 ? Marshal.PtrToStringUni(value.pointer) : "";
    PropVariantClear(ref value);
    return name;
  }

  static IAudioEndpointVolume GetVolume(IAudioDevice device) {
    IAudioEndpointVolume volume;
    var endpointVolumeId = EndpointVolumeId;
    device.Activate(ref endpointVolumeId, CLSCTX_ALL, IntPtr.Zero, out volume);
    return volume;
  }

  static object ReadEndpoint(int flow) {
    try {
      var device = GetDevice(flow);
      var volume = GetVolume(device);
      float level;
      bool muted;
      volume.GetMasterVolumeLevelScalar(out level);
      volume.GetMute(out muted);
      return new {
        available = true,
        name = GetName(device),
        id = GetDeviceId(device),
        volume = (int)Math.Round(level * 100),
        muted = muted
      };
    } catch {
      return new { available = false, name = "", id = "", volume = 0, muted = false };
    }
  }

  static object[] GetDevices(int flow, IAudioDevice fallbackDevice) {
    var devices = new List<object>();
    var deviceIds = new HashSet<string>(StringComparer.Ordinal);
    try {
      var enumerator = (IAudioDeviceEnumerator)new AudioDeviceEnumeratorComObject();
      IntPtr collectionPointer;
      enumerator.EnumAudioEndpoints(flow, 1, out collectionPointer);
      var collection = (IAudioDeviceCollection)Marshal.GetObjectForIUnknown(collectionPointer);
      Marshal.Release(collectionPointer);
      int count;
      collection.GetCount(out count);
      for (int index = 0; index < count; index++) {
        try {
          IAudioDevice device;
          collection.Item(index, out device);
          var id = GetDeviceId(device);
          var name = GetName(device);
          if (!String.IsNullOrWhiteSpace(id) && !String.IsNullOrWhiteSpace(name) && deviceIds.Add(id)) devices.Add(new { id = id, name = name });
        } catch { }
      }
    } catch { }
    // Keep the currently active endpoint selectable even if Windows fails to
    // enumerate the rest of the endpoint collection on a particular driver.
    try {
      var id = GetDeviceId(fallbackDevice);
      var name = GetName(fallbackDevice);
      if (!String.IsNullOrWhiteSpace(id) && !String.IsNullOrWhiteSpace(name) && deviceIds.Add(id)) {
        devices.Insert(0, new { id = id, name = name });
      }
    } catch { }
    return devices.ToArray();
  }

  static bool IsActiveDevice(int flow, string expectedId) {
    try {
      var enumerator = (IAudioDeviceEnumerator)new AudioDeviceEnumeratorComObject();
      IntPtr collectionPointer;
      enumerator.EnumAudioEndpoints(flow, 1, out collectionPointer);
      var collection = (IAudioDeviceCollection)Marshal.GetObjectForIUnknown(collectionPointer);
      Marshal.Release(collectionPointer);
      int count;
      collection.GetCount(out count);
      for (int index = 0; index < count; index++) {
        IAudioDevice device;
        collection.Item(index, out device);
        if (String.Equals(GetDeviceId(device), expectedId, StringComparison.Ordinal)) return true;
      }
    } catch { }
    return false;
  }

  public static object GetSnapshot() {
    IAudioDevice defaultOutput = null;
    IAudioDevice defaultInput = null;
    try { defaultOutput = GetDevice(0); } catch { }
    try { defaultInput = GetDevice(1); } catch { }
    var output = ReadEndpoint(0);
    var input = ReadEndpoint(1);
    return new {
      output = output,
      input = input,
      outputDevices = GetDevices(0, defaultOutput),
      inputDevices = GetDevices(1, defaultInput)
    };
  }

  public static void SetVolume(float level) {
    SetEndpointVolume(0, level);
  }

  public static void SetEndpointVolume(int flow, float level) {
    if (flow != 0 && flow != 1) throw new ArgumentOutOfRangeException("flow");
    var volume = GetVolume(GetDevice(flow));
    var context = Guid.Empty;
    volume.SetMasterVolumeLevelScalar(Math.Max(0, Math.Min(1, level)), ref context);
  }

  public static bool SetDefaultDevice(int flow, string id) {
    if (flow != 0 && flow != 1) throw new ArgumentOutOfRangeException("flow");
    if (String.IsNullOrWhiteSpace(id)) throw new ArgumentException("Ungültige Audio-Geräte-ID.");
    if (!IsActiveDevice(flow, id)) throw new InvalidOperationException("Das ausgewählte Audiogerät ist nicht mehr verfügbar.");
    var policy = (IAudioPolicyConfig)new AudioPolicyConfigComObject();
    // Set all Windows roles so the selected device is consistently used for normal,
    // multimedia and communications playback/capture.
    for (int role = 0; role < 3; role++) Marshal.ThrowExceptionForHR(policy.SetDefaultEndpoint(id, role));
    return true;
  }

  public static void SetMute(int flow, bool muted) {
    var volume = GetVolume(GetDevice(flow));
    var context = Guid.Empty;
    volume.SetMute(muted, ref context);
  }

  static HashSet<uint> GetProcessIds(string processName) {
    var processIds = new HashSet<uint>();
    foreach (var process in Process.GetProcessesByName(processName)) {
      processIds.Add((uint)process.Id);
      process.Dispose();
    }
    return processIds;
  }

  static IAudioSessionEnumerator GetAudioSessions() {
    var device = (IAudioDeviceSessions)GetDevice(0);
    IAudioSessionManager2 manager;
    var managerId = AudioSessionManagerId;
    device.Activate(ref managerId, CLSCTX_ALL, IntPtr.Zero, out manager);
    IAudioSessionEnumerator sessions;
    manager.GetSessionEnumerator(out sessions);
    return sessions;
  }

  public static int GetApplicationVolume(string processName) {
    var processIds = GetProcessIds(processName);
    if (processIds.Count == 0) return -1;
    IAudioSessionEnumerator sessions = GetAudioSessions();
    int count;
    sessions.GetCount(out count);
    for (int index = 0; index < count; index++) {
      IAudioSessionControl2 session;
      sessions.GetSession(index, out session);
      uint processId;
      session.GetProcessId(out processId);
      if (!processIds.Contains(processId)) continue;
      var volume = (ISimpleAudioVolume)session;
      float level;
      volume.GetMasterVolume(out level);
      return (int)Math.Round(level * 100);
    }
    return -1;
  }

  public static bool SetApplicationVolume(string processName, int value) {
    var processIds = GetProcessIds(processName);
    if (processIds.Count == 0) return false;
    IAudioSessionEnumerator sessions = GetAudioSessions();
    int count;
    sessions.GetCount(out count);
    bool updated = false;
    var context = Guid.Empty;
    var level = Math.Max(0, Math.Min(100, value)) / 100f;
    for (int index = 0; index < count; index++) {
      IAudioSessionControl2 session;
      sessions.GetSession(index, out session);
      uint processId;
      session.GetProcessId(out processId);
      if (!processIds.Contains(processId)) continue;
      var volume = (ISimpleAudioVolume)session;
      volume.SetMasterVolume(level, ref context);
      updated = true;
    }
    return updated;
  }
}
`;

const POWERSHELL_SCRIPT = `$ErrorActionPreference = 'Stop'
$source = @'
${AUDIO_INTEROP}
'@
try {
  $null = Add-Type -TypeDefinition $source -Language CSharp
  [Console]::Out.WriteLine('{"ready":true}')
} catch {
  [Console]::Error.WriteLine($_.Exception.ToString())
  exit 1
}
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $request = $null
  try {
    $request = $line | ConvertFrom-Json -ErrorAction Stop
    $result = switch ($request.command) {
      'snapshot' { [SidekickAudio]::GetSnapshot() }
      'setVolume' { [SidekickAudio]::SetVolume([single]$request.value); $true }
      'setEndpointVolume' { [SidekickAudio]::SetEndpointVolume([int]$request.flow, [single]$request.value); $true }
      'setMute' { [SidekickAudio]::SetMute([int]$request.flow, [bool]$request.muted); $true }
      'setDefaultDevice' { [SidekickAudio]::SetDefaultDevice([int]$request.flow, [string]$request.deviceId) }
      'getApplicationVolume' { [SidekickAudio]::GetApplicationVolume([string]$request.processName) }
      'setApplicationVolume' { [SidekickAudio]::SetApplicationVolume([string]$request.processName, [int]$request.value) }
      default { throw "Unknown audio command." }
    }
    $response = @{ id = $request.id; value = $result } | ConvertTo-Json -Compress -Depth 5
  } catch {
    $response = @{ id = $request.id; error = $_.Exception.Message } | ConvertTo-Json -Compress
  }
  [Console]::Out.WriteLine($response)
}`;

let audioProcess = null;
let audioReadyPromise = null;
let nextRequestId = 1;
const pendingRequests = new Map();
let startupError = "";

function startAudioProcess() {
  if (audioProcess && audioReadyPromise) return audioReadyPromise;

  const child = spawn(getPowerShellExecutable(), ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", POWERSHELL_SCRIPT], {
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
  });
  audioProcess = child;
  startupError = "";

  let resolveReady;
  let rejectReady;
  let ready = false;
  audioReadyPromise = new Promise((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  const stdout = readline.createInterface({ input: child.stdout });
  stdout.on("line", (line) => {
    let response;
    try {
      response = JSON.parse(line);
    } catch (error) {
      if (!ready) {
        rejectReady(new Error(`Windows-Audio konnte die Antwort nicht lesen: ${error.message}`));
        return;
      }
      return;
    }
    if (!ready && response.ready === true) {
      ready = true;
      resolveReady();
      return;
    }
    const pending = pendingRequests.get(response.id);
    if (!pending) return;
    pendingRequests.delete(response.id);
    clearTimeout(pending.timer);
    if (response.error) pending.reject(new Error(response.error));
    else pending.resolve(response.value);
  });
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    startupError += chunk;
  });
  child.stdin.on("error", failPendingRequests);
  child.on("error", (error) => {
    if (!ready) rejectReady(error);
    failPendingRequests(error);
  });
  child.on("exit", (code) => {
    const error = new Error(startupError.trim() || `Windows-Audio-Prozess wurde beendet (${code}).`);
    if (!ready) rejectReady(error);
    failPendingRequests(error);
    if (audioProcess === child) {
      audioProcess = null;
      audioReadyPromise = null;
    }
  });
  return audioReadyPromise;
}

function failPendingRequests(error) {
  for (const pending of pendingRequests.values()) {
    clearTimeout(pending.timer);
    pending.reject(error);
  }
  pendingRequests.clear();
}

async function requestAudio(command, values) {
  await startAudioProcess();
  if (!audioProcess || !audioProcess.stdin.writable) {
    throw new Error("Windows-Audio-Prozess ist nicht verfügbar.");
  }
  const id = nextRequestId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const pending = pendingRequests.get(id);
      if (!pending) return;
      pendingRequests.delete(id);
      reject(new Error("Windows-Audio-Anfrage wurde nicht rechtzeitig beantwortet."));
      if (audioProcess && !audioProcess.killed) audioProcess.kill();
    }, 10000);
    pendingRequests.set(id, { resolve, reject, timer });
    audioProcess.stdin.write(`${JSON.stringify({ id, command, ...values })}\n`, (error) => {
      if (!error) return;
      pendingRequests.delete(id);
      clearTimeout(timer);
      reject(error);
    });
  });
}

function closeAudioBridge() {
  if (audioProcess && !audioProcess.killed && !audioProcess.stdin.destroyed) audioProcess.stdin.end();
}

async function getAudioSnapshot() {
  const snapshot = await requestAudio("snapshot", {});
  if (!snapshot) throw new Error("Windows lieferte keine Audio-Geräteinformationen.");
  return snapshot;
}

async function setAudioVolume(value) {
  if (!Number.isInteger(value) || value < 0 || value > 100) {
    throw new RangeError("Lautstärke muss zwischen 0 und 100 liegen.");
  }
  await requestAudio("setVolume", { value: value / 100 });
  return true;
}

async function setAudioInputVolume(value) {
  if (!Number.isInteger(value) || value < 0 || value > 100) {
    throw new RangeError("Mikrofonlautstärke muss zwischen 0 und 100 liegen.");
  }
  await requestAudio("setEndpointVolume", { flow: 1, value: value / 100 });
  return true;
}

async function setDefaultAudioDevice(flow, deviceId) {
  if (![0, 1].includes(flow) || typeof deviceId !== "string" || deviceId.length > 1024 || /[\r\n\0]/.test(deviceId)) {
    throw new TypeError("Ungültige Auswahl des Audiogeräts.");
  }
  return requestAudio("setDefaultDevice", { flow, deviceId });
}

async function setAudioMute(flow, muted) {
  if (![0, 1].includes(flow) || typeof muted !== "boolean") {
    throw new TypeError("Ungültige Audio-Stummschaltung.");
  }
  await requestAudio("setMute", { flow, muted });
  return true;
}

function validateProcessName(processName) {
  if (typeof processName !== "string" || !/^[a-zA-Z0-9._-]+\.exe$/i.test(processName)) {
    throw new TypeError("Ungültiger Spielprozess.");
  }
  return processName.replace(/\.exe$/i, "");
}

async function getApplicationVolume(processName) {
  const safeName = validateProcessName(processName);
  const value = await requestAudio("getApplicationVolume", { processName: safeName });
  if (!Number.isInteger(value) || value < -1 || value > 100) {
    throw new Error("Windows lieferte eine ungültige Spiellautstärke.");
  }
  return value < 0 ? null : value;
}

async function setApplicationVolume(processName, value) {
  const safeName = validateProcessName(processName);
  if (!Number.isInteger(value) || value < 0 || value > 100) {
    throw new RangeError("Spiellautstärke muss zwischen 0 und 100 liegen.");
  }
  const updated = await requestAudio("setApplicationVolume", { processName: safeName, value });
  if (!updated) {
    throw new Error("Für das aktive Spiel wurde keine Audiowiedergabe gefunden.");
  }
  return true;
}

module.exports = {
  getAudioSnapshot,
  setAudioVolume,
  setAudioInputVolume,
  setDefaultAudioDevice,
  setAudioMute,
  getApplicationVolume,
  setApplicationVolume,
  closeAudioBridge,
};
