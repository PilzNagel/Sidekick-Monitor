const path = require("path");
const https = require("https");
const { execFile, spawn } = require("child_process");
const si = require("systeminformation");
const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, screen, shell } = require("electron");
const { scanGameLibrary } = require("./game-library");
const { scanQuickLaunchItems } = require("./quick-launcher");
const {
  getAudioSnapshot,
  setAudioVolume,
  setAudioMute,
  getApplicationVolume,
  setApplicationVolume,
  closeAudioBridge,
} = require("./windows-audio");
const { getWeatherData } = require("./weather");

let mainWindow = null;
let tray = null;
let gameCheckTimer = null;
let knownGameProcesses = new Set();
let metadataTimer = null;
let currentGame = null;
let cachedGameLibrary = [];
let pendingGameLaunch = null;
let cachedQuickLaunchItems = [];
let quickLaunchItemsUpdatedAt = 0;
let spotifyTitle = "Spotify bereit";
let spotifyCoverUrl = "";
let mediaBridge = null;
let discordProfile = { name: "Discord", avatarUrl: "" };
let spotifyReadInProgress = false;
let discordReadInProgress = false;
const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });
}

const FRIENDLY_GAME_NAMES = {
  fortnite: "Fortnite",
  valorant: "VALORANT",
  league: "League of Legends",
  minecraft: "Minecraft",
  cs2: "Counter-Strike 2",
  "counter-strike": "Counter-Strike",
  dota: "Dota 2",
  eldenring: "ELDEN RING",
  cyberpunk: "Cyberpunk 2077",
  overwatch: "Overwatch",
  apex: "APEX Legends",
  rocketleague: "Rocket League",
  genshin: "Genshin Impact",
  grandtheftauto: "Grand Theft Auto",
  gta: "Grand Theft Auto",
  battlefield: "Battlefield",
  r6: "Rainbow Six",
  rainbowsix: "Rainbow Six",
};

const DEFAULT_GAME_NAMES = [
  "fortnite",
  "valorant",
  "league",
  "minecraft",
  "cs2",
  "counter-strike",
  "dota",
  "eldenring",
  "cyberpunk",
  "overwatch",
  "apex",
  "rocketleague",
  "genshin",
  "grandtheftauto",
  "gta",
  "battlefield",
  "r6",
  "rainbowsix",
];

const IGNORED_GAME_PROCESSES = [
  "gameinputredistservice",
  "gameinputsvc",
  "gameinput",
  "steam.exe",
  "steamwebhelper.exe",
  "epicgameslauncher.exe",
  "galaxyclient.exe",
  "eadesktop.exe",
  "origin.exe",
  "ubisoftconnect.exe",
  "battle.net.exe",
  "riotclientservices.exe",
];

function createWindow() {
  const displays = screen.getAllDisplays();
  const secondary = displays.find((display) => display.bounds.x !== 0 || display.bounds.y !== 0);
  const target = secondary || screen.getPrimaryDisplay();
  const windowWidth = Math.min(1920, Math.max(720, Math.floor(target.bounds.width * 0.9)));
  const windowHeight = Math.min(1080, Math.max(520, Math.floor(target.bounds.height * 0.9)));

  mainWindow = new BrowserWindow({
    width: windowWidth,
    height: windowHeight,
    minWidth: 720,
    minHeight: 520,
    x: target.bounds.x + Math.floor((target.bounds.width - windowWidth) / 2),
    y: target.bounds.y + Math.floor((target.bounds.height - windowHeight) / 2),
    fullscreen: false,
    frame: true,
    alwaysOnTop: false,
    title: "Sidekick Monitor",
    backgroundColor: "#101113",
    icon: path.join(__dirname, "..", "assets", "logo.png"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const window = mainWindow;
  window.on("maximize", (event) => {
    event.preventDefault();
    if (!window.isFullScreen()) window.setFullScreen(true);
  });
  window.on("enter-full-screen", () => {
    if (!window.isDestroyed()) window.webContents.send("fullscreen-changed", true);
  });
  window.on("leave-full-screen", () => {
    if (!window.isDestroyed()) window.webContents.send("fullscreen-changed", false);
  });
  mainWindow.loadFile(path.join(__dirname, "index.html"));
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function createTray() {
  const iconPath = path.join(__dirname, "..", "assets", "logo.png");
  const icon = nativeImage.createFromPath(iconPath);
  tray = new Tray(icon);
  tray.setToolTip("Sidekick Monitor");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Fenster anzeigen", click: showWindow },
    { label: "Beenden", click: () => app.quit() },
  ]));
  tray.on("click", showWindow);
}

function showWindow() {
  if (!mainWindow) createWindow();
  mainWindow.show();
  mainWindow.focus();
}

function processMatchesGame(name) {
  if (!name) return false;
  const lowerName = name.toLowerCase();
  if (IGNORED_GAME_PROCESSES.some((ignored) => lowerName.includes(ignored))) return false;
  const normalized = lowerName.replace(/[^a-z0-9]/g, "");
  return DEFAULT_GAME_NAMES.some((keyword) => normalized.includes(keyword.replace(/[^a-z0-9]/g, "")));
}

function getForegroundProcessName() {
  const script =
    'Add-Type @"\nusing System;\nusing System.Runtime.InteropServices;\npublic class ForegroundHelper {\n[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();\n[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);\n}\n"@; $hwnd=[ForegroundHelper]::GetForegroundWindow(); $pid=0; [ForegroundHelper]::GetWindowThreadProcessId($hwnd,[ref]$pid) | Out-Null; if($pid -gt 0){(Get-Process -Id $pid -ErrorAction SilentlyContinue).ProcessName + ".exe"}';
  return new Promise((resolve) => {
    execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { timeout: 5000 }, (_error, stdout) => {
      resolve(stdout.trim());
    });
  });
}

