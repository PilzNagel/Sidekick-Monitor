const fs = require("fs/promises");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");
const { createHash } = require("crypto");
const { getPowerShellExecutable } = require("./windows-process");

const execFileAsync = promisify(execFile);
const unavailableFsErrors = new Set(["ENOENT", "ENOTDIR", "EACCES", "EPERM"]);

async function readDirectory(directory) {
  try {
    return await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (unavailableFsErrors.has(error.code)) return [];
    throw error;
  }
}

async function readText(file) {
  try {
    return await fs.readFile(file, "utf8");
  } catch (error) {
    if (unavailableFsErrors.has(error.code)) return "";
    throw error;
  }
}

function normalizeName(name) {
  return String(name || "").toLocaleLowerCase("de").replace(/[^a-z0-9]/g, "");
}

function vdfValue(content, key) {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = content.match(new RegExp(`"${escapedKey}"\\s+"((?:\\\\.|[^"])*)"`, "i"));
  return match ? match[1].replace(/\\\\/g, "\\").replace(/\\"/g, '"') : "";
}

async function scanSteamGames(steamPaths, addGame) {
  const steamRoots = new Set(steamPaths.map((value) => path.resolve(value)));
  const fallbackRoots = [
    process.env["ProgramFiles(x86)"] && path.join(process.env["ProgramFiles(x86)"], "Steam"),
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, "Steam"),
  ].filter(Boolean);

  for (const root of fallbackRoots) steamRoots.add(path.resolve(root));

  const libraries = new Set();
  for (const root of steamRoots) {
    libraries.add(root);
    const libraryConfig = await readText(path.join(root, "steamapps", "libraryfolders.vdf"));
    const pathMatches = libraryConfig.matchAll(/"path"\s+"((?:\\.|[^"])*)"/gi);
    for (const match of pathMatches) {
      libraries.add(path.resolve(match[1].replace(/\\\\/g, "\\")));
    }
  }

  for (const library of libraries) {
    const steamApps = path.join(library, "steamapps");
    const entries = await readDirectory(steamApps);
    for (const entry of entries) {
      if (!entry.isFile() || !/^appmanifest_\d+\.acf$/i.test(entry.name)) continue;
      const content = await readText(path.join(steamApps, entry.name));
      const appId = vdfValue(content, "appid");
      const name = vdfValue(content, "name");
      if (!appId || !name || /steamworks common redistributables|proton|dedicated server/i.test(name)) continue;
      const installDir = vdfValue(content, "installdir");
      const installPath = path.join(steamApps, "common", installDir);
      const executables = await findGameExecutables(installPath);
      addGame({
        id: `steam:${appId}`,
        name,
        launcher: "steam",
        launchType: "steam",
        appId,
        processNames: executables.map((item) => item.name),
        iconPath: chooseGameIcon(executables, name),
      });
    }
  }
}

async function findGameExecutables(directory, depth = 0) {
  const entries = await readDirectory(directory);
  const names = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isFile() && /\.exe$/i.test(entry.name)) {
      if (!/^(steam|steamwebhelper|epicgameslauncher|galaxyclient|eadesktop|origin|ubisoftconnect|battle\.net|riotclientservices)\.exe$/i.test(entry.name)
        && !/unins|setup|install|crash|report|launcher|updater|redistributable|anti.?cheat|benchmark/i.test(entry.name)) {
        names.push({ name: entry.name.toLowerCase(), path: fullPath });
      }
    } else if (entry.isDirectory() && depth < 1 && !/^(?:redist|redistributables|support|_commonredist|easyanticheat|battleye)$/i.test(entry.name)) {
      names.push(...await findGameExecutables(fullPath, depth + 1));
    }
  }
  return [...new Map(names.map((item) => [item.name, item])).values()];
}

function chooseGameIcon(executables, gameName) {
  const gameKey = normalizeName(gameName);
  const preferred = executables.find((item) => normalizeName(path.basename(item.name, ".exe")) === gameKey)
    || executables.find((item) => normalizeName(path.basename(item.name, ".exe")).includes(gameKey));
  return preferred?.path || executables[0]?.path || "";
}

