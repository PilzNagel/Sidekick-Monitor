const { spawn } = require("child_process");
const readline = require("readline");
const { getPowerShellExecutable } = require("./windows-process");

const POWERSHELL_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$source = @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;
public static class SidekickNativeHelper {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
  [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr window, int command);
  [DllImport("user32.dll")] private static extern void keybd_event(byte key, byte scan, uint flags, uint extraInfo);
  public static void SendKeys(byte[] keys) {
    foreach (byte key in keys) keybd_event(key, 0, 0, 0);
    Thread.Sleep(20);
    for (int index = keys.Length - 1; index >= 0; index--) keybd_event(keys[index], 0, 2, 0);
  }
  public static bool SendKeysToProcess(string processName, byte[] keys) {
    Process[] processes = Process.GetProcessesByName(processName);
    foreach (Process process in processes) {
      try {
        process.Refresh();
        IntPtr window = process.MainWindowHandle;
        if (window == IntPtr.Zero) continue;
        ShowWindow(window, 9);
        SetForegroundWindow(window);
        Thread.Sleep(120);
        SendKeys(keys);
        return true;
      } catch {}
    }
    return false;
  }
}
'@
Add-Type -TypeDefinition $source -Language CSharp
[Console]::Out.WriteLine('{"ready":true}')
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $id = $null
  try {
    $request = ConvertFrom-Json -InputObject $line
    $id = $request.id
    $value = switch ([string]$request.command) {
      'foreground' {
        $window = [SidekickNativeHelper]::GetForegroundWindow()
        [uint32]$targetProcessId = 0
        [SidekickNativeHelper]::GetWindowThreadProcessId($window, [ref]$targetProcessId) | Out-Null
        if ($targetProcessId -gt 0) {
          $foreground = Get-Process -Id $targetProcessId -ErrorAction SilentlyContinue
          if ($foreground) {
            $executablePath = ''
            try { $executablePath = $foreground.Path } catch {}
            @{ processName = $foreground.ProcessName + '.exe'; processId = [int]$foreground.Id; path = $executablePath; title = $foreground.MainWindowTitle }
          }
        }
      }
      'metadata' {
        $spotifyProcess = Get-Process -Name 'spotify' -ErrorAction SilentlyContinue | Select-Object -First 1
        $discordProcess = Get-Process -Name 'Discord' -ErrorAction SilentlyContinue | Select-Object -First 1
        $spotify = Get-Process -Name 'spotify' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle } | Select-Object -First 1
        $discord = Get-Process -Name 'Discord' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle } | Select-Object -First 1
        $spotifyTitle = ''
        $discordTitle = ''
        if ($spotify) { $spotifyTitle = $spotify.MainWindowTitle }
        if ($discord) { $discordTitle = $discord.MainWindowTitle }
        @{ spotifyTitle = $spotifyTitle; discordTitle = $discordTitle; spotifyRunning = ($null -ne $spotifyProcess); discordRunning = ($null -ne $discordProcess) }
      }
      'mediaKeys' {
        $keys = @($request.keys -split ',' | ForEach-Object { [byte]::Parse($_) })
        [SidekickNativeHelper]::SendKeys([byte[]]$keys)
        $true
      }
      'appKeys' {
        if (@('Spotify', 'Discord') -notcontains [string]$request.processName) { throw 'Nicht unterstützte Anwendung.' }
        $keys = @($request.keys -split ',' | ForEach-Object { [byte]::Parse($_) })
        [SidekickNativeHelper]::SendKeysToProcess([string]$request.processName, [byte[]]$keys)
      }
      default { throw 'Unbekannter Windows-Hilfsbefehl.' }
    }
    $response = @{ id = $id; value = $value } | ConvertTo-Json -Compress -Depth 4
    [Console]::Out.WriteLine($response)
  } catch {
    $response = @{ id = $id; error = $_.Exception.Message } | ConvertTo-Json -Compress
    [Console]::Out.WriteLine($response)
  }
}`;

let helperProcess = null;
let helperReadyPromise = null;
let requestId = 1;
let shuttingDown = false;
const pendingRequests = new Map();

function rejectPendingRequests(error) {
  for (const pending of pendingRequests.values()) {
    clearTimeout(pending.timer);
    pending.reject(error);
  }
  pendingRequests.clear();
}

function startWindowsHelper() {
  if (shuttingDown) return Promise.reject(new Error("Sidekick wird beendet."));
  if (helperProcess && helperReadyPromise) return helperReadyPromise;

  const child = spawn(getPowerShellExecutable(), [
    "-NoProfile",
    "-NoLogo",
    "-NonInteractive",
    "-WindowStyle",
    "Hidden",
    "-Command",
    POWERSHELL_SCRIPT,
  ], {
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
  });
  helperProcess = child;
  let resolveReady;
  let rejectReady;
  let ready = false;
  helperReadyPromise = new Promise((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });

  const stdout = readline.createInterface({ input: child.stdout });
  stdout.on("line", (line) => {
    let response;
    try { response = JSON.parse(line); } catch { return; }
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

  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => { stderr = `${stderr}${chunk}`.slice(-4000); });
  child.on("error", (error) => {
    if (!ready) rejectReady(error);
    rejectPendingRequests(error);
    if (helperProcess === child) {
      helperProcess = null;
      helperReadyPromise = null;
    }
  });
  child.on("exit", (code) => {
    const error = new Error(stderr.trim() || `Windows-Hilfsprozess beendet (${code}).`);
    if (!ready) rejectReady(error);
    rejectPendingRequests(error);
    if (helperProcess === child) {
      helperProcess = null;
      helperReadyPromise = null;
    }
  });
  return helperReadyPromise;
}

async function requestWindowsHelper(command, values = {}) {
  await startWindowsHelper();
  if (!helperProcess || !helperProcess.stdin.writable) throw new Error("Windows-Hilfsprozess ist nicht verfügbar.");
  const id = requestId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (!pendingRequests.has(id)) return;
      pendingRequests.delete(id);
      reject(new Error("Windows-Hilfsprozess hat nicht rechtzeitig geantwortet."));
    }, 5000);
    pendingRequests.set(id, { resolve, reject, timer });
    helperProcess.stdin.write(`${JSON.stringify({ id, command, ...values })}\n`, (error) => {
      if (!error) return;
      pendingRequests.delete(id);
      clearTimeout(timer);
      reject(error);
    });
  });
}

function getForegroundApp() {
  return requestWindowsHelper("foreground");
}

function getWindowMetadata() {
  return requestWindowsHelper("metadata");
}

function sendMediaKeys(keys) {
  if (typeof keys !== "string" || !/^\d+(,\d+)*$/.test(keys)) return Promise.reject(new TypeError("Ungültige Medientasten."));
  return requestWindowsHelper("mediaKeys", { keys });
}

function sendAppKeys(processName, keys) {
  if (!['Spotify', 'Discord'].includes(processName) || typeof keys !== 'string' || !/^\d+(,\d+)*$/.test(keys)) return Promise.reject(new TypeError('Ungültige Anwendungssteuerung.'));
  return requestWindowsHelper('appKeys', { processName, keys });
}

function closeWindowsHelper() {
  shuttingDown = true;
  rejectPendingRequests(new Error("Sidekick wird beendet."));
  if (helperProcess && !helperProcess.killed) {
    if (helperProcess.stdin.writable) helperProcess.stdin.end();
    const child = helperProcess;
    const timer = setTimeout(() => { if (!child.killed) child.kill(); }, 500);
    timer.unref?.();
  }
}

module.exports = { getForegroundApp, getWindowMetadata, sendMediaKeys, sendAppKeys, closeWindowsHelper };