async function checkForGames() {
  try {
    const data = await si.processes();
    const foregroundName = await getForegroundProcessName();
    const foregroundLower = (foregroundName || "").toLowerCase();
    const libraryGame = cachedGameLibrary.find((game) => game.processNames?.includes(foregroundLower));
    const gameProcesses = data.list
      .filter((process) => {
        const name = (process.name || "").toLowerCase();
        return name === foregroundLower && (libraryGame || processMatchesGame(name));
      })
      .map((process) => process.name.toLowerCase());
    const activeGames = new Set(gameProcesses);

    if (activeGames.size > 0) {
      const firstName = [...activeGames][0];
      const normalized = firstName.replace(/[^a-z0-9]/g, "");
      const friendlyKey = Object.keys(FRIENDLY_GAME_NAMES).find((key) =>
        normalized.includes(key.replace(/[^a-z0-9]/g, ""))
      );
      currentGame = {
        name: libraryGame?.name || (friendlyKey ? FRIENDLY_GAME_NAMES[friendlyKey] : firstName.replace(/\.exe$/, "")),
        process: firstName,
        iconDataUrl: libraryGame?.iconDataUrl || "",
      };
      pendingGameLaunch = null;
      if (!knownGameProcesses.has(firstName)) {
        knownGameProcesses.add(firstName);
        showWindow();
      }
      knownGameProcesses = activeGames;
    } else if (pendingGameLaunch && Date.now() < pendingGameLaunch.expiresAt) {
      currentGame = { name: pendingGameLaunch.name, process: "Wird gestartet" };
    } else {
      pendingGameLaunch = null;
      knownGameProcesses.clear();
      currentGame = null;
    }
  } catch {
    // Die nächste Prüfung wird es erneut versuchen.
  }
}

function readSpotifyTitle() {
  if (spotifyReadInProgress) return;
  spotifyReadInProgress = true;
  const script = [
    "$processes = Get-Process spotify -ErrorAction SilentlyContinue",
    "if ($processes) {",
    "$titles = $processes | Where-Object { $_.MainWindowTitle } | Select-Object -ExpandProperty MainWindowTitle",
    "if ($titles) { $titles | Select-Object -First 1 }",
    "}",
  ].join("; ");

  execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { timeout: 10000 }, (_error, stdout) => {
    spotifyReadInProgress = false;
    const title = stdout.trim();
    const nextTitle = title && title !== "Spotify" ? title : "Spotify bereit";
    if (nextTitle === spotifyTitle) return;
    spotifyTitle = nextTitle;
    spotifyCoverUrl = "";
    publishSpotifyStatus();
    if (spotifyTitle !== "Spotify bereit") updateSpotifyCover(spotifyTitle);
  });
}

function publishSpotifyStatus() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("spotify-status", { title: spotifyTitle, coverUrl: spotifyCoverUrl });
  }
}