async function scanEpicGames(addGame) {
  const manifests = path.join(
    process.env.ProgramData || "C:\\ProgramData",
    "Epic",
    "EpicGamesLauncher",
    "Data",
    "Manifests"
  );
  const entries = await readDirectory(manifests);
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".item")) continue;
    const content = await readText(path.join(manifests, entry.name));
    if (!content) continue;
    const manifest = JSON.parse(content);
    const name = manifest.DisplayName;
    const appName = manifest.AppName;
    if (!name || !appName || manifest.bIsApplication === false || manifest.MainGameAppName) continue;
    const installPath = manifest.InstallLocation || "";
    const launchPath = manifest.LaunchExecutable
      ? path.resolve(installPath, manifest.LaunchExecutable)
      : "";
    const executables = installPath ? await findGameExecutables(installPath) : [];
    const processNames = new Set(executables.map((item) => item.name));
    if (launchPath && !/launcher|crash|setup|unins|anti.?cheat/i.test(path.basename(launchPath))) {
      processNames.add(path.basename(launchPath).toLowerCase());
    }
    addGame({
      id: `epic:${appName}`,
      name,
      launcher: "epic",
      launchType: "epic",
      appName,
      processName: launchPath ? path.basename(launchPath).toLowerCase() : "",
      processNames: [...processNames],
      iconPath: launchPath || executables[0]?.path || "",
    });
  }
}

function launcherForShortcut(source) {
  if (/steam:\/\/|steamapps[\\/]common|\\steam(?:\.exe|\\)/i.test(source)) return "steam";
  if (/com\.epicgames\.launcher|epicgameslauncher|epic games/i.test(source)) return "epic";
  if (/goggalaxy|gog\.com|gog galaxy/i.test(source)) return "gog";
  if (/eadesktop|ea app|origin2?:\/|\\ea games/i.test(source)) return "ea";
  if (/ubisoftconnect|uplay|ubisoft game launcher/i.test(source)) return "ubisoft";
  if (/battle\.net|blizzard|--exec=launch/i.test(source)) return "battlenet";
  if (/xbox|appsfolder|microsoft games/i.test(source)) return "xbox";
  if (/riotclient|riot games/i.test(source)) return "riot";
  if (/itch\.io|itch app/i.test(source)) return "itch";
  return "";
}

function shortcutLooksLikeGame(shortcut, launcher) {
  const source = `${shortcut.target} ${shortcut.arguments} ${shortcut.path}`;
  if (/steam:\/\/rungameid\/\d+|com\.epicgames\.launcher:\/\/apps\/|uplay:\/\/launch\/|origin2?:\/\/launchgame|goggalaxy:\/\/opengameview|--launch-product=/i.test(source)) {
    return true;
  }
  if (/steam\.exe|epicgameslauncher\.exe|galaxyclient\.exe|eadesktop\.exe|origin\.exe|ubisoftconnect\.exe|battle\.net\.exe|riotclientservices\.exe/i.test(shortcut.target)) {
    return /launch|runGame|gameId|offerIds|product/i.test(shortcut.arguments);
  }
  if (/appsfolder/i.test(source)) return launcher === "xbox";
  if (/(?:steamapps[\\/]common|epic games|gog galaxy[\\/]games|ubisoft game launcher[\\/]games|ea games|battle\.net[\\/]|riot games[\\/]|xboxgames[\\/]|microsoft games[\\/])/i.test(source)) {
    return true;
  }
  return /(?:^|[\\/])(?:games|gaming)(?:[\\/]|$)/i.test(shortcut.path);
}

function shortcutProcessNames(target) {
  const name = path.basename(target || "").toLowerCase();
  if (!name.endsWith(".exe") || /^(steam|steamwebhelper|epicgameslauncher|galaxyclient|eadesktop|origin|ubisoftconnect|battle\.net|riotclientservices)\.exe$/.test(name)) {
    return [];
  }
  return [name];
}