function updateSpotifyCover(title) {
  const query = encodeURIComponent(title.replace(/\s[-•·]\s/g, " ").slice(0, 120));
  const request = https.get(`https://itunes.apple.com/search?term=${query}&entity=song&limit=1`, (response) => {
    let body = "";
    response.on("data", (chunk) => {
      body += chunk;
    });
    response.on("end", () => {
      if (spotifyTitle !== title) return;
      try {
        const result = JSON.parse(body);
        const art = result.results?.[0]?.artworkUrl100;
        if (art) {
          spotifyCoverUrl = art.replace("100x100bb", "512x512bb");
          publishSpotifyStatus();
        }
      } catch {
        spotifyCoverUrl = "";
      }
    });
  });
  request.setTimeout(8000, () => request.destroy());
  request.on("error", () => {
    spotifyCoverUrl = "";
  });
}

function readDiscordProfile() {
  if (discordReadInProgress) return;
  discordReadInProgress = true;
  const script =
    'Get-Process Discord -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle } | Select-Object -First 1 -ExpandProperty MainWindowTitle';
  execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { timeout: 5000, windowsHide: true }, (_error, stdout) => {
    discordReadInProgress = false;
    const title = stdout.trim();
    discordProfile = {
      name: title && title !== "Discord"
        ? title.replace(/\s*[-–]\s*Discord.*$/i, "").trim() || "Discord"
        : "Discord",
      avatarUrl: discordProfile.avatarUrl,
    };
  });
}

function sendMediaKey(key) {
  if (!mediaBridge || mediaBridge.killed) startMediaBridge();
  if (mediaBridge && mediaBridge.stdin.writable) mediaBridge.stdin.write(`${key}\n`);
}

function startMediaBridge() {
  if (mediaBridge && !mediaBridge.killed) return;
  const script = [
    'Add-Type -Name W32Media -Namespace Native -MemberDefinition \'[DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, uint dwExtraInfo);\'',
    "while ($true) {",
    "$line = [Console]::ReadLine()",
    "if ($line -eq $null) { break }",
    "$parts = $line.Split(\",\")",
    "foreach ($key in $parts) { [Native.W32Media]::keybd_event([byte][int]$key.Trim(), 0, 0, 0) }",
    "Start-Sleep -Milliseconds 20",
    "foreach ($key in $parts) { [Native.W32Media]::keybd_event([byte][int]$key.Trim(), 0, 2, 0) }",
    "}",
  ].join("; ");
  mediaBridge = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
    windowsHide: true,
  });
  mediaBridge.on("exit", () => {
    mediaBridge = null;
  });
}

async function getSystemData() {
  const [cpu, mem, disk, network, currentLoad, osInfo, graphics, time, networkStats, battery] =
    await Promise.all([
      si.cpu(),
      si.mem(),
      si.fsSize(),
      si.networkInterfaces(),
      si.currentLoad(),
      si.osInfo(),
      si.graphics(),
      si.time(),
      si.networkStats(),
      si.battery(),
    ]);

  const activeDisk = disk
    .filter((drive) => drive.size > 0)
    .map((drive) => ({
      fs: drive.fs,
      mount: drive.mount,
      size: drive.size,
      used: drive.used,
      available: drive.available,
      use: drive.use,
    }));

  return {
    cpu: {
      manufacturer: cpu.manufacturer,
      brand: cpu.brand,
      cores: cpu.cores,
      physicalCores: cpu.physicalCores,
      speed: cpu.speed,
      load: currentLoad.currentLoad,
      perCore: currentLoad.cpus.map((item) => item.load),
    },
    memory: {
      total: mem.total,
      used: mem.used,
      free: mem.free,
      available: mem.available,
      usedPercent: mem.total ? (mem.used / mem.total) * 100 : 0,
    },
    disk: activeDisk,
    network: network.map((item) => ({
      interface: item.iface,
      ip4: item.ip4,
      ip6: item.ip6,
      mac: item.mac,
      type: item.type,
      operstate: item.operstate,
    })),
    networkStats: networkStats.map((item) => ({
      interface: item.iface,
      rxSec: item.rx_sec,
      txSec: item.tx_sec,
    })),
    system: {
      platform: osInfo.platform,
      distro: osInfo.distro,
      release: osInfo.release,
      arch: osInfo.arch,
      hostname: osInfo.hostname,
      uptime: time.uptime,
    },
    graphics: graphics.controllers.map((item) => ({
      model: item.model,
      vendor: item.vendor,
      vram: item.vram,
      temperatureGpu: item.temperatureGpu,
      utilizationGpu: item.utilizationGpu,
      memoryUsed: item.memoryUsed,
      memoryFree: item.memoryFree,
      memoryTotal: item.memoryTotal,
      clockCore: item.clockCore,
      clockMemory: item.clockMemory,
      powerDraw: item.powerDraw,
      fanSpeed: item.fanSpeed,
    })),
    battery: {
      hasBattery: battery.hasbattery,
      percent: battery.percent,
      charging: battery.ischarging,
    },
    activeGame: currentGame,
    spotifyTitle,
    spotifyCoverUrl,
    discordProfile,
  };
}

app.whenReady().then(() => {
  if (!hasSingleInstanceLock) return;
  app.setAppUserModelId("com.sidekick.monitor");
  createWindow();
  createTray();
  startMediaBridge();

  gameCheckTimer = setInterval(checkForGames, 5000);
  checkForGames();
  metadataTimer = setInterval(() => {
    readSpotifyTitle();
    readDiscordProfile();
  }, 15000);
  readSpotifyTitle();
  readDiscordProfile();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) showWindow();
  });
});

app.on("window-all-closed", () => {
  // Als Tray-App bewusst weiterhin im Hintergrund laufen.
});

app.on("before-quit", () => {
  if (gameCheckTimer) clearInterval(gameCheckTimer);
  if (metadataTimer) clearInterval(metadataTimer);
  closeAudioBridge();
  if (mediaBridge && !mediaBridge.killed) mediaBridge.kill();
});

ipcMain.handle("get-system-data", () => getSystemData());
ipcMain.handle("get-weather-data", (_event, city) => getWeatherData(city));
ipcMain.handle("get-audio-data", () => getAudioSnapshot());
ipcMain.handle("set-audio-volume", (_event, value) => setAudioVolume(value));
ipcMain.handle("get-game-audio-volume", async (_event, processName) => {
  if (!currentGame || processName !== currentGame.process || !/^[a-zA-Z0-9._-]+\.exe$/i.test(currentGame.process)) return null;
  return getApplicationVolume(currentGame.process);
});
ipcMain.handle("set-game-audio-volume", async (_event, processName, value) => {
  if (!currentGame || processName !== currentGame.process || !/^[a-zA-Z0-9._-]+\.exe$/i.test(currentGame.process)) {
    throw new Error("Es läuft gerade kein erkanntes Spiel.");
  }
  return setApplicationVolume(currentGame.process, value);
});
ipcMain.handle("set-audio-output-mute", (_event, muted) => setAudioMute(0, muted));
ipcMain.handle("set-audio-input-mute", (_event, muted) => setAudioMute(1, muted));
ipcMain.handle("get-quick-launch-items", async () => {
  if (!cachedQuickLaunchItems.length || Date.now() - quickLaunchItemsUpdatedAt > 60 * 1000) {
    cachedQuickLaunchItems = await scanQuickLaunchItems();
    quickLaunchItemsUpdatedAt = Date.now();
  }
  return cachedQuickLaunchItems.map(({ id, name, type }) => ({ id, name, type }));
});
ipcMain.handle("launch-quick-item", async (_event, id) => {
  if (typeof id !== "string") throw new TypeError("Shortcut-ID muss eine Zeichenkette sein.");
  const item = cachedQuickLaunchItems.find((entry) => entry.id === id);
  if (!item) throw new Error("Dieser Schnellstart ist nicht mehr in der Startmenüliste verfügbar.");
  const error = await shell.openPath(item.path);
  if (error) throw new Error(`"${item.name}" konnte nicht geöffnet werden: ${error}`);
  return true;
});
ipcMain.handle("get-game-library", async () => {
  const games = await scanGameLibrary();
  cachedGameLibrary = await Promise.all(games.map(async (game) => {
    if (!game.iconPath) return { ...game, iconDataUrl: "" };
    try {
      const icon = await app.getFileIcon(game.iconPath, { size: "large" });
      return { ...game, iconDataUrl: icon.isEmpty() ? "" : icon.toDataURL() };
    } catch (error) {
      console.warn(`Spiel-Icon für "${game.name}" konnte nicht geladen werden.`, error);
      return { ...game, iconDataUrl: "" };
    }
  }));
  return cachedGameLibrary.map(({ id, name, launcher, iconDataUrl }) => ({ id, name, launcher, iconDataUrl }));
});
ipcMain.handle("launch-game", async (_event, gameId) => {
  if (typeof gameId !== "string") throw new TypeError("gameId muss eine Zeichenkette sein");
  const game = cachedGameLibrary.find((entry) => entry.id === gameId);
  if (!game) throw new Error("Dieses Spiel ist nicht mehr in der erkannten Bibliothek enthalten.");

  if (game.launchType === "steam") {
    await shell.openExternal(`steam://rungameid/${encodeURIComponent(game.appId)}`);
  } else if (game.launchType === "epic") {
    await shell.openExternal(`com.epicgames.launcher://apps/${encodeURIComponent(game.appName)}?action=launch&silent=true`);
  } else if (game.launchType === "shortcut") {
    const error = await shell.openPath(game.shortcutPath);
    if (error) throw new Error(`Spiel konnte nicht gestartet werden: ${error}`);
  } else {
    throw new Error("Dieser Spielstart wird nicht unterstützt.");
  }

  pendingGameLaunch = { name: game.name, expiresAt: Date.now() + 120000 };
  currentGame = { name: game.name, process: "Wird gestartet" };
  return true;
});
ipcMain.handle("get-displays", () => screen.getAllDisplays().map((display) => ({
  id: display.id,
  primary: display.primary,
  width: display.bounds.width,
  height: display.bounds.height,
  x: display.bounds.x,
  y: display.bounds.y,
})));
ipcMain.handle("toggle-fullscreen", (event) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window) return false;
  window.setFullScreen(!window.isFullScreen());
  return window.isFullScreen();
});
ipcMain.handle("minimize-window", (event) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window || window.isDestroyed()) return false;
  window.minimize();
  return true;
});
ipcMain.handle("close-window", (event) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window || window.isDestroyed()) return false;
  window.close();
  return true;
});