async function scanStartMenuShortcuts(addGame) {
  const script = [
    "$ErrorActionPreference = 'SilentlyContinue'",
    "$roots = @(\"$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs\", \"$env:ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\")",
    "$shell = New-Object -ComObject WScript.Shell",
    "$shortcuts = foreach ($root in $roots) { if (Test-Path -LiteralPath $root) { Get-ChildItem -LiteralPath $root -Filter '*.lnk' -Recurse -File | ForEach-Object { try { $item = $shell.CreateShortcut($_.FullName); [PSCustomObject]@{ name = $_.BaseName; path = $_.FullName; target = $item.TargetPath; arguments = $item.Arguments } } catch {} } } }",
    "$steamPaths = foreach ($key in @('HKCU:\\Software\\Valve\\Steam', 'HKLM:\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'HKLM:\\SOFTWARE\\Valve\\Steam')) { $item = Get-ItemProperty -LiteralPath $key -ErrorAction SilentlyContinue; if ($item.SteamPath) { $item.SteamPath }; if ($item.InstallPath) { $item.InstallPath } }",
    "[PSCustomObject]@{ shortcuts = @($shortcuts); steamPaths = @($steamPaths | Select-Object -Unique) } | ConvertTo-Json -Depth 4 -Compress",
  ].join("; ");

  const { stdout } = await execFileAsync(getPowerShellExecutable(), [
    "-NoProfile",
    "-WindowStyle",
    "Hidden",
    "-NonInteractive",
    "-Command",
    script,
  ], {
    timeout: 25000,
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
  });

  if (!stdout.trim()) throw new Error("Windows lieferte keine Startmenü-Verknüpfungen zurück.");
  const result = JSON.parse(stdout);
  const shortcuts = Array.isArray(result.shortcuts) ? result.shortcuts : [result.shortcuts].filter(Boolean);

  for (const shortcut of shortcuts) {
    if (!shortcut.name || !shortcut.path || !shortcut.target) continue;
    if (/^(uninstall|deinstall|readme|manual|steam|epic games launcher|gog galaxy|ea app|ubisoft connect|battle\.net|riot client|xbox)$/i.test(shortcut.name)) continue;
    const source = `${shortcut.target} ${shortcut.arguments} ${shortcut.path}`;
    const launcher = launcherForShortcut(source);
    if (!launcher || !shortcutLooksLikeGame(shortcut, launcher)) continue;
    const normalized = normalizeName(shortcut.name);
    if (!normalized) continue;

    const steamId = source.match(/steam:\/\/rungameid\/(\d+)/i)?.[1];
    const epicApp = source.match(/com\.epicgames\.launcher:\/\/apps\/([^?&/]+)/i)?.[1];
    const id = steamId
      ? `steam:${steamId}`
      : epicApp
        ? `epic:${decodeURIComponent(epicApp)}`
        : `shortcut:${createHash("sha256").update(shortcut.path.toLowerCase()).digest("hex").slice(0, 20)}`;

    addGame({
      id,
      name: shortcut.name,
      launcher,
      launchType: "shortcut",
      shortcutPath: shortcut.path,
      processNames: shortcutProcessNames(shortcut.target),
      iconPath: /\.exe$/i.test(shortcut.target) ? shortcut.target : shortcut.path,
    });
  }

  return Array.isArray(result.steamPaths) ? result.steamPaths : [result.steamPaths].filter(Boolean);
}

async function scanGameLibrary() {
  const games = [];
  const ids = new Set();
  const names = new Set();
  const addGame = (game) => {
    const key = normalizeName(game.name);
    if (!key || ids.has(game.id) || names.has(key)) return;
    ids.add(game.id);
    names.add(key);
    games.push(game);
  };

  const steamPaths = await scanStartMenuShortcuts(addGame);
  await scanSteamGames(steamPaths, addGame);
  await scanEpicGames(addGame);
  return games.sort((left, right) => left.name.localeCompare(right.name, "de", { sensitivity: "base" }));
}

module.exports = { scanGameLibrary };