ipcMain.on("move-to-secondary", () => {
  if (!mainWindow) return;
  const secondary = screen.getAllDisplays().find((display) => !display.primary);
  if (secondary) mainWindow.setBounds(secondary.bounds);
});

ipcMain.on("open-spotify", () => shell.openExternal("spotify://"));
ipcMain.on("open-discord", () => shell.openExternal("discord://-/"));
ipcMain.on("open-url", (_event, url) => {
  if (typeof url === "string" && /^https?:\/\//i.test(url)) shell.openExternal(url);
});

ipcMain.handle("set-desktop-shortcut", (_event, enabled) => {
  if (typeof enabled !== "boolean") throw new TypeError("enabled muss ein Boolean sein");
  const shortcutPath = path.join(app.getPath("desktop"), "Sidekick Monitor.lnk");
  const executablePath = getExecutablePath();
  const quotePowerShell = (value) => `'${value.replace(/'/g, "''")}'`;
  const script = enabled
    ? `$w=New-Object -ComObject WScript.Shell; $s=$w.CreateShortcut(${quotePowerShell(shortcutPath)}); $s.TargetPath=${quotePowerShell(executablePath)}; $s.WorkingDirectory=${quotePowerShell(path.dirname(executablePath))}; $s.IconLocation=${quotePowerShell(executablePath)}; $s.Description='Sidekick Monitor'; $s.Save()`
    : `if(Test-Path ${quotePowerShell(shortcutPath)}){Remove-Item -LiteralPath ${quotePowerShell(shortcutPath)} -Force}`;

  return new Promise((resolve, reject) => {
    execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
      timeout: 10000,
      windowsHide: true,
    }, (error) => {
      if (error) {
        reject(new Error(`Desktop-Verknüpfung konnte nicht ${enabled ? "erstellt" : "entfernt"} werden: ${error.message}`));
        return;
      }
      resolve(true);
    });
  });
});
ipcMain.handle("get-auto-start", () => app.getLoginItemSettings().openAtLogin);
ipcMain.handle("set-auto-start", (_event, enabled) => {
  if (typeof enabled !== "boolean") throw new TypeError("enabled muss ein Boolean sein");
  app.setLoginItemSettings({
    openAtLogin: enabled,
    path: getExecutablePath(),
  });
  return app.getLoginItemSettings().openAtLogin;
});

function getExecutablePath() {
  return process.env.PORTABLE_EXECUTABLE_FILE || app.getPath("exe");
}

ipcMain.on("spotify-control", (_event, control) => {
  const keys = {
    previous: 177,
    play: 179,
    next: 176,
    volumeDown: 174,
    volumeUp: 175,
  };
  if (keys[control]) {
    sendMediaKey(keys[control]);
    if (control === "previous" || control === "next") setTimeout(readSpotifyTitle, 450);
  }
});

ipcMain.on("discord-control", (_event, control) => {
  shell.openExternal("discord://-/");

  const key = {
    mute: 77,
    deafen: 68,
    camera: 86,
    stream: 83,
  }[control];
  if (key) setTimeout(() => sendMediaKey(`16,17,${key}`), 700);
});
